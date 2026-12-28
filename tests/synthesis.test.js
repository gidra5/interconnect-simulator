'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/engine'),S=L.synthesis;
const demo={n:15,base:'tree',overlay:'levels'};
const o={...demo,seed:42,trials:300,nodeP:.02,linkP:.02,limit:6,budget:0,minPairs:.90,nodeCost:100,linkCost:2,goal:'lecture'};
test('exact binary tree of cubes, distances, cuts, counts and cost',()=>{
  const g=S.direct(demo),a=S.analyze(g,L.state(g));
  assert.deepEqual([g.original,g.added,a.N,a.R,a.S,a.D,a.Ds,a.C,a.CD,a.SD],[14,17,15,31,5,3,207/105,75,225,15]);
  assert.deepEqual(a.bridges,[]);assert.deepEqual(a.cut,[]);
  for(const e of g.edges){
    if(e.kind==='base')assert.equal((e.b-1)>>1,e.a);
    else{
      const l=g.nodes[e.a].level;
      assert.equal(l,g.nodes[e.b].level);
      const bit=(e.a+1-2**l)^(e.b+1-2**l);
      assert.equal(bit&(bit-1),0);
    }
  }
  const b=S.direct({...demo,overlay:'none'}),m=S.analyze(b,L.state(b));
  assert.deepEqual([m.R,m.D,m.S,m.bridges.length,m.cut.length],[14,6,3,14,7]);
  assert.equal(S.resources(15,31,100,2),1562);
});
test('union has no duplicate edges or loops even with shared and partial levels',()=>{
  for(const n of [2,3,8,15,32,65,1023])for(const base of S.bases)for(const overlay in S.names){
    const g=S.direct({n,base,overlay});
    assert.ok(g.edges.every(e=>e.a>=0&&e.a<e.b&&e.b<n));
    assert.equal(g.edges.length,new Set(g.edges.map(e=>e.id)).size);
    if(base===overlay){assert.equal(g.shared,g.original);assert.equal(g.added,0);}
  }
  for(const n of [0,1,2.5,4096])assert.throws(()=>S.direct({...demo,n}));
});
test('rerouting uses forwarding vertices and avoids unreliable components',()=>{
  const g=S.direct(demo),params={root:7,target:14,mode:'unicast',policy:'safe'};
  const r=L.route(g,L.state(g),params);
  assert.equal(r.max,3);
  for(const key of ['e'+r.paths[0].e,'v'+r.steps[1]]){
    for(const p of [.8,1]){
      const next=L.route(g,L.state(g,{[key]:p}),params);
      assert.equal(next.success,1);assert.notDeepEqual(next.steps,r.steps);
    }
  }
  for(const overlay of ['none','levels']){
    const net=S.direct({...demo,overlay}),st=L.state(net,{v0:1});
    const a=S.analyze(net,st);
    assert.equal(a.components,overlay==='none'?2:1);
    assert.equal(L.route(net,st,params).reached,overlay==='none'?0:1);
  }
  const b=L.route(g,L.state(g),{...params,mode:'broadcast'}),a=L.route(g,L.state(g),{...params,mode:'gather'});
  assert.equal(b.paths.length,14);
  for(const e of b.paths)assert.ok(a.paths.some(x=>x.from===e.to&&x.to===e.from&&x.step===b.max+1-e.step));
});
test('seeded search, degenerate outages, budget and constrained selection',()=>{
  const rows=S.compare(o);
  assert.deepEqual(rows,S.compare(o));assert.equal(rows[0].overlay,'levels');
  assert.equal(rows[0].pairs,30501/31500);
  for(const r of S.compare({...o,nodeP:0,linkP:0})){assert.equal(r.complete,1);assert.equal(r.pairs,1);}
  for(const z of [{nodeP:1},{linkP:1}])for(const r of S.compare({...o,...z}))assert.equal(r.pairs,0);
  assert.ok(S.compare({...o,budget:1500}).every(r=>r.fail.includes('budget')));
  assert.equal(S.compare({...o,minPairs:0,goal:'cost'})[0].overlay,'none');
});
for(const type of ['J','M'])test(type+' synthesis adds global capacity and installed resources, with distinct adjacencies',()=>{
  const c=L.presets[type].reference,g=L.build(c);
  const h=L.build({...c,synthesis:{base:'tree',overlay:'levels'}});
  const extra=S.pattern({...demo,n:c.groups}).edges.length;
  assert.equal(h.edges.length,g.edges.length+extra);
  assert.equal(h.external.length,g.external.length+extra);
  assert.equal(new Set(h.edges.map(e=>[Math.min(e.a,e.b),Math.max(e.a,e.b)].join('/'))).size,h.edges.length);
  assert.equal(L.inventory(h).quantities.port-L.inventory(g).quantities.port,extra*2);
  assert.ok(L.bill(L.inventory(h)).total>L.bill(L.inventory(g)).total);
  const st=L.state(h);
  for(let i=g.edges.length;i<h.edges.length;i++){
    const edge=h.edges[i];
    assert.equal(edge.kind,'global');assert.equal(edge.gbps,400);
    assert.equal(L.search(h,st,edge.a).hops[edge.b],1);
  }
  const demoNet=L.build({...L.presets[type].demo,synthesis:{base:'tree',overlay:'levels'}});
  assert.equal(L.metrics(demoNet,L.state(demoNet)).pairAvailability,1);
});
