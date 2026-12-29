// Only recover fragments when both their geometry and a full local OCR line
// corroborate the result. Do not merge repeated labels in adjacent panels.
const compact = s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'')
export function recoverTileRows(blocks,ocr) {
  const rows=[...blocks].sort((a,b)=>a.x-b.x)
  const joined=[]
  for (const a of rows) {
    const prev=joined.find(b=>{
      if(a.rotation||b.rotation||a.x<=b.x||a.x+a.width<=b.x+b.width||
        Math.abs(a.y+a.height/2-b.y-b.height/2)>.28*Math.min(a.height,b.height)||
        Math.min(a.height,b.height)<.7*Math.max(a.height,b.height)||
        b.x+b.width-a.x<.12*Math.min(a.width,b.width)) return false
      return true
    })
    if(!prev){joined.push({...a});continue}
    const left=prev.text.trim(),right=a.text.trim()
    let match=''
    for(let n=Math.min(left.length,right.length)-1;n>=3;n--){
      if(left.slice(-n)===right.slice(0,n)&&compact(right.slice(0,n)).length>=3){match=left+right.slice(n);break}
    }
    const w=a.x+a.width-prev.x
    if(!match || !ocr.some(o=>o.confidence>=85&&compact(o.text)===compact(match)&&
      Math.abs(o.x-prev.x)<.18*w&&Math.abs(o.width-w)<.2*w&&Math.abs(o.y-prev.y)<prev.height*.6)){
      joined.push({...a});continue
    }
    const y=Math.min(a.y,prev.y)
    Object.assign(prev,{text:match,width:w,height:Math.max(prev.y+prev.height,a.y+a.height)-y,y})
  }
  return joined
}

// Log only classified causes. Remote messages can contain signed URLs or keys.
export function analysisFailure(finish) {
  const f=finish?.failure||{}
  const raw=[f.code,f.status,f.message,typeof f==='string'?f:''].join(' ')
  for(const [re,kind] of [
    [/\b(?:401|403)\b|unauthori[sz]ed|invalid.api.key/i,'authorization'],
    [/\b429\b|rate.limit|quota/i,'rate-limit'],
    [/\b413\b|too.large|payload.size/i,'payload-size'],
    [/timeout|timed.out|ETIMEDOUT|\b(?:408|504)\b/i,'timeout'],
    [/fetch failed|ECONN|connection|socket|network|\b(?:500|502|503)\b/i,'transport'],
    [/unsupported|invalid.parameter|\b(?:400|422)\b/i,'unsupported-request']
  ]) if(re.test(raw))return kind
  return 'unspecified'
}
