const contains=(a,b)=>b.x>=a.x-2&&b.y>=a.y-2&&b.x+b.width<=a.x+a.width+2&&b.y+b.height<=a.y+a.height+2;

// A diagonal/gradient cannot be represented by the current solid rectangle
// primitive. Preserve that original artwork group, rather than draw a knowingly
// wrong rectangle or duplicate native type over the original printed lettering.
export function denseSourceStructure(elements){
  const result=elements.map(e=>({...e})),warnings=[];
  for(const e of result){
    const background=result.find(item=>item.type==='background');
    const largeBand=background&&e.width*e.height>background.width*background.height*.04;
    if(e.type!=='shape'||e.modeLocked||e.geometryLocked||(!largeBand&&!/渐变|斜切|斜线|不规则|近似|gradient|diagonal/i.test(e.description||'')))continue;
    const children=result.filter(c=>c.type==='image'&&c.enabled!==false&&contains(e,c));
    e.type='image';e.sourceRegion=true;e.visualKind='graphic';e.extractionMode='photo';e.modeLocked=true;e.enabled=true;
    e.classificationReason='复杂或大面积底纹区域按原图完整保留，避免纯色近似覆盖原始纹理';e.name=e.name.replace(/与原图内容$/,'')+'与原图内容';
    e.mergedIds=[...new Set([...(e.mergedIds||[]),...children.map(c=>c.id)])];
    for(const c of children){c.enabled=false;c.sourceParentId=e.id;}
    warnings.push('“'+e.name+'”作为原图组合图层保留，未把斜边或渐变近似成矩形；组合内部的文字和图像不重复输出');
  }
  const images=result.filter(e=>e.type==='image'&&e.enabled!==false);
  for(const e of result){
    if(e.type==='image'&&!e.modeLocked)e.sourceRegion=true;
    if(e.type==='text'){const parent=images.find(image=>contains(image,e));if(parent){e.enabled=false;e.sourceParentId=parent.id;}}
  }
  return{elements:result,warnings};
}


// A preserve-mode poster can keep an isolated photograph as an opaque source
// rectangle. Never reinterpret an explicit cutout, a painting, or overlapping art.
export function localPhotoPlan(task) {
  if (!task.localOnly || !task.editableText || task.reconstruction !== 'preserve' ||
      !['', 'preserve'].includes(task.splitMode || '') || task.analysisStrategy === 'dense') return null;
  const enabled = task.elements.filter(e => e.enabled);
  const photos = enabled.filter(e => e.type === 'image');
  if (!photos.length || !enabled.some(e => e.type === 'text' && e.nativeText) ||
      enabled.some(e => !['image','background','text'].includes(e.type))) return null;
  for (const photo of photos) {
    if (photo.visualKind !== 'product' && photo.extractionMode !== 'photo' ||
        photo.modeLocked && photo.extractionMode !== 'photo' || photo.forceModelCutout ||
        !(photo.width > 0 && photo.height > 0 && photo.x >= 0 && photo.y >= 0 &&
          photo.x + photo.width <= task.width && photo.y + photo.height <= task.height)) return null;
    if (enabled.some(other => other !== photo && other.type !== 'background' &&
        other.x < photo.x + photo.width && other.x + other.width > photo.x &&
        other.y < photo.y + photo.height && other.y + other.height > photo.y)) return null;
  }
  return photos;
}

// Restore a single title line only when the two same-style spans match exactly
// two high-confidence OCR words, and one is too narrow for its inferred font.
// OCR supplies geometry, never replacement copy.
export function posterTitleCandidate(elements, blocks) {
  const spans = elements.filter(e => e.enabled && e.type === 'text').sort((a,b) => a.x-b.x);
  if (spans.length !== 2 || !spans.some(e => e.sourceTextFallback) ||
      spans.some(e => !e.text || /\s/.test(e.text) || e.textMode === 'image' || e.rotation)) return null;
  const [a,b] = spans;
  if (a.color !== b.color || a.z !== b.z || Math.abs(a.y-b.y) > a.height*.12 ||
      Math.abs(a.height-b.height) > a.height*.12 || Math.abs(a.fontSize-b.fontSize) > a.fontSize*.2 ||
      b.x < a.x+a.width || b.x-a.x-a.width > a.height) return null;
  const token = s => s.toLowerCase().replace(/0/g,'o');
  const line = blocks.find(row => {
    const words = String(row.text || '').trim().split(/\s+/);
    return row.confidence >= 90 && words.length === 2 && token(words[0]) === token(a.text) &&
      token(words[1]) === token(b.text) && Math.abs(row.y-a.y) <= a.height*.2 &&
      Math.abs(row.height-a.height) < a.height*.25 && Math.abs(row.x-a.x) < a.height*.25 &&
      Math.abs(row.x+row.width-b.x-b.width) < a.height*.25;
  });
  if (!line) return null;
  const text = a.text + ' ' + b.text;
  const title = { ...a, text, name:text, x:line.x, y:line.y, width:line.width, height:line.height };
  for (const k of ['sourceTextFallback','textFit','tracking','nativePreviewSignature','fontAccepted']) delete title[k];
  return elements.filter(e => e !== b).map(e => e === a ? title : e);
}
