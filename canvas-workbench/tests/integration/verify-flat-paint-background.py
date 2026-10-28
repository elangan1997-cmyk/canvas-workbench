#!/usr/bin/env python3
"""Check flat-paint split fidelity and rejection of ambiguous backgrounds."""
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts'))
from layered_image import split_flat_paint_background, run

with tempfile.TemporaryDirectory() as folder:
    folder = Path(folder)
    image = Image.new('RGBA', (160, 200), (198, 165, 124, 255))
    ImageDraw.Draw(image).rectangle((20, 85, 140, 180), fill=(100, 70, 30, 255))
    source, base, scene = [folder / name for name in ('source.png', 'base.png', 'scene.png')]
    image.save(source)
    result = split_flat_paint_background({'input':str(source), 'base':str(base), 'scene':str(scene)})
    assert result['eligible']
    bottom, top = Image.open(base).convert('RGBA'), Image.open(scene).convert('RGBA')
    assert top.getchannel('A').getbbox() == (20, 85, 141, 181)
    assert bottom.getpixel((80, 120)) == (198, 165, 124, 255)
    bottom.alpha_composite(top)
    assert ImageChops.difference(bottom, image).getbbox() is None
    changed = image.copy()
    ImageDraw.Draw(changed).rectangle((30, 95, 50, 110), fill=(250, 40, 20, 255))
    original = folder / 'original.png'
    correction = folder / 'correction.png'
    changed.save(original)
    assert run({'operation':'painting-background-correction', 'input':str(original), 'model':str(source), 'output':str(correction)})['eligible']
    bottom.alpha_composite(Image.open(correction).convert('RGBA'))
    assert ImageChops.difference(bottom, changed).getbbox() is None
    noisy = Image.effect_noise((160, 200), 100).convert('RGBA')
    noisy.save(source)
    assert not split_flat_paint_background({'input':str(source), 'base':str(base), 'scene':str(scene)})['eligible']
print('flat background split: exact reconstruction and ambiguous background rejection passed')
