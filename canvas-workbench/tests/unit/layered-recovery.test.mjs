import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recoverTileRows,analysisFailure} from '../../src/host/services/layered-recovery.js'
const a={x:9,y:4,width:105,height:22,text:'30 in / 76'},b={x:67,y:5,width:86,height:20,text:'/ 76 cm'}
const o={x:9,y:6,width:144,height:22,text:'30in/76cm',confidence:90}
test('merge crossing tile fragments only on one verified line',()=>{
  assert.deepEqual(recoverTileRows([b,a],[o]),[{...a,width:144,text:'30 in / 76 cm'}])
  for (const other of [{...b,y:32},{...b,x:224},{...b,text:'/ 60 cm'},{...b,rotation:90}])
    assert.equal(recoverTileRows([a,other],[o]).length,2)
  assert.equal(recoverTileRows([a,b],[]).length,2)
  assert.equal(recoverTileRows([a,b],[{...o,confidence:40}]).length,2)
})
test('provider failures are classified, never persisted verbatim',()=>{
  assert.equal(analysisFailure({failure:{message:'401 Bearer SECRET'}}),'authorization')
  assert.equal(analysisFailure({failure:{code:'ETIMEDOUT'}}),'timeout')
  assert.equal(analysisFailure({failure:{message:'sensitive-url'}}),'unspecified')
})
