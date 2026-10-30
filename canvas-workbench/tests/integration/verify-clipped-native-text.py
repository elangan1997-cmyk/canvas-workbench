import sys,tempfile
from pathlib import Path
from PIL import Image,ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from layered_image import strict_font
from refine_layered_text import refine
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/'source.png';im=Image.new('RGB',(400,100),'#0066BB');font=strict_font('Inter-Bold',80,'HELLO');ImageDraw.Draw(im).text((25,32),'HELLO',font=font,fill='white',anchor='ls');im.save(p)
 b=font.getbbox('HELLO',anchor='ls');e={'id':'clipped','type':'text','text':'HELLO','x':25+b[0],'y':0,'width':b[2]-b[0],'height':32+b[3],'enabled':True,'color':'#FFFFFF'}
 r=refine({'input':str(p),'elements':[e],'complete':True})['elements'][0]
 assert r['fontSize']>60,r
 f=strict_font(r['fontPostScript'],r['fontSize'],'HELLO');bb=f.getbbox('HELLO',anchor='ls');assert bb[1]+r['textFit']['baselineOffset']<0,r
 print('cropped title retains editable full-size glyphs above canvas: PASS')
