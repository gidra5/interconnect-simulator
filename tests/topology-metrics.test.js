'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../src/engine');

test('lecture cube, square with diagonal and disconnected cases',()=>{
  const cube=Array.from({length:8},(_,v)=>[1,2,4].map(bit=>v^bit));
  assert.deepEqual(L.lecture(cube),{N:8,R:12,S:3,D:3,Ds:12/7,T:8/7,Q:8/7,C:24,CD:72,SD:9});
  const square=L.lecture([[1,3],[0,2,3],[1,3],[0,1,2]]);
  assert.equal(square.S,3);assert.equal(square.Ds,7/6);assert.equal(square.CD,24);
  assert.equal(L.lecture([[1],[0],[3],[2]]).D,null);
  assert.equal(L.lecture([[]]).Ds,null);
  assert.equal(L.lecture([]).T,null);
});

test('failure leaves a graph path through a dual host but no forwarding path',()=>{
  const g=L.build({...L.presets.J.protected,groups:1,leaves:3,spines:1,width:1,hosts:1});
  const m=L.metrics(g,L.state(g,{['v'+g.groups[0].spines[0]]:1}));
  assert.deepEqual(m.lecture,{N:6,R:6,S:2,D:3,Ds:1.8,T:1.8,Q:1.8,C:12,CD:36,SD:6});
  assert.ok(m.all.pairs<15);
});

for(const type of ['J','M']){
  test(type+' reference and disconnected edge',()=>{
    const g=L.build(L.presets[type].reference);
    const a=L.metrics(g,L.state(g)).lecture;
    assert.deepEqual([a.N,a.R,a.S,a.D,a.Ds,a.C,a.CD,a.SD],type==='J'?
      [6721,17980,41,5,103577343/22582560,275561,1377805,205]:
      [1291,2800,30,6,4353918/832695,38730,232380,180]);
    const key='e'+g.adj[g.hosts[0]][0];
    const broken=L.metrics(g,L.state(g,{[key]:1})).lecture;
    assert.equal(broken.R,a.R-1);assert.equal(broken.C,a.C);
    for(const k of ['D','Ds','T','Q','CD','SD'])assert.equal(broken[k],null);
    assert.deepEqual(L.metrics(g,L.state(g,{[key]:.5})).lecture,a);
  });
  test(type+' study and structure agree on healthy designs',()=>{
    const rows=L.compare(L.presets[type].demo,{mode:'mixed',p:.05,trials:2,seed:1,root:1,target:2,economy:true});
    for(const row of rows){
      const g=L.build(row.config);
      assert.deepEqual(row.lecture,L.metrics(g,L.state(g)).lecture);
    }
  });
}

test('lecture order applies constraints before SD, proximity to one and CU',()=>{
  const inventory=L.inventory(L.build(L.presets.J.demo));
  const row={inventory,rate:400,latency:1,pair:.99,capacity:100};
  const rows=[[9,.5],[9,1.1],[10,1],[null,null],[8,1]].map(([SD,T])=>({...row,lecture:{SD,T}}));
  rows[4].pair=.6;
  assert.equal(L.rank(rows,L.prices,{objective:'lecture'}).winner.index,1);
  assert.equal(L.rank(rows,L.prices,{objective:'lecture',availability:50}).winner.index,4);
});
