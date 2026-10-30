"""A tight text box must not replace a matched Bold face with Regular."""
import sys,tempfile
from pathlib import Path
from PIL import Image,ImageDraw
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'scripts'))
from layered_image import strict_font
from refine_layered_text import refine,match_token
assert match_token({'text':'02','x':53,'y':1214,'width':49,'height':35},[{'text':'02','x':88,'y':1238,'width':21,'height':16}]) is None
with tempfile.TemporaryDirectory() as d:
 p=Path(d)/'text.png';im=Image.new('RGB',(400,160),'white');font=strict_font('Inter-Bold',80,'01');ImageDraw.Draw(im).text((30,100),'01',font=font,fill='#003366',anchor='ls');im.save(p)
 box=font.getbbox('01',anchor='ls');e={'id':'n','type':'text','text':'01','x':30+box[0],'y':100+box[1],'width':box[2]-box[0]-2,'height':box[3]-box[1]-2,'enabled':True,'sourceTextColor':'#003366'}
 result=refine({'input':str(p),'elements':[e],'complete':True})['elements'][0]
 assert result['fontAvailable'] and result['textFit']
 assert 'Bold' in result['fontPostScript'],result
 print('native font weight and badge geometry: PASS')
