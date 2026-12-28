'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../src/engine');
const options={mode:'mixed',p:.02,trials:60,seed:42,root:1,target:37,economy:true,policy:'safe'};
test('hand calculation includes both port ends, the full bundle and one installation',()=>{
  const g=L.build({...L.presets.J.demo,groups:1,leaves:1,hosts:2,spines:1,width:1});
  const inv=L.inventory(g);
  // Two 800 Gb/s access links and one 1600 Gb/s local link.
  assert.deepEqual(inv.quantities,{compute:2,leaf:1,spine:1,core:0,port:16,run:3,access:4,local:4,global:0});
  assert.deepEqual(inv.peak,{leaf:8,spine:4,core:0});
  const a=L.bill(inv);
  assert.equal(a.total,200+18+24+16*.5+3*.25+4*.25+4*.5);
  assert.equal(a.network,53.75);
  assert.equal(L.bill(inv,{compute:12.34}).total,78.43);
  assert.equal(L.bill(inv,{port:0}).total,a.total-8);
  const st=L.state(g,{g0:1});
  assert.equal(L.metrics(g,st).active,0);assert.deepEqual(L.bill(L.inventory(g)),a);
});
test('round up per adjacency including sub-400 and fractional multiples',()=>{
  const g=L.build(L.presets.M.demo);
  assert.equal(L.inventory(g).quantities.global,108);
  assert.equal(L.inventory(g).quantities.local,54*3);
  assert.equal(L.inventory(g).quantities.port,2*(108+162+144));
});
for(const type of ['J','M']){
  test(type+' independently count reference resources and both optimized presets',()=>{
    const J=type==='J',p=L.presets[type],g=L.build(p.reference),inv=L.inventory(g);
    assert.equal(inv.maxPorts,64);
    assert.deepEqual(inv.quantities,J?
      {compute:5884,leaf:27*15,spine:27*16,core:0,port:60688,run:17980,access:5884*2,local:27*15*16*2,global:27*26/2*16}:
      {compute:1120,leaf:70,spine:56,core:45,port:11200,run:2800,access:2240,local:7*10*8*4,global:7*8*5*4});
    assert.equal(L.bill(inv).network,J?73151:14444);assert.equal(L.bill(inv).total,J?661551:126444);
    const global=net=>net.external.reduce((s,i)=>s+net.edges[i].gbps,0);
    for(const k of ['efficient','fullDual']){
      const model=L.build(p[k]),bill=L.bill(L.inventory(model));
      assert.equal(model.hosts.length,g.hosts.length);
      assert.equal(global(model),global(g)*(k==='efficient'?.5:1));
      assert.equal(bill.network,k==='efficient'?(J?65496:12912):(J?73569:13824));
      assert.ok(L.inventory(model).maxPorts<=64);
    }
  });
  test(type+' constrained optimization tests every candidate and rejects too-small budgets',()=>{
    const c=L.presets[type].reference,rows=L.compare(c,options);
    assert.ok(rows.length>=13);
    assert.equal(rows.length,L.designs(c,true).length);
    for(const capacity of [50,100]){
      const {winner,results}=L.rank(rows,L.prices,{capacity,rate:400,delay:10});
      const qualified=results.filter(a=>a.pair>=.95&&a.latency<=10&&a.rate>=400&&a.inventory.maxPorts<=64&&
        a.capacity>=rows[0].capacity*capacity/100-1e-7);
      assert.ok(winner);
      assert.equal(winner.cost,Math.min(...qualified.map(a=>a.costs.network)));
      assert.equal(L.rank(rows,L.prices,{budget:winner.cost-.01,capacity,rate:400,delay:10}).eligible,0);
      assert.equal(L.rank(rows,L.prices,{budget:winner.cost,capacity,rate:400,delay:10}).winner.cost,winner.cost);
      const value=L.rank(rows,L.prices,{objective:'value',capacity,rate:400,delay:10});
      assert.equal(value.winner.value,Math.max(...qualified.map(r=>r.value)));
    }
    assert.equal(L.rank(rows,L.prices,{rate:99999}).winner,null);
    assert.equal(L.rank(rows,L.prices,{ports:1}).winner,null);
    assert.equal(L.rank(rows,L.prices,{delay:.01}).winner,null);
  });
}
test('cost objective and whole-cluster scope can change the selection',()=>{
  const g=L.build(L.presets.J.demo),inventory=L.inventory(g);
  const row={inventory,rate:400,latency:1,pair:.80,capacity:1000};
  const more=structuredClone(row);
  more.pair=.99;more.inventory.quantities.run+=400;
  const results=[row,more];
  const unit=Object.fromEntries(Object.keys(L.prices).map(k=>[k,0]));
  unit.run=1;unit.compute=100;
  const cfg={availability:0,ports:0};
  assert.equal(L.rank(results,unit,cfg).winner.index,0);
  assert.equal(L.rank(results,unit,{...cfg,objective:'value'}).winner.index,0);
  assert.equal(L.rank(results,unit,{...cfg,objective:'value',scope:'total'}).winner.index,1);
  const free=L.rank(results,{...unit,run:0},{...cfg,objective:'value'});
  assert.equal(free.winner.index,1);assert.equal(free.winner.value,null);
  assert.equal(L.rank(results,unit,{...cfg,availability:95}).winner.index,1);
});
test('reject malformed cost entries and requirements',()=>{
  for(const x of [NaN,-1,2.001,'1',Infinity])assert.throws(()=>L.priceList({run:x}));
  for(const t of [{ports:1.5},{availability:101},{budget:-.1},{scope:'other'},{objective:'other'}])assert.throws(()=>L.criteria(t));
});
