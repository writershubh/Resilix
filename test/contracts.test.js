const {test}=require('node:test');
const assert=require('node:assert/strict');
const {inspect,faults,mutate}=require('../src/contracts');
const {products}=require('../src/server');
test('fixture satisfies schema',()=>assert.equal(inspect(products).valid,true));
for(const f of faults.filter(f=>['null','omit','type'].includes(f.kind))){
 test(f.id+' violates the contract',()=>assert.equal(inspect(mutate(products,f)).valid,false));
}
test('empty images are valid without a minItems constraint',()=>assert.equal(inspect(mutate(products,faults.find(f=>f.id==='images-empty'))).valid,true));
test('mutation does not change fixture',()=>{mutate(products,faults[0]);assert.equal(inspect(products).valid,true)});
