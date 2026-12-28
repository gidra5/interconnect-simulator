const {test}=require('node:test'),assert=require('node:assert/strict'),L=require('../src/engine');
for(const type of ['J','M']){
 test(type+' market estimate reconciles hardware, fibre and transceiver quantities',()=>{
  const J=type==='J',g=L.build(L.presets[type].reference),stock=L.inventory(g),p=L.market(type);
  const b=L.bill(stock,p);
  const cable=J?[11768,12960,5616]:[2240,2240,1120],twins=J?24460:4490;
  assert.equal(b.cableMetres,cable[0]*3+cable[1]*10+cable[2]*30);
  assert.equal(stock.twinOptics,twins);
  const fibre=cable[0]*70+cable[1]*83+cable[2]*116;
  assert.equal(b.network,fibre+g.fabric.length*34555+twins*2125+cable[0]*1535);
  assert.equal(p.compute,149425);
  assert.equal(b.total,b.network+(J?5884:1120)*149425);
  assert.equal((b.network/p.compute).toFixed(2),J?'679.37':'129.57');
  const altered=structuredClone(p);
  altered.lengths.global=50;altered.global=L.fibre[50];
  const changed=L.bill(stock,altered);
  assert.equal(changed.cableMetres-b.cableMetres,20*cable[2]);
  assert.equal(changed.total-b.total,40*cable[2]);
  altered.lengths.global=0;assert.throws(()=>L.bill(stock,altered),/length/);
 });
 test(type+' market pricing reaches rankings and recovery',()=>{
   const c=L.presets[type].demo,rows=L.compare(c,{mode:'baseline',root:1,target:2,trials:1,p:0,seed:1,withCosts:true});
   const a=L.rank(rows,L.market(type),{capacity:0,availability:0});
   const b=L.bill(L.inventory(L.build(c)),L.market(type));
   assert.equal(a.results[0].cost,b.network);
   assert.equal(L.recovery.provision(L.recovery.parts(b),{rule:'active',scope:'both'}).total,b.total*2);
 });
}
