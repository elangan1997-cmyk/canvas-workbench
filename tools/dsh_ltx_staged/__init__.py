"""Fixed local LTX-Video ComfyUI node for Macs with shared memory."""
import gc
import time
from pathlib import Path
import torch
import comfy.model_management as mm
import comfy.samplers
import comfy.sd
import folder_paths
import nodes
from comfy_extras.nodes_custom_sampler import SamplerCustom
from comfy_extras.nodes_lt import LTXVConditioning, LTXVImgToVideo

CHECKPOINT = 'ltxv-2b-0.9.8-distilled.safetensors'
TEXT = 't5xxl_fp8_e4m3fn_scaled.safetensors'


def release():
    # This node runs on its own local low-memory server (no shared jobs).
    gc.collect()
    mm.cleanup_models()
    mm.soft_empty_cache()
    mm.throw_exception_if_processing_interrupted()


def encode_text(prompt):
    clip, = nodes.CLIPLoader().load_clip(TEXT, 'ltxv', device='cpu')
    return nodes.CLIPTextEncode().encode(clip, prompt)[0]


def autoencoder(path):
    return comfy.sd.load_checkpoint_guess_config(path, output_model=False, output_vae=True, output_clip=False)[2]


def encode_image(path, image, width, height, length, rate, positive):
    vae = autoencoder(path)
    negative = nodes.ConditioningZeroOut().zero_out(positive)[0]
    p, n, latent = LTXVImgToVideo.execute(positive, negative, image[:1], vae, width, height, length, 1, 1.0).result
    p, n = LTXVConditioning.execute(p, n, rate).result
    return p, n, latent


def sample(path, positive, negative, latent, seed):
    model = comfy.sd.load_checkpoint_guess_config(path, output_model=True, output_vae=False, output_clip=False)[0]
    sigmas = torch.FloatTensor([1.0, 0.9937, 0.9875, 0.9812, 0.9750, 0.9094, 0.7250, 0.4219, 0.0])
    sampler = comfy.samplers.sampler_object('euler')
    return SamplerCustom.execute(model, True, seed, 1., positive, negative, sampler, sigmas, latent).result[0]


class DSHLTXStaged:
    @classmethod
    def INPUT_TYPES(cls):
        return {'required': {
            'image': ('IMAGE',), 'text': ('STRING', {'multiline': True}),
            'width': ('INT', {'min': 128, 'max': 512, 'default': 512, 'step': 32}),
            'height': ('INT', {'min': 128, 'max': 512, 'default': 288, 'step': 32}),
            'length': ('INT', {'min': 9, 'max': 81, 'step': 8, 'default': 33}),
            'frame_rate': ('FLOAT', {'min': 1., 'max': 60., 'default': 16.}),
            'seed': ('INT', {'min': 0, 'max': 2147483647, 'default': 122812})
        }}
    RETURN_TYPES = ('IMAGE',)
    FUNCTION = 'generate'
    CATEGORY = 'DSH'

    @torch.inference_mode()
    def generate(self, image, text, width, height, length, frame_rate, seed):
        if len(text) > 8000 or length % 8 != 1 or width % 32 or height % 32 or width*height > 512*288:
            raise ValueError('Check shot dimensions, prompt and frame count')
        path = folder_paths.get_full_path_or_raise('checkpoints', CHECKPOINT)
        start = time.monotonic()
        def stage(name):
            release()
            print('[DSH] %.1fs %s' % (time.monotonic() - start, name), flush=True)
        stage('text')
        positive = encode_text(text)
        stage('image')
        p, n, latent = encode_image(path, image, width, height, length, frame_rate, positive)
        stage('diffusion')
        result = sample(path, p, n, latent, seed)
        stage('decode')
        frames = nodes.VAEDecodeTiled().decode(autoencoder(path), result, 256, 64, 32, 8)[0]
        stage('complete')
        if not torch.isfinite(frames).all() or frames.shape[0] != length or frames.std() < .001:
            raise ValueError('LTX produced invalid frames')
        return (frames,)


NODE_CLASS_MAPPINGS = {'DSHLTXStaged': DSHLTXStaged}
NODE_DISPLAY_NAME_MAPPINGS = {'DSHLTXStaged': 'DSH · LTX-Video 2B (staged)'}
