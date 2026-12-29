#!/usr/bin/env python3
"""Pixel IO for the layered-image workflow; no model calls or font downloads."""
import argparse
import json
import math
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from PIL import ImageChops

MAX_PIXELS = 20_000_000
Image.MAX_IMAGE_PIXELS = MAX_PIXELS


def load(file):
    with Image.open(file) as im:
        if im.width * im.height > MAX_PIXELS or min(im.size) < 1:
            raise ValueError('图片超过2000万像素，请缩小后再拆层')
        return im.convert('RGBA')


def info(im):
    a = im.getchannel('A')
    h = a.histogram()
    bbox = a.getbbox()
    return {'width': im.width, 'height': im.height, 'transparentPixels': h[0],
            'semiTransparentPixels': sum(h[1:255]), 'alphaMin': a.getextrema()[0],
            'bbox': list(bbox) if bbox else None, 'hasTransparency': h[0] > 0 and bbox is not None,
            'checkerboard': looks_like_checkerboard(im)}


def looks_like_checkerboard(im):
    # A generated transparency grid is a common failure. Require a repeated
    # neutral two-tone signal in at least three corners, not just any texture.
    w, h = im.size
    boxes = [(0, 0, w // 4, h // 4), (w * 3 // 4, 0, w, h // 4),
             (0, h * 3 // 4, w // 4, h), (w * 3 // 4, h * 3 // 4, w, h)]
    tile = min(96, w // 6, h // 6)
    if tile >= 32:
        boxes += [(x, y, x + tile, y + tile) for y in range(0, h - tile + 1, tile * 2) for x in range(0, w - tile + 1, tile * 2)]
    votes = 0
    for box in boxes:
        if min(box[2] - box[0], box[3] - box[1]) < 20:
            continue
        sample = im.crop(box).resize((96, 96)).convert('RGB')
        pixels = list(sample.getdata())
        neutral = sum(max(p) - min(p) < 12 for p in pixels) / len(pixels)
        if neutral < .96:
            continue
        row = [sum(sample.getpixel((x, 48))) / 3 for x in range(96)]
        col = [sum(sample.getpixel((48, y))) / 3 for y in range(96)]
        jumps = lambda line: sum(abs(a - b) > 22 for a, b in zip(line, line[1:]))
        if 7 <= jumps(row) <= 65 and 7 <= jumps(col) <= 65:
            votes += 1
    return votes >= 3


def save(im, file):
    file = Path(file)
    file.parent.mkdir(parents=True, exist_ok=True)
    im.save(file, 'PNG')


def align_hidden_background(original, generated, mask):
    """Bring reconstructed hidden background toward its visible boundary.

    The correction is computed only from pixels outside the occluder and is
    applied only inside it. Visible source pixels are never replaced.
    """
    import numpy as np
    height,width=mask.shape
    ratio=min(1.0,768/max(width,height));size=(max(1,round(width*ratio)),max(1,round(height*ratio)))
    src=np.asarray(Image.fromarray(original[:,:,:3]).resize(size,Image.Resampling.BILINEAR)).astype('float32')
    gen=np.asarray(Image.fromarray(generated[:,:,:3]).resize(size,Image.Resampling.BILINEAR)).astype('float32')
    covered=np.asarray(Image.fromarray((mask*255).astype('uint8')).resize(size,Image.Resampling.BOX))>0
    boundary=src-gen;delta=np.zeros_like(boundary);delta[~covered]=boundary[~covered]
    for _ in range(140):
        padded=np.pad(delta,((1,1),(1,1),(0,0)),mode='edge')
        average=(padded[:-2,1:-1]+padded[2:,1:-1]+padded[1:-1,:-2]+padded[1:-1,2:])*.25
        delta[covered]=average[covered]
    correction=np.stack([np.asarray(Image.fromarray(delta[:,:,i],mode='F').resize((width,height),Image.Resampling.BILINEAR)) for i in range(3)],axis=2)
    result=generated.copy();result[:,:,:3]=np.clip(generated[:,:,:3].astype('float32')+correction,0,255).astype('uint8')
    return result


def strict_font(postscript, size, text=''):
    # Reuse the platform-aware search, never its system-font fallback.
    from export_text_psd import _resolve_font_file
    stem = postscript.replace('_', '-') if postscript.startswith('AlibabaPuHuiTi_3_') else postscript
    file = _resolve_font_file(stem, ('.ttf', '.otf', '.TTF', '.OTF'))
    if not file:
        raise ValueError('未安装所选字体：' + postscript + '。请安装该字体或改为保留字形图层')
    font = ImageFont.truetype(file, max(1, round(size)))
    try:
        from fontTools.ttLib import TTFont
        opened = TTFont(file, fontNumber=0)
        names = opened['name'].names
        actual = {n.toUnicode() for n in names if n.nameID == 6}
        if postscript not in actual:
            raise ValueError('字体文件与PostScript名称不一致：' + postscript)
        cmap = opened.getBestCmap() or {}
        missing = [ch for ch in text if ch not in '\r\n\t' and ord(ch) not in cmap]
        if missing:
            raise ValueError('所选字体缺少字形：' + ''.join(dict.fromkeys(missing))[:30] + '，请更换字体或保留原字形图层')
    except ImportError:
        pass  # Pillow can render; the actual editor still checks its font.
    return font


def render_text(spec):
    b, size = spec['element'], (spec['width'], spec['height'])
    if not b.get('fontAccepted'):
        raise ValueError('请先接受此候选字体')
    font_size = float(b.get('fontSize', 24))
    font = strict_font(b['fontPostScript'], font_size, str(b['text']))
    im = Image.new('RGBA', size)
    draw = ImageDraw.Draw(im)
    geo = b['geometry']
    anchor_x, anchor_y = geo['transform'][4:6]
    # Render rotated text on its own padded tile before placing it. Drawing
    # directly on the canvas clips the unrotated text at the right edge.
    angle = float(b.get('rotation', 0))
    if abs(angle)==90:
        pad_x = max(8, math.ceil(font.getlength(str(b['text'])) + len(str(b['text']))*font_size*abs(b.get('tracking',0))/1000 + font_size*2))
        pad_y = math.ceil(font_size*2 + len(str(b['text']).splitlines())*float(geo.get('leading',font_size*1.2)))
        if (pad_x+pad_y)*pad_y>10000000:raise ValueError('旋转文字超出安全尺寸')
        im=Image.new('RGBA',(pad_x+pad_y,pad_y*2))
        draw=ImageDraw.Draw(im)
        target_x,target_y=anchor_x,anchor_y
        anchor_x=pad_y if b.get('textAlign') not in ('right','center') else pad_x if b.get('textAlign')=='right' else (pad_x+pad_y)//2
        anchor_y=pad_y
    tracking = round(float(b.get('tracking', 0))) * font_size / 1000
    for i, line in enumerate(str(b['text']).replace('\r\n', '\n').replace('\r', '\n').split('\n')):
        advance = float(font.getlength(line)) + tracking * max(0, len(line) - 1)
        x = anchor_x - advance * ({'center': .5, 'right': 1}.get(b.get('textAlign'), 0))
        y = anchor_y + i * float(geo.get('leading',font_size*1.2))
        if tracking:
            for ch in line:
                draw.text((x, y), ch, font=font, fill=b.get('color', '#111827'), anchor='ls')
                x += font.getlength(ch) + tracking
        else:
            draw.text((x, y), line, font=font, fill=b.get('color', '#111827'), anchor='ls')
    angle = float(b.get('rotation', 0))
    if abs(angle)==90:
        dx,dy=(anchor_y,im.width-anchor_x) if angle<0 else (im.height-anchor_y,anchor_x)
        tile=im.transpose(Image.Transpose.ROTATE_90 if angle<0 else Image.Transpose.ROTATE_270)
        im=Image.new('RGBA',size)
        im.alpha_composite(tile,(round(target_x-dx),round(target_y-dy)))
    elif angle:
        im = im.rotate(-angle, resample=Image.Resampling.BICUBIC, center=(anchor_x, anchor_y))
    if im.getchannel('A').getbbox() is None:
        raise ValueError('文字位于画布外或没有可显示内容')
    save(im, spec['output'])
    return info(im)


def source_text(spec):
    """Lossless fallback for unsupported fonts/effects; never regenerate text.
    The original region includes its local backdrop, explicitly reported as a
    raster fallback rather than pretending it is editable or recovered glyphs.
    """
    source=load(spec['input']);e=spec['element'];b=dict(e.get('cleanupBounds') or e)
    # The measured ink cluster may cover only a dot or part of a word. Raster
    # fallback must preserve the entire recognized region as well as that ink.
    if e.get('cleanupBounds'):
        right=max(b['x']+b['width'],e['x']+e['width']);bottom=max(b['y']+b['height'],e['y']+e['height'])
        b['x']=min(b['x'],e['x']);b['y']=min(b['y'],e['y']);b['width']=right-b['x'];b['height']=bottom-b['y']
    values=[b.get(k) for k in ('x','y','width','height')]
    if any(not isinstance(v,(int,float)) or isinstance(v,bool) or not math.isfinite(v) for v in values):raise ValueError('文字区域坐标无效')
    x,y,w,h=values
    if w<=0 or h<=0 or x<0 or y<0 or x>=source.width or y>=source.height:raise ValueError('文字区域尺寸无效')
    a,c=max(0,math.floor(x-2)),min(source.width,math.ceil(x+w+2))
    b,d=max(0,math.floor(y-2)),min(source.height,math.ceil(y+h+2))
    result=Image.new('RGBA',source.size);result.paste(source.crop((a,b,c,d)),(a,b))
    save(result,spec['output']);return {**info(result),'engine':'source-text-region'}


def normalize(spec):
    im = load(spec['input'])
    actual = list(im.size)
    width, height = spec.get('width', im.width), spec.get('height', im.height)
    if width * height > MAX_PIXELS:
        raise ValueError('画布超过2000万像素')
    aligned = None
    placement_issues = []
    element = spec.get('element') or {}
    framing = 'canvas'
    canvas_matches = abs(math.log((im.width / im.height) / (width / height))) <= .025
    rectangle = [element.get(k) for k in ('x', 'y', 'width', 'height')]
    valid = not spec.get('background') and not element.get('nativeText') and all(
        isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in rectangle)
    if valid:
        x, y, w, h = rectangle
        valid = x >= 0 and y >= 0 and w >= 1 and h >= 1 and x+w <= width and y+h <= height
    alpha = im.getchannel('A')
    box = alpha.point(lambda a: 255 if a >= 32 else 0).getbbox()
    transparent = alpha.getextrema()[0] == 0
    # A response's canvas is not its visible layer. Strip transparent padding
    # before measuring, then uniformly contain the whole asset in the source ROI.
    # Keep alpha>=4 soft edges; discard only almost invisible stray pixels.
    fit = valid and not spec.get('preserve_placement') and (not canvas_matches or transparent)
    if spec.get('request_frame')=='canvas':
        if not canvas_matches:raise ValueError('图像未遵守请求的原画布比例，原始返回已保存；未按透明边界居中')
        if im.size!=(width,height):im=im.resize((width,height),Image.Resampling.LANCZOS)
        framing='source-canvas-frame'
    elif spec.get('request_frame')=='source-crop' and valid:
        if abs(math.log((im.width/im.height)/(w/h)))>.025:raise ValueError('绘画层返回未保持来源区域画幅，已保留原始素材')
        tile=im.resize((round(w),round(h)),Image.Resampling.LANCZOS);im=Image.new('RGBA',(width,height));im.paste(tile,(round(x),round(y)));framing='source-crop-frame'
    elif valid and element.get('forceModelCutout') and not canvas_matches and not spec.get('preserve_placement') and abs(math.log((im.width/im.height)/(w/h)))<=.08:
        mismatch=abs(math.log((im.width/im.height)/(w/h)))
        if mismatch>.08:raise ValueError('独立提取没有保持来源裁图比例，已保留原始返回，未拉伸或按透明边界居中')
        resized=im.resize((round(w),round(h)),Image.Resampling.LANCZOS);im=Image.new('RGBA',(width,height));im.paste(resized,(round(x),round(y)))
        aligned={'from':[0,0,*actual],'to':[round(x),round(y),round(x+w),round(y+h)],'mode':'source-crop-frame'};framing='source-crop-frame'
    elif spec.get('background') and not canvas_matches and not spec.get('preserve_placement'):
        if looks_like_checkerboard(im) and not spec.get('allow_checkerboard'):
            raise ValueError('模型把背景画成了棋盘格，原始返回已保留，不能作为背景交付')
        if alpha.getextrema()[0] != 255:
            raise ValueError('背景未完整填充，请重新补全背景')
        if abs(math.log((im.width/im.height)/(width/height))) > .8:
            raise ValueError('背景构图比例与原图差异过大，原始返回已保留')
        # Background completion fills the document as one coherent plate.
        scale = max(width/im.width, height/im.height)
        size = (max(width, round(im.width*scale)), max(height, round(im.height*scale)))
        resized = im.resize(size, Image.Resampling.LANCZOS)
        left, top = (size[0]-width)//2, (size[1]-height)//2
        im = resized.crop((left, top, left+width, top+height))
        aligned = {'from':[0,0,*actual], 'to':[0,0,width,height], 'mode':'cover', 'scale':scale}
        framing = 'background-cover'
        placement_issues.append({'id': element.get('id',''), 'code':'background-size-adapted', 'severity':'warning',
            'message':'背景已等比缩放并铺满原图画布，原图可见背景由后续步骤保留'})
    elif fit and box:
        if element.get('forceModelCutout') and not element.get('sourceBoundsConfirmed'):raise ValueError('模型返回紧裁素材，但原图完整主体边界尚未核实；未自动居中或拉伸')
        frame = alpha.point(lambda a: 255 if a >= 4 else 0).getbbox() if transparent else (0, 0, *im.size)
        bw, bh = box[2]-box[0], box[3]-box[1]
        mismatch = abs(math.log((bw/bh)/(w/h)))
        if mismatch > .8:
            raise ValueError('“'+str(element.get('name') or '当前图层')[:120]+'”可见内容 '+str(bw)+'×'+str(bh)+' 与图层区域 '+str(round(w))+'×'+str(round(h))+' 差异过大，可能混入其他内容；原始返回已保留，请核对识别框')
        crop = im.crop(frame)
        scale = min(w/crop.width, h/crop.height)
        size = (max(1, min(round(w), round(crop.width*scale))), max(1, min(round(h), round(crop.height*scale))))
        left, top = round(x+(w-size[0])/2), round(y+(h-size[1])/2)
        placed = Image.new('RGBA', (width, height))
        placed.paste(crop.resize(size, Image.Resampling.LANCZOS), (left, top))
        aligned = {'from': list(frame), 'to': [left, top, left+size[0], top+size[1]], 'mode': 'contain', 'scale': scale}
        im = placed
        framing = 'layer-alpha-bounds' if transparent else 'layer-canvas'
        if mismatch > .08:
            placement_issues.append({'id': element.get('id', ''), 'code': 'layer-content-bounds-review', 'severity': 'warning' if mismatch <= .25 else 'review',
                'message': '“'+str(element.get('name') or '当前图层')[:120]+'”已去透明留白并等比适配为 '+str(size[0])+'×'+str(size[1])+'，放入 '+str(round(w))+'×'+str(round(h))+' 原图区域；保留完整内容，未填满部分请核对识别框与原图位置'})
    elif not canvas_matches:
        name = str(element.get('name') or '当前图层')[:120]
        expected = ('；图层区域 '+str(round(w))+'×'+str(round(h))) if valid else ''
        raise ValueError('“'+name+'”返回 '+str(actual[0])+'×'+str(actual[1])+'，与原图画布 '+str(width)+'×'+str(height)+expected+' 的比例不匹配；原始结果已保留，请核对该层区域')
    elif im.size != (width, height):
        im = im.resize((width, height), Image.Resampling.LANCZOS)
    result = info(im)
    if spec.get('background') and result['checkerboard'] and not spec.get('allow_checkerboard'):
        raise ValueError('模型把背景画成了棋盘格，不能作为完整背景交付。原始返回文件已保留，请核对或使用原图像素提取')
    if spec.get('background') and result['alphaMin'] != 255:
        raise ValueError('背景未完整填充，请重新补全背景')
    if result['bbox'] is None:
        raise ValueError('素材完全透明，没有可显示像素')
    save(im, spec['output'])
    return {**result, 'actualPixels': actual, 'resized': actual != [width, height], 'aligned': aligned, 'framing': framing, 'placementIssues': placement_issues}


def crop_layer(spec):
    im = load(spec['input'])
    box = im.getchannel('A').point(lambda a: 255 if a >= 4 else 0).getbbox()
    if not box:
        raise ValueError('图层没有可见内容，无法裁出素材')
    crop = im.crop(box)
    save(crop, spec['output'])
    return {'bounds': {'x': box[0], 'y': box[1], 'width': crop.width, 'height': crop.height}, **info(crop)}


def split_flat_paint_background(spec):
    """Separate a reliably flat margin from its environment without altering pixels."""
    import numpy as np
    im = load(spec['input'])
    rgb = np.asarray(im).copy()
    h, w = rgb.shape[:2]
    if np.any(rgb[:, :, 3] != 255) or min(w, h) < 40:
        return {'eligible': False}
    s = max(10, min(w, h) // 25)
    corners = [rgb[:s, :s, :3], rgb[:s, -s:, :3], rgb[-s:, :s, :3], rgb[-s:, -s:, :3]]
    medians = [np.median(c.reshape(-1, 3), axis=0) for c in corners]
    stable = [np.percentile(np.max(np.abs(c.astype('int16') - m), axis=2), 95) <= 10 for c, m in zip(corners, medians)]
    choices = [[j for j in range(4) if stable[j] and np.max(np.abs(medians[i] - medians[j])) <= 8] for i in range(4) if stable[i]]
    group = max(choices, key=len, default=[])
    if len(group) < 3:
        return {'eligible': False}
    color = np.median(np.stack([medians[i] for i in group]), axis=0).astype('uint8')
    mask = np.max(np.abs(rgb[:, :, :3].astype('int16') - color.astype('int16')), axis=2) > 12
    # Close tiny near-background-coloured holes inside painted scenery. Their
    # original colours remain unchanged; only pixel ownership moves to the scene.
    mask = np.asarray(Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))) > 0
    fraction = float(mask.mean())
    if not .005 < fraction < .75:
        return {'eligible': False}
    # Keep the original near-flat paper texture on the base. Its visible pixels
    # and every environment pixel reconstruct the input without rounding drift.
    base = rgb.copy()
    base[mask, :3] = color
    scene = rgb.copy()
    scene[:, :, 3] = np.where(mask, 255, 0).astype('uint8')
    save(Image.fromarray(base, 'RGBA'), spec['base'])
    save(Image.fromarray(scene, 'RGBA'), spec['scene'])
    return {'eligible': True, 'color': color.tolist(), 'sceneFraction': fraction}


def background_plate(spec):
    original, generated = load(spec['source']), load(spec['input'])
    if original.size != generated.size:
        raise ValueError('背景补全与原图尺寸不一致')
    if spec.get('preserveVisible'):
        # Model reconstruction owns only independently removed image/shape
        # footprints. Keep visible source background, including its lighting.
        from refine_layered_text import clean_background
        import tempfile
        with tempfile.TemporaryDirectory() as directory:
            cleaned = str(Path(directory) / 'clean.png')
            import cv2,numpy as np
            from infer_text_style import pixel_foreground
            ink_mask=Image.new('L',original.size)
            for e in spec['elements']:
                if not e.get('enabled',True) or not e.get('nativeText'):continue
                b=e.get('recognitionBounds') or e
                box=(max(0,int(b['x'])-4),max(0,int(b['y'])-4),min(original.width,int(b['x']+b['width'])+4),min(original.height,int(b['y']+b['height'])+4))
                fg=pixel_foreground(original,box,e.get('sourceTextColor') or e.get('color'))
                if fg:
                    tile=fg['mask'].resize((max(1,round(fg['mask'].width/fg['sx'])),max(1,round(fg['mask'].height/fg['sy']))))
                    patch=Image.new('L',original.size);patch.paste(tile,(round(fg['left']),round(fg['top'])));ink_mask=ImageChops.lighter(ink_mask,patch)
            base=Image.fromarray(cv2.inpaint(np.array(original.convert('RGB')),np.array(ink_mask.filter(ImageFilter.MaxFilter(7))),5,cv2.INPAINT_NS)).convert('RGBA')
            result={'issues':[]}
            mask = Image.new('L', original.size, 0)
            for e in spec['elements']:
                if not e.get('enabled', True) or e['type'] not in ('image','shape'): continue
                if e.get('typographyKind'): continue
                path = e.get('file')
                if path and Path(path).is_file():
                    layer = load(path)
                    if layer.size == original.size:
                        mask = ImageChops.lighter(mask,layer.getchannel('A'))
                        continue
                ImageDraw.Draw(mask).rectangle((e['x'],e['y'],e['x']+e['width']-1,e['y']+e['height']-1),fill=255)
            base = Image.composite(generated,base,mask)
            save(base,spec['output'])
            return {**info(base),'engine':'source-visible-model-hidden-background',
                'sourceBackgroundPixels':mask.histogram()[0],'issues':result.get('issues',[])}
    # Even feathered source/model mixing creates visible rectangular tonal
    # boundaries on a gradient or tabletop. Never paste the text-bearing source
    # back into a completed plate. Exact flat artwork has its separate local
    # source_flat path; photograph panels retain source pixels in their layers.
    save(generated, spec['output'])
    return {**info(generated),'sourceBackgroundPixels':0,'engine':'coherent-generated-background'}


def source_flat(spec):
    """Only reconstruct a flat plate when all visible background agrees.

    Extraction copies original pixels; overlapping unmerged elements make this
    path ineligible, rather than pretending to recover an occluded subject.
    """
    im = load(spec['input'])
    rgb = im.convert('RGB')
    color = rgb.getpixel((0, 0))
    difference = ImageChops.difference(rgb, Image.new('RGB', im.size, color))
    r, g, b = difference.split()
    delta = ImageChops.lighter(ImageChops.lighter(r, g), b)
    foreground = delta.point(lambda x: 255 if x > 4 else 0)
    outside = Image.new('L', im.size, 255)
    draw = ImageDraw.Draw(outside)
    for e in spec['elements']:
        if e['type'] == 'background':
            continue
        draw.rectangle((e['x'] - 2, e['y'] - 2, e['x'] + e['width'] + 2, e['y'] + e['height'] + 2), fill=0)
    pixels = outside.histogram()[255]
    mismatches = ImageChops.multiply(outside, foreground).histogram()[255]
    if pixels < im.width * im.height * .15 or mismatches > max(5, pixels * .001):
        return {'eligible': False}
    # Every border must agree too: a texture hidden by erroneous boxes is not
    # a verified flat background.
    border = Image.new('L', im.size)
    ImageDraw.Draw(border).rectangle((0, 0, im.width - 1, im.height - 1), outline=255, width=2)
    if ImageChops.multiply(border, foreground).histogram()[255] > 5:
        return {'eligible': False}
    e = spec['element']
    if e['type'] == 'background':
        result = Image.new('RGBA', im.size, (*color, 255))
    else:
        x, y, w, h = e['x'], e['y'], e['width'], e['height']
        merged = set(e.get('mergedIds', []))
        for other in spec['elements']:
            if other['id'] == e['id'] or other['id'] in merged or other['type'] == 'background':
                continue
            overlap = max(0, min(x + w, other['x'] + other['width']) - max(x, other['x'])) * max(0, min(y + h, other['y'] + other['height']) - max(y, other['y']))
            if overlap > 4:
                return {'eligible': False, 'reason': 'overlapping-elements'}
        region = Image.new('L', im.size)
        ImageDraw.Draw(region).rectangle((x, y, x + w - 1, y + h - 1), fill=255)
        alpha = ImageChops.multiply(foreground, region)
        if not alpha.getbbox():
            return {'eligible': False}
        result = im.copy()
        result.putalpha(ImageChops.multiply(alpha, im.getchannel('A')))
    save(result, spec['output'])
    return {'eligible': True, 'engine': 'source-pixel-flat', 'color': list(color), **info(result)}


def assemble(spec):
    root = Path(spec['directory']).resolve()
    width, height = spec['width'], spec['height']
    if width * height > MAX_PIXELS:
        raise ValueError('画布超过2000万像素')
    preview = Image.new('RGBA', (width, height))
    layers, total = [], 0
    for i, b in enumerate(sorted(spec['elements'], key=lambda b: b['z'])):
        if not b.get('enabled', True):
            continue
        file = Path(b.get('contentFile') or b['file']).resolve()
        if not file.is_relative_to(root):
            raise ValueError('素材路径不属于当前拆层任务')
        im = load(file)
        bounds = b.get('bounds') if b.get('contentFile') else None
        if bounds:
            if im.size != (bounds['width'], bounds['height']):
                raise ValueError('素材尺寸与图层边界不一致：' + b['name'])
            preview.alpha_composite(im, (bounds['x'], bounds['y']))
            bbox = (bounds['x'], bounds['y'], bounds['x'] + im.width, bounds['y'] + im.height)
        else:
            if im.size != (width, height):
                raise ValueError('图层画布尺寸不一致：' + b['name'])
            preview.alpha_composite(im)
            bbox = im.getchannel('A').getbbox()
        if not bbox:
            raise ValueError('空图层：' + b['name'])
        crop = im if bounds else im.crop(bbox)
        total += crop.width * crop.height
        if total > 100_000_000:
            raise ValueError('图层总像素过多，请减少图层或降低原图尺寸')
        raw = root / ('export-' + str(i) + '.rgba')
        raw.write_bytes(crop.tobytes())
        layers.append({'id': b['id'], 'name': b['name'], 'raw': str(raw), 'left': bbox[0], 'top': bbox[1],
                       'width': crop.width, 'height': crop.height, 'element': b})
    save(preview, root / 'preview.png')
    composite = root / 'composite.rgba'
    composite.write_bytes(preview.tobytes())
    return {'width': width, 'height': height, 'layers': layers, 'composite': str(composite), 'preview': str(root / 'preview.png')}


def exclude_owned_regions(im,e,elements):
    # A rectangle is not an object mask. Erasing nested text/objects here cut
    # holes through cups, forks and labels. Physical ownership is decided from
    # actual alpha plus source-model review; occluded products use extraction.
    return im

def preserve_flat_canvas_margin(spec):
    """Restore a real, border-connected flat canvas (e.g. menu paper).
    No source foreground is pasted back. Large coloured/photographic regions
    keep the generated clean plate; small enclosed ink holes are background.
    """
    import numpy as np
    source=load(spec['source']);generated=load(spec['input'])
    if source.size!=generated.size:raise ValueError('底稿与原图画布尺寸不一致')
    a=np.asarray(source.convert('RGB'));best=None
    for inset in sorted(set([0,2,4,8,min(16,int(min(source.size)*.015))])):
        if inset*2>=min(source.size):continue
        border=np.concatenate((a[inset,inset:source.width-inset or None],a[source.height-1-inset,inset:source.width-inset or None],a[inset:source.height-inset or None,inset],a[inset:source.height-inset or None,source.width-1-inset]))
        quant=border//8;colors,counts=np.unique(quant,axis=0,return_counts=True);winner=colors[counts.argmax()];score=counts.max()/len(border)
        if best is None or score>best[0]:best=(score,inset,border,quant,winner)
    score,inset,border,quant,winner=best
    if score<.7:return {'applied':False,**info(generated)}
    samples=border[np.all(quant==winner,axis=1)];color=np.median(samples,axis=0).astype('uint8')
    flat=(np.max(np.abs(a.astype('int16')-color),axis=2)<=12).astype('uint8')
    # Scanline components keep this available in the existing NumPy/Pillow
    # runtime; no new OpenCV/SciPy installation is needed on Windows or Mac.
    def components(binary):
        parents=[];runs=[];previous=[]
        def find(i):
            while parents[i]!=i:parents[i]=parents[parents[i]];i=parents[i]
            return i
        for y,row in enumerate(binary):
            changes=np.diff(np.pad(row.astype('int8'),(1,1)));starts=np.flatnonzero(changes==1);ends=np.flatnonzero(changes==-1);current=[];cursor=0
            for x,end in zip(starts,ends):
                i=len(parents);parents.append(i);runs.append((y,int(x),int(end),i));current.append((int(x),int(end),i))
                while cursor<len(previous) and previous[cursor][1]<x:cursor+=1
                j=cursor
                while j<len(previous) and previous[j][0]<=end:
                    left,right=find(i),find(previous[j][2]);parents[left]=right;j+=1
            previous=current
        groups={}
        for y,x,end,i in runs:
            root=find(i);g=groups.setdefault(root,{'runs':[],'area':0,'edge':False});g['runs'].append((y,x,end));g['area']+=end-x;g['edge']|=y<=inset or y>=binary.shape[0]-1-inset or x<=inset or end>=binary.shape[1]-inset
        return groups.values()
    mask=np.zeros_like(flat)
    for g in components(flat):
        if g['edge']:
            for y,x,end in g['runs']:mask[y,x:end]=1
    for g in components(1-mask):
        if not g['edge'] and g['area']<source.width*source.height*.025:
            for y,x,end in g['runs']:mask[y,x:end]=1
    tile=Image.new('RGBA',source.size,tuple(map(int,color))+(255,));generated.paste(tile,(0,0),Image.fromarray(mask*255).filter(ImageFilter.GaussianBlur(2)))
    # Never copy source RGB: near-white antialiased ink otherwise survives as
    # ghost glyphs. Only the verified paper colour is restored, with soft edges.
    save(generated,spec['output'])
    return {'applied':True,'restoredPixels':int(mask.sum()),**info(generated)}


def run(spec):
    op = spec.get('operation', 'inspect')
    if op == 'recover-saved-layers':
        import hashlib
        root=Path(spec['directory']).resolve(); width=int(spec['width']); height=int(spec['height'])
        def digest(im): return hashlib.sha256(im.tobytes()).digest()
        rows=[]; missing=[]
        for e in spec['elements']:
            if not e.get('enabled', True): continue
            ident=e['id']
            if not ident or '/' in ident or '\\' in ident or ident in ('.','..'): raise ValueError('图层编号无效')
            crops=list((root/'layers').glob(ident+'-*.png'))
            if len(crops)!=1: missing.append(ident);continue
            if not crops[0].resolve().is_relative_to(root):raise ValueError('恢复图层路径超出任务目录')
            crop=load(crops[0]);expected=digest(crop);matches=[]
            for path in (root/'assets').glob(ident+'-*.png'):
                try:
                    if not path.resolve().is_relative_to(root):continue
                    im=load(path)
                    if im.size!=(width,height):continue
                    box=im.getchannel('A').point(lambda a:255 if a>=4 else 0).getbbox()
                    if box and (box[2]-box[0],box[3]-box[1])==crop.size and digest(im.crop(box))==expected:
                        matches.append((path,box))
                except (OSError,ValueError):continue
            if not matches or len({tuple(box) for _,box in matches})!=1:missing.append(ident);continue
            path,box=matches[0]
            rows.append({'id':ident,'file':str(path),'contentFile':str(crops[0]),'bounds':{'x':box[0],'y':box[1],'width':crop.width,'height':crop.height}})
        return {'layers':rows,'missing':missing}
    if op == 'split-flat-paint-background': return split_flat_paint_background(spec)
    if op == 'painting-background-correction':
        import numpy as np
        actual = np.array(load(spec['input']))
        model = np.array(load(spec['model']))
        if actual.shape != model.shape or np.any(actual[:, :, 3] != 255) or np.any(model[:, :, 3] != 255):
            raise ValueError('背景素材画幅或透明度不一致，无法生成原貌校正层')
        changed = np.any(actual[:, :, :3] != model[:, :, :3], axis=2)
        if not changed.any(): return {'eligible': False}
        actual[:, :, 3] = np.where(changed, 255, 0).astype('uint8')
        save(Image.fromarray(actual, 'RGBA'), spec['output'])
        return {'eligible': True, 'changedPixels': int(changed.sum())}
    if op in ['text-colors','matte-quality','text-material-ownership','shape-evidence']:
        from layered_quality import text_colors,matte_quality,text_material_ownership,shape_evidence
        return {'text-colors':text_colors,'matte-quality':matte_quality,'text-material-ownership':text_material_ownership,'shape-evidence':shape_evidence}[op](spec)
    if op=='preserve-canvas-margin':return preserve_flat_canvas_margin(spec)
    if op == 'text-presence':
        from infer_text_style import pixel_foreground
        im=load(spec['input']);e=spec['element'];x,y,w,h=[int(e[k]) for k in ('x','y','width','height')]
        fg=pixel_foreground(im,(x,y,min(im.width,x+w),min(im.height,y+h)),e.get('color'),ignore_leaders=True)
        count=sum(fg['mask'].histogram()[1:]) if fg else 0
        return {'hasVisibleInk':count>=8,'inkPixels':count}
    if op == 'source-glyph-cutout':
        from infer_text_style import pixel_foreground
        im=load(spec['input']);e=spec['element'];x,y,w,h=[int(e[k]) for k in ('x','y','width','height')]
        colors=e.get('foregroundColors') or [e.get('sourceTextColor') or e.get('color')]
        colors=[c for c in colors if isinstance(c,str) and len(c)==7 and c.startswith('#')]
        if colors:
            precise=run({**spec,'operation':'graphic-cutout','color_tolerance':45,'element':{**e,'foregroundColors':colors}})
            if precise.get('eligible'):return {**precise,'engine':'source-confirmed-ink-matte'}
        box=(max(0,x-2),max(0,y-2),min(im.width,x+w+2),min(im.height,y+h+2));fg=pixel_foreground(im,box,None,ignore_leaders=False)
        if not fg:raise ValueError('未能提取可靠的原始字形，未使用不透明文字补片')
        mask=fg['mask'].resize((max(1,round(fg['mask'].width/fg['sx'])),max(1,round(fg['mask'].height/fg['sy']))),Image.Resampling.LANCZOS)
        left,top=round(fg['left']),round(fg['top']);tile=im.crop((left,top,left+mask.width,top+mask.height));tile.putalpha(mask)
        out=Image.new('RGBA',im.size);out.paste(tile,(left,top));save(out,spec['output']);return info(out)
    if op == 'place-cutout':
        im=load(spec['input']);e=spec['element'];w,h=int(e['width']),int(e['height'])
        if im.size!=(w,h):raise ValueError('本地抠图改变了素材尺寸，未强行拉伸')
        if not info(im)['hasTransparency']:raise ValueError('本地抠图未产生有效透明区域')
        out=Image.new('RGBA',(int(spec['width']),int(spec['height'])));out.paste(im,(int(e['x']),int(e['y'])));exclude_owned_regions(out,e,spec.get('elements',[]));save(out,spec['output']);return info(out)
    if op == 'clip-paint-scene':
        import numpy as np
        scene=load(spec['input']);frame=load(spec['frame'])
        if scene.size!=frame.size:raise ValueError('绘画场景与边框画布不一致')
        wall=frame.getchannel('A').point(lambda v:255 if v>=32 else 0).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
        flood=wall.copy();ImageDraw.floodfill(flood,(0,0),128,thresh=0)
        holes=flood.point(lambda v:255 if v==0 else 0)
        if not holes.getbbox() or sum(holes.histogram()[1:])<scene.width*scene.height*.01:raise ValueError('边框未形成可靠内部区域，未用矩形代替真实轮廓')
        bounds=frame.getchannel('A').getbbox();selected=None;best=0;pending=holes.copy()
        for fy in [.5,.35,.65]:
            for fx in [.5,.35,.65]:
                point=(round(bounds[0]+(bounds[2]-bounds[0])*fx),round(bounds[1]+(bounds[3]-bounds[1])*fy))
                if pending.getpixel(point)!=255:continue
                marked=pending.copy();ImageDraw.floodfill(marked,point,128,thresh=0);component=marked.point(lambda v:255 if v==128 else 0);area=sum(component.histogram()[1:]);pending=ImageChops.subtract(pending,component)
                if area>best:best=area;selected=component
        if selected is None:raise ValueError('边框内部区域无法定位')
        # The framed scene must also extend under the frame and its leaves.
        # Otherwise hiding/moving the frame exposes a frame-shaped hole.
        interior=selected.filter(ImageFilter.MaxFilter(5));frame_mask=frame.getchannel('A').point(lambda v:255 if v>=128 else 0)
        mask=ImageChops.lighter(interior,frame_mask);a=np.asarray(scene.getchannel('A'));m=np.asarray(mask)>0
        if np.any(a[m]<250):raise ValueError('边框下方场景尚未补满，不能把透明洞当作绘画底层')
        scene.putalpha(mask);save(scene,spec['output']);return {'engine':'paint-frame-clipping','interiorPixels':int(m.sum()),**info(scene)}
    if op == 'source-visible-details':
        import numpy as np
        source=load(spec['source']);preview=load(spec['input'])
        if source.size!=preview.size:raise ValueError('原图细节核对尺寸不一致')
        a=np.asarray(source.convert('RGB')).astype('int16');b=np.asarray(preview.convert('RGB')).astype('int16')
        delta=np.max(np.abs(a-b),axis=2);threshold=2;mask=delta>threshold;fraction=float(mask.mean())
        report={'eligible':fraction<=.06,'changedFraction':fraction,'threshold':threshold,'meanError':float(np.abs(a-b).mean()),'maxError':int(delta.max()),'layers':[]}
        # This is a small visible-pixel repair, never an entire original-image
        # cover. Large semantic omissions must still go through reconstruction.
        if not report['eligible']:return report
        root=Path(spec['directory']);root.mkdir(parents=True,exist_ok=True)
        for row in range(2):
            for col in range(2):
                x0,x1=col*source.width//2,(col+1)*source.width//2;y0,y1=row*source.height//2,(row+1)*source.height//2
                region=Image.new('L',source.size);part=Image.fromarray((mask[y0:y1,x0:x1]*255).astype('uint8')).filter(ImageFilter.MaxFilter(3));region.paste(part,(x0,y0))
                bounds=region.getbbox()
                if not bounds:continue
                out=source.copy();out.putalpha(region);file=root/('source-detail-'+str(row)+'-'+str(col)+'.png');save(out,file)
                report['layers'].append({'id':'source-detail-'+str(row)+'-'+str(col),'file':str(file),'x':bounds[0],'y':bounds[1],'width':bounds[2]-bounds[0],'height':bounds[3]-bounds[1]})
        return report
    if op == 'compare-source-pixels':
        import numpy as np
        a=np.asarray(load(spec['source']).convert('RGB')).astype('int16');b=np.asarray(load(spec['input']).convert('RGB')).astype('int16')
        if a.shape!=b.shape:raise ValueError('核对画布尺寸不同')
        delta=np.abs(a-b);return {'verified':int(delta.max())<=2,'maxError':int(delta.max()),'meanError':float(delta.mean())}
    if op == 'painting-qa-preview':
        im=load(spec['input']);base=Image.new('RGBA',im.size,(150,150,150,255));base.alpha_composite(im);save(base,spec['output']);return {'width':im.width,'height':im.height}
    if op == 'painting-source-ownership':
        import numpy as np
        source=load(spec['source']);rows=sorted(spec['elements'],key=lambda e:e['z'])
        if source.getchannel('A').getextrema()!=(255,255):raise ValueError('带透明的原图尚不能可靠保留源像素')
        if len(rows)<2 or rows[0]['type']!='background' or any(e['type']!='image' for e in rows[1:]):raise ValueError('原像素绘画分层需要一个背景和独立图片图层')
        images=[load(e['input']) for e in rows]
        if any(im.size!=source.size for im in images):raise ValueError('分层素材与原图画布尺寸不一致')
        original=np.asarray(source);arrays=[np.array(im) for im in images]
        masks=[]
        source_brightness=original[:,:,:3].astype('uint16').sum(axis=2)
        for row,a in zip(rows[1:],arrays[1:]):
            mask=a[:,:,3]>=128
            if not row.get('paintClipId'):
                # Recover only bright source strokes near bright candidate
                # strokes; never expand entire objects into their background.
                bright=mask&(a[:,:,:3].astype('uint16').sum(axis=2)>=660)
                if bright.any():
                    nearby=np.asarray(Image.fromarray((bright*255).astype('uint8')).filter(ImageFilter.MaxFilter(21)))>0
                    mask|=nearby&(source_brightness>=660)
            masks.append(mask)
        if not all(mask.any() for mask in masks):raise ValueError('独立层蒙版为空，不能分配原图像素')
        covered=np.zeros(original.shape[:2],dtype=bool)
        for mask in masks:covered|=mask
        outdir=Path(spec['directory']);outdir.mkdir(parents=True,exist_ok=True);outputs=[]
        bg=original.copy();repaired=align_hidden_background(original,arrays[0],covered);bg[covered]=repaired[covered];bg[:,:,3]=255
        file=outdir/(rows[0]['id']+'.png');save(Image.fromarray(bg),file);outputs.append({'id':rows[0]['id'],'file':str(file)})
        upper=np.zeros(original.shape[:2],dtype=bool)
        for i in range(len(masks)-1,-1,-1):
            mask=masks[i];a=arrays[i+1].copy();visible=mask&~upper
            a[visible,:3]=original[visible,:3];a[~mask,:3]=0;a[:,:,3]=np.where(mask,255,0).astype('uint8')
            file=outdir/(rows[i+1]['id']+'.png');save(Image.fromarray(a),file);outputs.append({'id':rows[i+1]['id'],'file':str(file)})
            upper|=mask
        return {'engine':'source-visible-with-reconstructed-occlusion','outputs':outputs,'foregroundPixels':int(covered.sum()),'maskThreshold':128}
    if op == 'source-alpha-transfer':
        source=load(spec['source']);candidate=load(spec['input'])
        if source.size!=candidate.size:raise ValueError('模型蒙版与原图未对齐，未替换原图像素')
        source.putalpha(candidate.getchannel('A').point(lambda v:255 if v>=16 else 0) if spec.get('binary') else candidate.getchannel('A'));save(source,spec['output']);return {'engine':'source-pixels-model-alpha',**info(source)}
    if op == 'photo-owned-overlays':
        import cv2,numpy as np
        e=spec['element'];source=load(spec['input']);x,y,w,h=[int(e[k]) for k in ('x','y','width','height')]
        box=(x,y,x+w,y+h);mask=Image.new('L',(w,h));owned=[]
        for n in spec['elements']:
            if not n.get('enabled',True) or n['id']==e['id'] or n['type']=='background':continue
            # Only independent objects above this photo own pixels here.
            # A containing rectangle alone is not evidence of an overlay.
            if n.get('embeddedInMaterial') or n.get('z',1)<=e.get('z',0):continue
            if not(x<=n['x'] and y<=n['y'] and n['x']+n['width']<=x+w and n['y']+n['height']<=y+h):continue
            if n.get('extractionMode')=='photo':continue
            path=n.get('file')
            if not path or not Path(path).is_file():continue
            layer=load(path)
            if layer.size!=source.size:continue
            alpha=layer.getchannel('A').crop(box)
            if n.get('graphicKind')=='flat' and not n.get('sourceShapeFallback'):
                # Lock visible decoration pixels to the source. The model only
                # supplies a matte, not a replacement arrow or symbol.
                full=layer.getchannel('A').point(lambda v:255 if v>=16 else 0)
                restored=source.copy();restored.putalpha(full);save(restored,path)
                alpha=full.crop(box)
            mask=ImageChops.lighter(mask,alpha);owned.append(n['id'])
        tile=source.crop(box)
        if owned:tile=Image.fromarray(cv2.inpaint(np.array(tile.convert('RGB')),np.array(mask.point(lambda v:255 if v>=250 else 0)),5,cv2.INPAINT_NS)).convert('RGBA')
        out=Image.new('RGBA',source.size);out.paste(tile,(x,y));save(out,spec['output']);return {**info(out),'owned':owned,'engine':'source-photo-owned-overlays'}
    if op == 'source-surface':
        # Keep the original gradient/translucent card appearance and remove
        # owned text locally. This is a raster surface, never a solid vector.
        import re
        e=spec['element'];w,h=int(e['width']),int(e['height'])
        name=e.get('name','')+' '+e.get('description','')
        radius=e.get('surfaceRadius',e.get('radius',0))
        if e['type']!='shape' and 'surfaceRadius' not in e:
            if e.get('graphicKind')!='flat':return {'eligible':False}
            if re.search(r'圆底|渐变圆|圆形|circle',name,re.I) and .85<w/max(1,h)<1.15:radius=min(w,h)/2
            elif re.search(r'胶囊|capsule|pill|标签底形|标签底框',name,re.I) and w>h*1.5:radius=h/2
            else:return {'eligible':False}
        source=load(spec['input']);x,y=int(e['x']),int(e['y']);tile=source.crop((x,y,x+w,y+h))
        mask=Image.new('L',(w,h),0);large_mask=Image.new('L',(w,h),0);text_rects=Image.new('L',(w,h),0)
        from infer_text_style import pixel_foreground
        for t in spec.get('elements',[]):
            if not t.get('enabled',True) or t.get('type')!='text':continue
            b=t.get('recognitionBounds') or t
            if not(x<=b['x'] and y<=b['y'] and b['x']+b['width']<=x+w and b['y']+b['height']<=y+h):continue
            box=(max(x,int(b['x'])-2),max(y,int(b['y'])-2),min(x+w,int(b['x']+b['width'])+2),min(y+h,int(b['y']+b['height'])+2))
            ImageDraw.Draw(text_rects).rectangle((box[0]-x,box[1]-y,box[2]-x-1,box[3]-y-1),fill=255)
            fg=pixel_foreground(source,box,t.get('sourceTextColor') or t.get('color'))
            if not fg:continue
            ink=fg['mask'].resize((max(1,round(fg['mask'].width/fg['sx'])),max(1,round(fg['mask'].height/fg['sy']))))
            patch=Image.new('L',(w,h));patch.paste(ink,(round(fg['left'])-x,round(fg['top'])-y));mask=ImageChops.lighter(mask,patch)
        # A card is a complete surface below its owned photos/icons, not a
        # second flattened copy of those objects. Only higher-z containment
        # supplies removal evidence; adjacent/background objects stay intact.
        for n in spec.get('elements',[]):
            if not n.get('enabled',True) or n['id']==e['id'] or n['type'] in ('text','background') or n.get('embeddedInMaterial'):continue
            if n.get('z',0)<=e.get('z',0):continue
            if n['x']>=x+w or n['y']>=y+h or n['x']+n['width']<=x or n['y']+n['height']<=y:continue
            if n['width']*n['height']>=w*h*.98:continue
            target=large_mask if n.get('extractionMode')=='photo' and n['width']*n['height']>w*h*.12 else mask
            ImageDraw.Draw(target).rectangle((n['x']-x,n['y']-y,n['x']+n['width']-x-1,n['y']+n['height']-y-1),fill=255)
        if large_mask.getbbox():mask=ImageChops.lighter(mask,text_rects)
        if mask.getbbox() or large_mask.getbbox():
            import cv2,numpy as np
            rgb=np.array(tile.convert('RGB'));m=np.array(mask.filter(ImageFilter.MaxFilter(7)));large=np.array(large_mask)
            if large_mask.getbbox():
                # Large covered card interiors need a smooth surface, not
                # texture cloned from the photo. Fit only exposed card pixels.
                yy,xx=np.mgrid[:h,:w];valid=(m==0)&(large==0)&(xx>4)&(xx<w-5)&(yy>4)&(yy<h-5)
                if radius:
                    dx=np.maximum(np.maximum(radius-xx,xx-(w-1-radius)),0);dy=np.maximum(np.maximum(radius-yy,yy-(h-1-radius)),0)
                    valid &= dx*dx+dy*dy<=max(1,radius-2)**2
                ys,xs=np.where(valid)
                if len(xs)<16:raise ValueError('底框没有足够可见表面，不能把上层照片当作底框')
                step=max(1,len(xs)//5000);xs,ys=xs[::step],ys[::step]
                design=np.column_stack((np.ones(len(xs)),xs/max(1,w),ys/max(1,h)))
                coef=np.linalg.lstsq(design,rgb[ys,xs].astype(float),rcond=None)[0]
                field=coef[0]+xx[...,None]/max(1,w)*coef[1]+yy[...,None]/max(1,h)*coef[2]
                rgb[large>0]=np.rint(np.clip(field[large>0],0,255)).astype('uint8')
            if np.any(m):
                rgb=cv2.inpaint(rgb,m,5,cv2.INPAINT_NS)
                if large_mask.getbbox():
                    # Smooth the removed label regions against their actual
                    # boundary colours, leaving every unmasked gradient pixel
                    # intact. Filling the whole card would flatten its design.
                    selected=m>0;field=rgb.astype('float32')
                    for _ in range(320):
                        smooth=cv2.blur(field,(3,3));field[selected]=smooth[selected]
                    rgb[selected]=np.rint(np.clip(field[selected],0,255)).astype('uint8')
            tile=Image.fromarray(rgb).convert('RGBA')
        alpha=Image.new('L',(w*4,h*4));ImageDraw.Draw(alpha).rounded_rectangle((0,-radius*4 if y==0 else 0,w*4-1,h*4-1),radius=max(0,radius*4),fill=255)
        tile.putalpha(alpha.resize((w,h),Image.Resampling.LANCZOS));out=Image.new('RGBA',source.size);out.paste(tile,(x,y));save(out,spec['output'])
        return {'eligible':True,'engine':'source-surface-text-cleaned','radius':radius,**info(out)}
    if op == 'graphic-cutout':
        source=load(spec['input']);e=spec['element'];colors=e.get('foregroundColors',[])
        if not colors:return {'eligible':False}
        tolerance=max(16,min(80,float(spec.get('color_tolerance',80))))
        rgb=[tuple(int(c[i:i+2],16) for i in (1,3,5)) for c in colors];x,y,w,h=[int(e[k]) for k in ('x','y','width','height')]
        tile=source.crop((x,y,x+w,y+h));mask=Image.new('L',(w,h));mp=mask.load();p=tile.load()
        import colorsys
        from statistics import median
        hints=[colorsys.rgb_to_hsv(*(v/255 for v in c)) for c in rgb]
        hue_distance=lambda a,b:min(abs(a-b),1-abs(a-b))*360
        border=[p[xx,0][:3] for xx in range(w)]+[p[xx,h-1][:3] for xx in range(w)]+[p[0,yy][:3] for yy in range(h)]+[p[w-1,yy][:3] for yy in range(h)]
        bg=colorsys.rgb_to_hsv(*(median(c[k] for c in border)/255 for k in range(3)))
        hue_ink=tolerance<=45 and bg[1]>.2 and all(c[1]>.3 and hue_distance(c[0],bg[0])>28 for c in hints)

        for yy in range(h):
            for xx in range(w):
                distance=min(max(abs(p[xx,yy][k]-c[k]) for k in range(3)) for c in rgb)
                if hue_ink:
                    hue,saturation,value=colorsys.rgb_to_hsv(*(p[xx,yy][k]/255 for k in range(3)))
                    coverage=max(max(0,min(1,(25-hue_distance(hue,c[0]))/12)) for c in hints) if saturation>.18 else 0
                else:coverage=max(0,min(1,(tolerance-distance)/max(16,tolerance*.5625)))
                mp[xx,yy]=round(255*coverage)
        coverage=sum(mask.histogram()[1:])/(w*h)
        if coverage<.002 or coverage>.72:return {'eligible':False}
        tile.putalpha(mask);out=Image.new('RGBA',source.size);out.paste(tile,(x,y));exclude_owned_regions(out,e,spec.get('elements',[]));save(out,spec['output']);return {'eligible':True,'engine':'hd-graphic-color-matte',**info(out)}
    if op == 'stitch-hd-tiles':
        source=load(spec['input']);tiles=spec['tiles'];prepared=[]
        for t in tiles:
            image=load(t['file']);r=t['region']
            if abs(math.log((image.width/image.height)/(r['width']/r['height'])))>.025:raise ValueError('高清分区返回改变构图比例：'+t['id'])
            prepared.append((t,image))
        scale=min(min(im.width/t['region']['width'],im.height/t['region']['height']) for t,im in prepared)
        if scale<1.2:raise ValueError('高清分区未达到原图1.2倍实际像素，不作为高清成功')
        w,h=round(source.width*scale),round(source.height*scale)
        if w*h>MAX_PIXELS:raise ValueError('高清拼接超过2000万像素')
        result=Image.new('RGBA',(w,h))
        for t,im in prepared:
            r,c=t['region'],t['core'];x1,y1=round(c['x']*scale),round(c['y']*scale);x2,y2=round((c['x']+c['width'])*scale),round((c['y']+c['height'])*scale)
            box=((c['x']-r['x'])*im.width/r['width'],(c['y']-r['y'])*im.height/r['height'],(c['x']+c['width']-r['x'])*im.width/r['width'],(c['y']+c['height']-r['y'])*im.height/r['height'])
            part=im.transform((x2-x1,y2-y1),Image.Transform.EXTENT,box,resample=Image.Resampling.BICUBIC);result.paste(part,(x1,y1))
        save(result,spec['output']);return info(result)
    if op == 'reference-canvas':
        im=load(spec['input']);w,h=int(spec['width']),int(spec['height'])
        if w*h>MAX_PIXELS or min(w,h)<1:raise ValueError('参考画布尺寸无效')
        if abs(math.log((im.width/im.height)/(w/h)))>.025:raise ValueError('高清返回改变了原图长宽比例，未采用')
        # Only a comparison reference is resampled; generated master and
        # original input remain separate and unchanged on disk.
        im=im.resize((w,h),Image.Resampling.LANCZOS);save(im,spec['output']);return info(im)
    if op == 'inspect':
        im = load(spec['input'])
        if spec.get('output'):
            save(im, spec['output'])
        return info(im)
    if op == 'enhanced-region':
        from PIL import ImageOps
        im=load(spec['input']);source=load(spec['source']);e=spec['element']
        x,y,w,h=[int(e[k]) for k in ('x','y','width','height')]
        if min(w,h)<1 or x<0 or y<0 or x+w>source.width or y+h>source.height:raise ValueError('高清区域无效')
        if abs(math.log((im.width/im.height)/(w/h)))>.12:raise ValueError('高清素材构图比例与原区域不符')
        scale=max(im.width/w,im.height/h);size=(max(w,round(w*scale)),max(h,round(h*scale)))
        if size[0]*size[1]>MAX_PIXELS:raise ValueError('高清素材超过2000万像素')
        # Small aspect rounding differences use original edge pixels as padding,
        # never stretch the subject or crop it. AI keeps this high-density PNG.
        tile=source.crop((x,y,x+w,y+h)).resize(size,Image.Resampling.LANCZOS)
        sharp=ImageOps.contain(im,size,Image.Resampling.LANCZOS);tile.alpha_composite(sharp,((size[0]-sharp.width)//2,(size[1]-sharp.height)//2))
        save(tile,spec['highOutput']);placed=Image.new('RGBA',source.size);placed.paste(tile.resize((w,h),Image.Resampling.LANCZOS),(x,y));save(placed,spec['output'])
        return {**info(placed),'highResolutionPixels':list(size)}
    if op == 'verify-source-regions':
        source=load(spec['source']);preview=load(spec['input'])
        if source.size!=preview.size:raise ValueError('核验画布尺寸不同')
        exact=[]
        for e in spec['elements']:
            b=e.get('bounds') or e;x,y,w,h=[int(b[k]) for k in ('x','y','width','height')]
            if min(w,h)>0 and x>=0 and y>=0 and x+w<=source.width and y+h<=source.height:
                delta=ImageChops.difference(source.crop((x,y,x+w,y+h)),preview.crop((x,y,x+w,y+h)))
                if e.get('file'):
                    mask=load(e['file']).getchannel('A').crop((x,y,x+w,y+h))
                    delta=Image.merge('RGBA',tuple(ImageChops.multiply(channel,mask) for channel in delta.split()))
                if not any(channel.getbbox() for channel in delta.split()):exact.append(e['id'])
        return {'exact':exact}
    if op == 'source-object-region':
        from layered_structure import source_object_region
        return source_object_region(spec)
    if op == 'exclude-native-text':
        im=load(spec['input']);alpha=im.getchannel('A');draw=ImageDraw.Draw(alpha)
        for e in spec['elements']:
            b=dict(e.get('cleanupBounds') or e)
            if e.get('bounds'):
                actual=e['bounds'];right=max(b['x']+b['width'],actual['x']+actual['width']);bottom=max(b['y']+b['height'],actual['y']+actual['height']);b['x']=min(b['x'],actual['x']);b['y']=min(b['y'],actual['y']);b['width']=right-b['x'];b['height']=bottom-b['y']
            draw.rectangle((max(0,math.floor(b['x']-3)),max(0,math.floor(b['y']-3)),min(im.width,math.ceil(b['x']+b['width']+3)),min(im.height,math.ceil(b['y']+b['height']+3))),fill=0)
        im.putalpha(alpha);save(im,spec['output']);return {**info(im),'empty':alpha.getbbox() is None}
    if op == 'analysis-crop':
        im=load(spec['input']);r=spec['region'];x,y,w,h=[int(r[k]) for k in ('x','y','width','height')]
        if x<0 or y<0 or w<1 or h<1 or x+w>im.width or y+h>im.height:raise ValueError('分析区域无效')
        crop=im.crop((x,y,x+w,y+h));draw=ImageDraw.Draw(crop)
        for e in spec.get('exclude',[]):
            if e.get('enabled',True):draw.rectangle((e['x']-x,e['y']-y,e['x']+e['width']-x-1,e['y']+e['height']-y-1),fill='white')
        target=spec.get('highlight')
        if target:draw.rectangle((max(0,target['x']-x-3),max(0,target['y']-y-3),min(w-1,target['x']+target['width']-x+2),min(h-1,target['y']+target['height']-y+2)),outline='#ff00aa',width=1)
        save(crop,spec['output']);return info(crop)
    if op == 'source-layout-plate':
        from layered_source_plate import source_plate
        return source_plate(spec)
    if op == 'structure':
        from layered_structure import inspect_structure
        return inspect_structure(spec)
    if op == 'render-structure':
        from layered_structure import render_local
        return render_local(spec)
    if op == 'normalize':
        return normalize(spec)
    if op == 'crop-layer':
        return crop_layer(spec)
    if op == 'background-plate':
        return background_plate(spec)
    if op == 'source-flat':
        return source_flat(spec)
    if op == 'source-text':
        return source_text(spec)
    if op == 'text':
        return render_text(spec)
    if op == 'assemble':
        return assemble(spec)
    raise ValueError('未知像素处理操作')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--spec', required=True)
    args = parser.parse_args()
    spec = json.loads(Path(args.spec).read_text(encoding='utf-8'))
    try:
        result = {'success': True, **run(spec)}
    except Exception as e:
        result = {'success': False, 'error': str(e)}
    encoded = json.dumps(result, ensure_ascii=False)
    if spec.get('result_output'):
        Path(spec['result_output']).write_text(encoded, encoding='utf-8')
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8')
    print(encoded)
    return 0 if result['success'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
