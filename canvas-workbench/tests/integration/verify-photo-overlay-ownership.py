import sys,tempfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageChops
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from layered_image import run
with tempfile.TemporaryDirectory() as d:
 p=Path(d);source=Image.new('RGBA',(100,100),'#123456');ImageDraw.Draw(source).rectangle((25,25,60,60),fill='#DDDDDD');source.save(p/'source.png')
 overlay=Image.new('RGBA',source.size);ImageDraw.Draw(overlay).polygon([(30,30),(55,45),(30,60)],fill='#FF0000');overlay.save(p/'overlay.png')
 e={'id':'photo','type':'image','extractionMode':'photo','x':0,'y':0,'width':100,'height':100,'enabled':True}
 n={'id':'arrow','type':'image','graphicKind':'flat','x':25,'y':25,'width':40,'height':40,'enabled':True,'file':str(p/'overlay.png')}
 r=run({'operation':'photo-owned-overlays','input':str(p/'source.png'),'output':str(p/'photo.png'),'element':e,'elements':[e,n]})
 assert r['owned']==['arrow'];out=Image.open(p/'photo.png').convert('RGBA');out.alpha_composite(Image.open(p/'overlay.png').convert('RGBA'));assert ImageChops.difference(out.convert('RGB'),source.convert('RGB')).getbbox() is None
 # A lower-z object is not a photo overlay, even if its box is contained.
 n['z']=-1
 r=run({'operation':'photo-owned-overlays','input':str(p/'source.png'),'output':str(p/'behind.png'),'element':e,'elements':[e,n]})
 assert r['owned']==[]
 assert ImageChops.difference(Image.open(p/'behind.png').convert('RGB'),source.convert('RGB')).getbbox() is None
 print('photo overlay ownership, exact composite and lower-z exclusion: PASS')
