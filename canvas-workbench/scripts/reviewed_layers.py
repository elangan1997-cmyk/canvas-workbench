"""DSH desktop: rebuild a reviewed chat plan, never infer object identity.
Boxes are in original pixels. Only visible artwork is sampled. Filled areas
under a layer are estimates, not recovered parts of the original photograph.
"""
import sys
import json
from pathlib import Path
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont, ImageOps
from infer_text_style import font_candidates

cv2.setNumThreads(1)


def fonts():
    found = {ps: file for _, ps, _, file in font_candidates(False)}
    for base in [Path('/Library/Fonts'), Path.home() / 'Library' / 'Fonts']:
        for family in ['Rounded', 'Display', 'Text']:
            for w in ('Regular', 'Medium', 'Semibold', 'Bold', 'Heavy', 'Black'):
                f = base / ('SF-Pro-' + family + '-' + w + '.otf')
                if f.is_file():
                    found['SFPro' + family + '-' + w] = str(f)
    for base in [Path('/System/Library/Fonts/Supplemental'), Path('C:/Windows/Fonts')]:
        for stem, ps in [('Arial Rounded Bold', 'ArialRoundedMTBold'), ('Arial Bold', 'Arial-BoldMT'),
                         ('Arial', 'ArialMT'), ('arial', 'ArialMT'), ('arialbd', 'Arial-BoldMT'),
                         ('Trebuchet MS Bold', 'TrebuchetMS-Bold'), ('Verdana', 'Verdana'), ('Verdana Bold', 'Verdana-Bold')]:
            f = base / (stem + '.ttf')
            if f.is_file():
                found[ps] = str(f)
    if not found:
        raise RuntimeError('No supported installed substitute fonts')
    return found


def clamp_box(box, W, H, pad=0):
    x, y, w, h = box
    x0, y0, x1, y1 = max(0, round(x-pad)), max(0, round(y-pad)), min(W, round(x+w+pad)), min(H, round(y+h+pad))
    if x1 <= x0 or y1 <= y0:
        raise ValueError('Invalid area')
    return x0, y0, x1, y1


def dominant(a):
    a = a.reshape(-1, 3)
    b = a.astype(np.int32) // 16
    keys = b @ np.array([256,16,1])
    return np.median(a[keys == np.bincount(keys).argmax()], axis=0)


