'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../src/engine');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' != '+b);
const opts=g=>({root:g.hosts[0],target:g.hosts.at(-1),safe:true,mode:'unicast'});
const run=(g,f={},o={})=>L.route(g,L.state(g,f),{...opts(g),...o});
for(const type of ['J','M']){
  const J=type==='J',g=L.build(L.presets[type].demo),o=opts(g);
  test(type+' reference scale and physical tiers',()=>{
    const large=L.build(L.presets[type].reference), m=L.metrics(large,L.state(large));
    assert.equal(large.hosts.length,J?5884:1120);
    assert.equal(large.groups.length,J?27:7);
    assert.equal(m.active,J?6721:1291);
    assert.equal(m.links,J?17980:2800);
    assert.equal(m.hosts.diameter,J?5:6);assert.equal(m.pairAvailability,1);
    assert.equal(m.full.bridges.length,large.hosts.length);
    assert.equal(m.fabric.bridges.length,0);
    assert.equal(m.full.cut.length,J?375:70);
    const unique=new Set(large.edges.map(e=>[e.a,e.b].sort().join('-')));
    assert.equal(unique.size,large.edges.length);
    for(const group of large.groups){
      const ids=group.spines.flatMap(v=>large.adj[v]).map(i=>large.edges[i]);
      if(J)assert.equal(ids.filter(e=>e.kind==='global').length,26*16);
      else close(ids.filter(e=>e.kind==='uplink').reduce((a,e)=>a+e.gbps,0),160*800/2);
      for(const v of group.leaves)assert.equal(large.adj[v].filter(i=>large.edges[i].kind==='local').length,group.spines.length);
    }
  });
  test(type+' shortest hop classes',()=>{
    for(const safe of [true,false]){
      assert.equal(run(g,{},{safe,target:g.hosts[1]}).max,2);
      assert.equal(run(g,{},{safe,target:g.hosts[4]}).max,4);
      assert.equal(run(g,{},{safe}).max,J?5:6);
    }
  });
  test(type+' hard and intermittent outages',()=>{
    const path=run(g),edge=path.paths[2].e, leaf=path.steps[1];
    const detour=run(g,{['e'+edge]:1});
    assert.equal(detour.reached,1);assert.ok(!detour.paths.some(t=>t.e===edge));
    assert.equal(run(g,{['v'+leaf]:1}).reached,0);
    assert.equal(run(g,{['v'+o.root]:1}).reason,'Root is offline');
    assert.equal(run(g,{['v'+o.target]:1}).reason,'Destination is offline');
    assert.equal(run(g,{g0:1}).reached,0);
    assert.equal(run(g,{['e'+edge]:.6}).success,1);
    assert.equal(run(g,{['v'+path.steps[2]]:.95}).success,1);
    close(run(g,{['v'+leaf]:.2,['e'+path.paths[0].e]:.5,['v'+o.root]:.1}).success,.36);
  });
  test(type+' gather is reversed broadcast, including partial failures',()=>{
    for(const f of [{},{['v'+o.target]:1},{g2:1},{['v'+o.root]:1}]){
      const b=run(g,f,{mode:'broadcast'}),a=run(g,f,{mode:'gather'});
      assert.deepEqual(b.missing,a.missing);
      const reverse=new Set(a.paths.map(t=>[t.to,t.from,a.max-t.step+1].join()));
      const seen=new Set([o.root]);
      for(const t of b.paths){
        assert.ok(reverse.has([t.from,t.to,t.step].join()));
        assert.ok(seen.has(t.from)&&!seen.has(t.to));seen.add(t.to);
      }
      assert.equal(b.reached+1+b.missing.length,g.hosts.length);
      assert.equal(b.reached,f.g2?59:f['v'+o.target]?70:f['v'+o.root]?0:71);
    }
    close(run(g,{['v'+o.root]:.2},{mode:'broadcast'}).success,.8);
  });
  test(type+' metrics agree with direct BFS under random failures',()=>{
    const rand=L.rng(12345);
    for(let i=0;i<30;i++){
      const st=L.snapshot(g,{},'mixed',rand(),rand),m=L.metrics(g,st);
      const sample=L.observe(g,st,o.root,o.target);
      assert.equal(m.largest,sample.largest);assert.equal(m.pairAvailability,sample.pair);
      for(const hosts of [false,true]){
        const ids=hosts?g.hosts:g.nodes.map((_,i)=>i),s=hosts?m.hosts:m.all;
        let sum=0,pairs=0,max=null;
        for(const v of ids){
          const {hops}=L.search(g,st,v);
          for(const w of ids)if(w>v&&hops[w]>=0){sum+=hops[w];pairs++;max=Math.max(max,hops[w]);}
        }
        assert.deepEqual([sum,pairs,max],[s.sum,s.pairs,s.diameter]);
      }
    }
  });
  test(type+' probabilities, fixed endpoints and seeded sampling',()=>{
    const options={...o,p:.2,modes:L.scenarios,trials:80,seed:864};
    const a=L.experiment(g,{},options),b=L.experiment(g,{},options);
    assert.deepEqual(a,b);
    assert.deepEqual(a[2],L.experiment(g,{},{...options,modes:['switch']})[0]);
    for(const x of L.experiment(g,{},{...options,p:0}))assert.equal(x.mean.complete,1);
    for(const x of L.experiment(g,{},{...options,p:1}).slice(1))assert.equal(x.mean.probe,0);
    const loss=L.experiment(g,{['v'+o.root]:.35},{...options,modes:['baseline'],trials:5000})[0];
    assert.ok(Math.abs(loss.mean.probe-.65)<.03);
    const exact=L.experiment(g,{},{...options,modes:['compute'],trials:3000})[0];
    assert.ok(Math.abs(exact.mean.pair-.64)<.01);
  });
  test(type+' 20000-node scaling and full gather',()=>{
    const net=L.build({...g.c,groups:40,leaves:20,spines:4,hosts:25});
    const r=run(net,{},{mode:'gather'});
    assert.equal(r.reached,19999);assert.equal(L.metrics(net,L.state(net)).pairAvailability,1);
  });
}
test('most reliable can prefer a longer path and reroute after hard failure',()=>{
  const g=L.build({...L.presets.J.demo,width:1});
  const edge=run(g).paths[2].e, faults={['e'+edge]:.5};
  const fast=run(g,faults,{safe:false}),safe=run(g,faults);
  assert.equal(fast.success,.5);assert.equal(fast.max,5);
  assert.equal(safe.success,1);assert.ok(safe.max>5);
  assert.equal(run(g,{['e'+edge]:1}).max,safe.max);
});
test('two nodes and complete outage have well-defined statistics',()=>{
  const g=L.build({...L.presets.J.demo,groups:1,leaves:1,spines:1,width:1,hosts:2});
  assert.equal(run(g).max,2);
  const m=L.metrics(g,L.state(g,{g0:1}));
  assert.equal(m.active,0);assert.equal(m.all.diameter,null);assert.equal(m.avgDegree,null);
  assert.equal(m.pairAvailability,0);
});
test('invalid parameters and IDs do not silently alter a model',()=>{
  for(const change of [{spines:0},{groups:-1},{width:99},{spare:71},{hosts:3.1},{type:'X'}])
    assert.throws(()=>L.build({...L.presets.J.demo,...change}));
  const g=L.build(L.presets.J.demo);
  for(const f of [{v123456:1},{g0:.2},{e0:-1},{x0:1}])assert.throws(()=>L.state(g,f));
  assert.throws(()=>run(g,{},{target:g.hosts[0]}));
});
test('any recorded trial can be replayed without resampling the earlier trials',()=>{
  const g=L.build(L.presets.M.demo),o=opts(g),manual={v1:.12,g1:1,e2:.32};
  const data=L.experiment(g,manual,{...o,p:.03,modes:L.scenarios,trials:50,seed:42});
  for(const row of data){
    for(const i of [0,3,41,49]){
      const st=L.snapshot(g,manual,row.mode,.03,L.rng(row.cursors[i]));
      assert.deepEqual(L.observe(g,st,o.root,o.target),row.raw[i]);
    }
  }
});
