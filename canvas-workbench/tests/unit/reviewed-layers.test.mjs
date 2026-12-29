import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validatePlan} from '../../scripts/reviewed-layers.mjs'
const good={width:80,height:120,texts:[{text:'Test',rotation:-90,box:[3,2,11,30]}],photos:[{name:'A',shape:'ellipse',box:[0,4,40,40]}]}
test('reviewed plans support independent vertical text and ellipses',()=>assert.equal(validatePlan(good),good))
test('reviewed plans reject invalid geometry, unbounded data and empty text',()=>{
  for(const change of [{width:30000},{photos:[{shape:'polygon',box:[0,0,2,2],points:[]}]},{texts:[]},{texts:[{text:'t',box:[300,20,1,1]}]},{texts:[{text:'t',rotation:50,box:[1,1,10,10]}]}])
    assert.throws(()=>validatePlan({...good,...change}))
})
