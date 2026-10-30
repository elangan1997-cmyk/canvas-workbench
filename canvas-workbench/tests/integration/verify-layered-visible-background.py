import sys,tempfile
from pathlib import Path
from PIL import Image,ImageChops
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from layered_image import background_plate
with tempfile.TemporaryDirectory() as d:
 p=Path(d);src=Image.new('RGBA',(80,100),(220,240,250,255));gen=Image.new('RGBA',src.size,(0,80,160,255));src.save(p/'source.png');gen.save(p/'model.png')
 r=background_plate({'source':str(p/'source.png'),'input':str(p/'model.png'),'output':str(p/'out.png'),'preserveVisible':True,'elements':[{'id':'photo','type':'image','x':20,'y':30,'width':40,'height':50}]})
 out=Image.open(p/'out.png');assert out.getpixel((0,0))==src.getpixel((0,0));assert out.getpixel((40,50))==gen.getpixel((40,50));assert r['sourceBackgroundPixels']==6000
 print('visible background retained, hidden region uses model: PASS')