def detect(src, box, rotation, hint=None):
    H, W = src.shape[:2]
    pad = min(14, max(3, round(min(box[2:])*.1)))
    x0,y0,x1,y1 = clamp_box(box,W,H,pad)
    k = int(rotation//90)%4
    crop = np.ascontiguousarray(np.rot90(src[y0:y1,x0:x1],k))
    h,w = crop.shape[:2]
    border = np.concatenate((crop[:2].reshape(-1,3),crop[-2:].reshape(-1,3),crop[:,0],crop[:,-1]))
    bg = dominant(border)
    bins = (crop.astype('int32')//16) @ np.array([256,16,1])
    hist = np.bincount(bins.ravel(), minlength=4096)
    ids = np.argsort(-hist)[:40]
    cs = np.stack([ids//256,(ids//16)%16,ids%16],axis=1)*16+8
    scores = np.linalg.norm(cs-bg,axis=1)**2.25 * hist[ids]**.74
    fg = np.median(crop[bins==ids[np.argmax(scores)]],axis=0)
    if isinstance(hint,str) and len(hint)==7 and hint.startswith('#'):
        target = np.array(list(bytes.fromhex(hint[1:])))
        near = crop[np.linalg.norm(crop-target,axis=2)<40]
        if len(near)>w*h*.01:
            fg = np.median(near,axis=0)
    contrast = max(1.,np.linalg.norm(fg-bg))
    dist = np.linalg.norm(crop-fg,axis=2)
    initial = np.uint8(dist < max(26., contrast*.52))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(initial)
    keep = []
    for i in range(1,n):
        x,y,a,b,area = stats[i]
        if area < max(2,h*h*.00028) or a > w*.6 or b>=h*.985 or b<=h*.025:
            continue
        if cent[i,1]<h*.09 or cent[i,1]>h*.91 or cent[i,0]<pad*.4 or cent[i,0]>w-pad*.4:
            continue
        if a>h*1.55 and b < .14*h:
            continue
        keep.append(i)
    core = np.uint8(np.isin(lab,keep))*255
    if core.sum()==0:
        raise ValueError('No independent ink at '+str(box))
    xx,yy,ww,hh=cv2.boundingRect(core)
    fg=np.median(crop[(core>0)&(dist<max(18,contrast*.22))],axis=0) if ((core>0)&(dist<max(18,contrast*.22))).any() else fg
    # Remove source ink and its JPEG fringe, never the substitute font.
    radius=max(2,min(5,round(hh*.055)))
    mask=cv2.dilate(core,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*radius+1,2*radius+1)))
    out=np.zeros((H,W),'uint8')
    out[y0:y1,x0:x1]=np.rot90(mask,-k)
    bx,by,bw,bh=cv2.boundingRect(np.ascontiguousarray(np.rot90(core,-k)))
    return out, (bx+x0,by+y0,bw,bh),core[yy:yy+hh,xx:xx+ww],tuple(map(int,fg)),tuple(map(int,bg))


def glyph(text,file,size,tracking=0):
    font=ImageFont.truetype(str(file),size)
    b=font.getbbox(text,anchor='ls')
    spacing=tracking*size/1000.
    width=max(1,int(np.ceil(b[2]-b[0]+max(0,len(text)-1)*spacing)))
    im=Image.new('L',(width+20,b[3]-b[1]+20))
    pen=ImageDraw.Draw(im)
    x,y=10-b[0],10-b[1]
    if not tracking:
        pen.text((x,y),text,font=font,anchor='ls',fill=255)
    else:
        for i,ch in enumerate(text):
            adv=font.getlength(text[:i+1])-font.getlength(ch)
            pen.text((x+adv+i*spacing,y),ch,font=font,anchor='ls',fill=255)
    l,t,r,d=im.getbbox()
    return np.asarray(im.crop((l,t,r,d))),x-l,y-t


def match(a,b):
    h,w=b.shape
    v=cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA).astype('float32')/255.
    k=b.astype('float32')/255.
    return float((2*(v*k).sum())/max(1,(v*v).sum()+k.sum()))


def fit(text,target,candidates):
    h,w=target.shape
    first=[]
    for name,file in candidates.items():
        a,*_=glyph(text,file,80)
        size=w*80/a.shape[1]
        ratio=a.shape[0]*size/80/h
        first.append((match(a,target)-.23*abs(1-ratio),size,name))
    best=None
    for _,s,name in sorted(first,reverse=True)[:6]:
        for delta in (-2,-1,0,1,2):
            size=max(8,min(1500,round(s)+delta))
            a,ox,oy=glyph(text,candidates[name],size)
            tracking=round((w-a.shape[1])*1000/size/max(1,len(text)-1))
            if abs(tracking)>65:
                tracking=0
            if tracking:
                a,ox,oy=glyph(text,candidates[name],size,tracking)
            loss=abs(a.shape[1]-w)/w+.34*abs(a.shape[0]-h)/h+.00036*abs(tracking)
            score=match(a,target)
            if best is None or score-loss>best[0]:
                best=(score-loss,a,ox,oy,name,size,tracking,score)
    return best[1:]


def register_ink(a, target):
    # Find the baseline and vertical scale which maximize actual glyph
    # agreement. Padding or an ornament near a line must not stretch a word.
    h,w=target.shape
    ih,iw=a.shape
    pad=max(8,round(h*.42),int(abs(ih-h))+2,int(abs(iw-w))+3)
    model=cv2.copyMakeBorder(target,pad,pad,pad,pad,cv2.BORDER_CONSTANT,value=0)
    model=model.astype('float32')/255
    mass=float(model.sum())
    best=None
    for height in range(max(6,round(ih*.9)),min(round(ih*1.35),h+pad)+1):
        tpl=cv2.resize(a,(iw,height),interpolation=cv2.INTER_LINEAR).astype('float32')/255
        dx=max(2,round(h*.09))
        dy=max(3,round(h*.22))
        midx=pad+round((w-iw)/2)
        midy=pad+round((h-height)/2)
        px=max(0,midx-dx)
        py=max(0,midy-dy)
        area=model[py:midy+height+dy,px:midx+iw+dx]
        if area.shape[0]<height or area.shape[1]<iw:
            continue
        values=cv2.matchTemplate(area,tpl,cv2.TM_CCORR)
        _,peak,_,pos=cv2.minMaxLoc(values)
        quality=2*peak/max(1,mass+float((tpl*tpl).sum()))-.07*abs(height/ih-1)
        if best is None or quality>best[0]:
            best=quality,px+pos[0]-pad,py+pos[1]-pad,height
    if not best:
        return a,0,0,1.
    _,x,y,height=best
    return cv2.resize(a,(iw,height),interpolation=cv2.INTER_LINEAR),x,y,height/ih


def make_text(e,src,candidates):
    rot=int(e.get('rotation',0))
    if rot==270:
        rot=-90
    text=e['text'].strip()
    mask,(x,y,w,h),target,fg,bg=detect(src,e['box'],rot,e.get('color'))
    source_box=[x,y,w,h]
    a,ox,oy,name,size,tracking,score=fit(text,target,candidates)
    scale=1.
    if rot==0:
        a,dx,dy,scale=register_ink(a,target)
        x,y,w,h=x+dx,y+dy,a.shape[1],a.shape[0]
        oy=round(oy*scale)
    ih,iw=a.shape
    if rot==-90:
        ox,oy=oy,iw-ox
    if rot==90:
        ox,oy=ih-oy,ox
    a=np.ascontiguousarray(np.rot90(a,-rot//90))
    H,W=src.shape[:2]
    left=int(np.clip(round(x+(w-a.shape[1])/2),0,max(0,W-a.shape[1])))
    top=int(np.clip(round(y+(h-a.shape[0])/2),0,max(0,H-a.shape[0])))
    if left+a.shape[1]>W or top+a.shape[0]>H:
        raise ValueError('Text outside canvas')
    img=Image.new('RGBA',(a.shape[1],a.shape[0]),fg+(0,))
    img.putalpha(Image.fromarray(a))
    block=dict(type='text',nativeText=True,fontAccepted=True,fontPostScript=name,text=text,
        textAlign='left',fontSize=size,tracking=tracking,rotation=rot,scaleY=scale,color='#%02X%02X%02X'%fg,
        x=left+ox,y=top+oy-size,width=a.shape[1],height=a.shape[0])
    info=dict(text=text,box=source_box,scaleY=scale,fit=round(score,4),ink=list(fg),background=list(bg),font=name,
              size=size,rotation=rot,tracking=tracking)
    return mask, img, left, top, block, info


def panel_mask(item,W,H,clean):
    x,y,r,b=clamp_box(item['box'],W,H)
    out=np.zeros((H,W),'uint8')
    if item['shape']=='ellipse':
        cv2.ellipse(out,((x+r)//2,(y+b)//2),((r-x)//2,(b-y)//2),0,0,360,255,-1)
    elif item['shape']=='polygon':
        cv2.fillPoly(out,[np.round(item['points']).astype('int32')],255)
    else:
        out[y:b,x:r]=255
    if item.get('shapeKind')=='roundedRect' or item.get('visualKind')=='product':
        # Test the actual edge against the model rectangle. Use the largest
        # connected contrasting surface only for an isolated panel.
        px,py,pr,pb=clamp_box(item['box'],W,H,max(14,min(r-x,b-y)*.14))
        sub=clean[py:pb,px:pr]
        bg=dominant(np.concatenate((sub[0],sub[-1],sub[:,0],sub[:,-1])))
        dist=np.linalg.norm(sub-bg,axis=2)
        strength=np.clip(np.median(dist)*.32,16,70)
        binary=cv2.morphologyEx(np.uint8(dist>strength),cv2.MORPH_CLOSE,np.ones((7,7),'uint8'))
        cc,_=cv2.findContours(binary,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
        if cc:
            c=max(cc,key=cv2.contourArea)
            area=cv2.contourArea(c)/max(1,(r-x)*(b-y))
            if .64<area<1.24:
                out[:]=0
                cv2.drawContours(out,[c+np.array([[[px,py]]],'int32')],-1,255,-1)
                out=cv2.dilate(out,np.ones((3,3),'uint8'))
    if not out.any() or out.mean()>254.9:
        raise ValueError('Panel must be independent of background')
    return out


def plate_under(a,m):
    # Large hidden panels only get a neutral estimate. Work against the union
    # so neighboring panels cannot leak into a removed one.
    border=(cv2.dilate(m,np.ones((17,17),'uint8'))>0)&(m==0)
    if not border.any():
        return np.full_like(a,255)
    color=dominant(a[border])
    small=cv2.resize(a,None,fx=.125,fy=.125,interpolation=cv2.INTER_AREA)
    low=cv2.resize(cv2.dilate(m,np.ones((15,15),'uint8')),(small.shape[1],small.shape[0]),interpolation=cv2.INTER_NEAREST)
    small[low>0]=color
    if (low==0).sum()>5:
        small=cv2.inpaint(small,low,3,cv2.INPAINT_NS)
    result=a.copy()
    est=cv2.resize(small,(a.shape[1],a.shape[0]),interpolation=cv2.INTER_LINEAR)
    result[m>0]=est[m>0]
    return result


def restore_surfaces(source, masks, rows):
    """Fit the whole paper instead of interpolating individual letters.
    A JPEG halo takes the shape of the word even when no raw ink survives.
    Keep the original interpolation only on variegated photographic regions.
    """
    occupied=np.zeros(source.shape[:2],"uint8")
    for mask in masks:
        occupied|=mask
    preview=cv2.inpaint(source,occupied,5,cv2.INPAINT_NS)
    preview[occupied==0]=source[occupied==0]
    clean=preview.copy()
    H,W=occupied.shape
    owners=np.zeros((H,W),'uint16')
    for index,m in enumerate(masks,1):
        owners[m>0]=index
    for index,(m,row) in enumerate(zip(masks,rows),1):
        x,y,w,h=row['box']
        pad=int(np.clip(round(min(w,h)*.27),9,22))
        left,top,right,bottom=clamp_box(row['box'],W,H,pad)
        region=np.s_[top:bottom,left:right]
        sample=preview[region].astype('float32')
        center=sample[y-top:y-top+h,x-left:x-left+w]
        color=np.median(center.reshape(-1,3),axis=0)
        err=np.linalg.norm(center-color,axis=2)
        if np.percentile(err,90)>23:
            row['surface']='textured'
            continue
        # Prefer uncontaminated side samples to JPEG-compressed counters.
        free=(cv2.dilate(occupied[region],np.ones((7,7),'uint8'))==0)
        free&=np.linalg.norm(sample-color,axis=2)<12
        if free.sum()>max(30,w*h*.015):
            color=np.median(sample[free],axis=0)
        color=np.rint(color)
        # A constrained plane preserves a mild gradient but cannot trace
        # a glyph contour. Near-uniform capsules remain one solid tone.
        yy,xx=np.mgrid[top:bottom,left:right]
        X=(xx-x)/w-.5
        Y=(yy-y)/h-.5
        plane=np.broadcast_to(color,sample.shape)
        if free.sum()>150:
            grid=np.stack([np.ones_like(X),X,Y],axis=2)
            coeff=np.linalg.lstsq(grid[free],sample[free],rcond=None)[0]
            if 3<np.max(np.abs(coeff[1:]))<14:
                plane=color+np.clip(grid@coeff-color,-6,6)
        dist=np.maximum.reduce([x-xx,xx-(x+w-1),y-yy,yy-(y+h-1)])
        alpha=np.clip((pad-dist)/(pad*.62),0,1)
        # Protect the actual edges of artwork and contrasting decorations.
        approx=np.linalg.norm(sample-plane,axis=2)
        alpha*=np.where(approx<26,1,np.clip((42-approx)/16,0,1))
        owner=owners[region]
        alpha[m[region]>0]=1
        alpha[(owner!=0)&(owner!=index)]=0
        old=clean[region]
        new=np.uint8(np.clip(np.rint(old*(1-alpha[:,:,None])+plane*alpha[:,:,None]),0,255))
        owner[(owner==0)&np.any(new!=old,axis=2)]=index
        clean[region]=new
        row['surface']='flat' if not plane.flags.writeable else 'plane'
        row['plateRGB']=list(map(int,color))
    # A colored object may enter an OCR box from outside. Only protect
    # components that cross the boundary substantially and whose visible
    # pixels mostly belong to an unmasked object, not a neighboring text row.
    for index,(m,row) in enumerate(zip(masks,rows),1):
        if 'plateRGB' not in row:
            continue
        x,y,w,h=row['box']
        left,top,right,bottom=clamp_box(row['box'],W,H,24)
        region=np.s_[top:bottom,left:right]
        original=source[region]
        diff=np.linalg.norm(original-np.array(row['plateRGB']),axis=2)
        count,label,stats,_=cv2.connectedComponentsWithStats(np.uint8(diff>55))
        hits=np.bincount(label[m[region]!=0],minlength=count)
        guard=np.zeros_like(label,'uint8')
        for k in range(1,count):
            if hits[k]<4:
                continue
            u,v,a,b,area=stats[k]
            reach=max(x-left-u,y-top-v,left+u+a-x-w,top+v+b-y-h)
            if reach<8 or area<48 or hits[k]>area*.65:
                continue
            component=label==k
            if np.count_nonzero(component&(occupied[region]>0))>area*.72:
                continue
            guard[component]=255
        if not guard.any():
            continue
        edge=cv2.dilate(guard,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))>0
        affected=edge&(owners[region]==index)
        clean[region][affected]=source[region][affected]
        owners[region][affected]=0
        row['protectedObjectPixels']=int(np.count_nonzero(affected))
    return clean,owners


def run(path,work):
    p=json.loads((work/'plan.json').read_text(encoding='utf-8'))
    src=ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    W,H=src.size
    if [W,H]!=[p['width'],p['height']]:
        raise ValueError('Plan dimensions do not match source')
    if W*H*(len(p["texts"])+len(p["photos"])+12)>220_000_000:
        raise ValueError("Too many full resolution masks for this local review mode")
    a=np.array(src)
    faces=fonts()
    ink=np.zeros((H,W),'uint8')
    data=[]
    original=[]
    masks=[]
    text_layers=[]
    for e in p['texts']:
        mask, img, left, top, obj, info=make_text(e,a,faces)
        if np.count_nonzero(mask&ink)>.3*np.count_nonzero(mask):
            raise ValueError('Overlapping text detected: '+e['text'])
        masks.append(mask)
        ink |= mask
        data.append(info)
        text_layers.append((img,left,top,'T  '+obj['text'],obj))
    clean,owners=restore_surfaces(a,masks,data)
    ink=np.uint8(owners>0)*255
    for index,obj in enumerate(data,1):
        mask=np.uint8(owners==index)*255
        x,y,w,h=cv2.boundingRect(mask)
        glyphs=src.crop((x,y,x+w,y+h)).convert('RGBA')
        glyphs.putalpha(Image.fromarray(mask[y:y+h,x:x+w]))
        original.append((glyphs,x,y,'字形  '+obj['text'],dict(type='image')))
    Image.fromarray(ink).save(work/'ink.png')
    Image.fromarray(clean).save(work/'clean.png')
    photos=p['photos']
    masks=[panel_mask(it,W,H,clean) for it in photos]
    union=np.zeros_like(ink)
    overlap=0
    layers=[]
    image=Image.fromarray(clean).convert('RGBA')
    for it,m in reversed(list(zip(photos,masks))):
        overlap+=np.count_nonzero(union&m)
        panel=clean
        if np.any(union&m):
            panel=plate_under(clean,union)
        x,y,w,h=cv2.boundingRect(m)
        sub=Image.fromarray(panel[y:y+h,x:x+w]).convert('RGBA')
        sub.putalpha(Image.fromarray(m[y:y+h,x:x+w]))
        layers.insert(0,(sub,x,y,str(it.get('name','Panel'))[:100],dict(type='image',shape=it['shape'])))
        union|=m
    base=Image.fromarray(plate_under(clean,union)).convert('RGBA')
    base.save(work/'base.png')
    layers.insert(0,(base,0,0,'底图  ·  遮挡区为估算',dict(type='background')))
    view=Image.new('RGBA',(W,H),(0,0,0,0))
    manifest=[]
    def put(item, group=None):
        im,x,y,name,element=item
        raw=work/('L%d.rgba'%len(manifest))
        raw.write_bytes(im.tobytes())
        manifest.append(dict(left=x,top=y,width=im.width,height=im.height,raw=str(raw),name=name,element=element,group=group))
        view.alpha_composite(im,(x,y))
    for layer in layers:
        put(layer)
    if not np.array_equal(np.asarray(view)[:,:,:3],clean):
        raise ValueError('Photo stack mismatch')
    sheet=Image.new('RGB',(W,H),(240,240,240))
    for i,(im,x,y,_,_) in enumerate(layers[1:]):
        sheet.paste(im,(x,y),im)
        dr=ImageDraw.Draw(sheet)
        dr.rectangle((x,y,x+im.width-1,y+im.height-1),outline='#008894',width=2)
        dr.text((x+3,y+3),str(i+1),fill='#008894',stroke_width=2,stroke_fill='white',font_size=22)
    sheet.save(work/'panels.png')
    unlettered=view.copy()
    for layer in original:
        put(layer,'original')
    if not np.array_equal(np.asarray(view)[:,:,:3],a):
        raise ValueError('Source glyph recovery mismatch')
    view=unlettered
    for layer in text_layers:
        put(layer,'native')
    view.save(work/'composite.png')
    comp=work/'composite.rgba'
    comp.write_bytes(view.tobytes())
    dif=np.abs(np.asarray(view)[:,:,:3].astype('int16')-a)
    qa=dict(nonInkChanges=int(np.count_nonzero(np.any(clean!=a,axis=2)&(ink==0))),photoRebuildExact=True,originalGlyphsExact=True,
            avgError=round(float(dif.mean()),4),overlapPixels=overlap,weakFits=[i+1 for i,t in enumerate(data) if t['fit']<.52],
            changesOver32Pct=round(float(np.mean(dif.max(axis=2)>32))*100,3))
    report=dict(texts=data,qa=qa,photos=photos,width=W,height=H)
    (work/'layers.json').write_text(json.dumps(dict(width=W,height=H,layers=manifest,composite=str(comp),report=report),
                                              ensure_ascii=False,default=lambda obj: obj.item()),encoding='utf-8')


if __name__=='__main__':
    run(sys.argv[1],Path(sys.argv[2]))
