"""Removing a photo must expose a complete card, not a second photo."""
import sys,tempfile
from pathlib import Path
from PIL import Image,ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from layered_image import run
with tempfile.TemporaryDirectory() as d:
 p=Path(d);im=Image.new('RGBA',(200,250),'#E0F0FF');ImageDraw.Draw(im).rectangle((10,60,189,239),fill='#E00000');im.save(p/'source.png')
 card={'id':'card','type':'shape','x':0,'y':0,'width':200,'height':250,'radius':8,'z':1}
 photo={'id':'photo','type':'image','extractionMode':'photo','x':10,'y':60,'width':180,'height':180,'z':2}
 run({'operation':'source-surface','input':str(p/'source.png'),'output':str(p/'card.png'),'element':card,'elements':[card,photo]})
 out=Image.open(p/'card.png');assert all(abs(a-b)<=1 for a,b in zip(out.getpixel((100,150))[:3],(224,240,255)))
 assert out.getpixel((100,30))[:3]==im.getpixel((100,30))[:3]
 photo['z']=0
 run({'operation':'source-surface','input':str(p/'source.png'),'output':str(p/'behind.png'),'element':card,'elements':[card,photo]})
 assert Image.open(p/'behind.png').getpixel((100,150))[:3]==(224,0,0)
 # Nonuniform visible gradients must survive hidden-photo reconstruction.
 gradient=Image.new('RGBA',(200,250),'#E0F0FF')
 for yy in range(60):
  for xx in range(200):gradient.putpixel((xx,yy),(220+round(30*(xx/199)**2),235+round(15*yy/59),255,255))
 ImageDraw.Draw(gradient).rectangle((10,60,189,239),fill='#E00000');gradient.save(p/'gradient.png');photo['z']=2
 run({'operation':'source-surface','input':str(p/'gradient.png'),'output':str(p/'gradient-card.png'),'element':card,'elements':[card,photo]})
 restored=Image.open(p/'gradient-card.png');assert restored.getpixel((100,30))[:3]==gradient.getpixel((100,30))[:3]
 circle=Image.new('RGBA',(75,75),'#0077CC');ImageDraw.Draw(circle).rectangle((20,25,50,50),fill='white');circle.save(p/'circle.png')
 e={'id':'circle','type':'shape','x':0,'y':0,'width':75,'height':75,'radius':37.5,'z':1}
 text={'id':'text','type':'text','x':20,'y':25,'width':31,'height':26,'z':2,'color':'#FFFFFF'}
 run({'operation':'source-surface','input':str(p/'circle.png'),'output':str(p/'clean-circle.png'),'element':e,'elements':[e,text]})
 assert Image.open(p/'clean-circle.png').getpixel((37,37))[2]>150
 print('independent card, circle sampling, hidden surface reconstruction, visible pixels and z-order: PASS')
