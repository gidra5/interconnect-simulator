'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../src/engine');
const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,JSON.stringify({a,b}));
const options=g=>({root:g.hosts[0],target:g.hosts.at(-1),mode:'unicast',policy:'short'});
const run=(g,o={},st=L.state(g))=>{
  const args={...options(g),...o},r=L.route(g,st,args);
  return {r,p:L.performanceModel(g,r,args)};
};
test('a 1 KiB transfer on two 800 Gb/s access links matches the analytic limit',()=>{
  const g=L.build(L.presets.J.demo),target=g.hosts[1];
  const {p}=run(g,{target,settings:{kib:1,hop:1,load:50,deadline:2,limit:400}});
  near(p.rate,400);near(p.latency,2*(1+8.192/400));near(p.goodput,8.192/p.latency);
  assert.equal(p.passes,false);
  assert.equal(run(g,{target,settings:{kib:1,hop:1,load:50,deadline:3,limit:400}}).p.passes,true);
  assert.equal(run(g,{target,settings:{load:50,limit:401}}).p.passes,false);
});
test('Amdahl serial and perfectly parallel endpoints, synchronization terms and cluster peak',()=>{
  for(const config of [L.presets.J.reference,L.presets.M.reference]){
    const g=L.build(config),peak=config.type==='J'?1626.28:313.32;
    const settings={efficiency:100,serial:0,work:3,syncs:0};
    const bulk=run(g,{settings,mode:'broadcast'}).p;
    near(bulk.clusterPeak,peak);near(bulk.effective,peak);
    near(bulk.seconds,3/peak);
    const serial=run(g,{settings:{...settings,serial:100,syncs:27}}).p;
    near(serial.computeSeconds,3*g.hosts.length/peak);
    near(serial.networkSeconds,serial.latency*27e-6);
    near(serial.effective,3/serial.seconds);
    const missing=run(g,{settings,mode:'gather'},L.state(g,{g1:1})).p;
    near(missing.clusterPeak,peak*(g.hosts.length-g.groups[1].hosts.length)/g.hosts.length);
    assert.equal(missing.passes,false);
  }
});
test('gather concatenates inputs and broadcast replicates the source payload',()=>{
  const g=L.build({...L.presets.J.demo,groups:1,leaves:1,hosts:4});
  const options={settings:{kib:100,hop:0}};
  const a=run(g,{...options,mode:'gather'}).p,b=run(g,{...options,mode:'broadcast'}).p;
  assert.deepEqual(a.schedule.map(s=>s.copies),[1,1,1,3]);
  near(a.latency,4*819.2/800);near(b.latency,2*819.2/800);
  near(a.rate,800/3);near(b.rate,800);near(a.wire,600);near(b.wire,400);
});
test('load, extra delay and message size can each change the best route',()=>{
  const g=L.build(L.presets.J.sparse);
  const first=run(g),mid=first.r.paths.find(t=>g.edges[t.e].kind==='global').e;
  const overrides={[mid]:{load:95,delay:0}};
  const fast=run(g,{settings:{overrides,kib:.01},policy:'delay'});
  const slower=run(g,{settings:{overrides,kib:1000},policy:'delay'});
  const wide=run(g,{settings:{overrides},policy:'wide'});
  assert.equal(fast.r.max,5);near(fast.p.rate,20);
  assert.ok(slower.r.max>5);near(wide.p.rate,400);assert.ok(wide.r.max>5);
  assert.ok(run(g,{policy:'delay',settings:{overrides:{[mid]:{load:0,delay:500}}}}).r.max>5);
});
test('dual-attached endpoints cannot forward across a cut',()=>{
  const g=L.build({...L.presets.J.protected,groups:1,leaves:4,hosts:1});
  const f=Object.fromEntries(g.groups[0].spines.map(v=>['v'+v,1]));
  const st=L.state(g,f),m=L.metrics(g,st),v=g.hosts;
  assert.equal(m.full.components,1);
  assert.equal(m.fabric.components,4);
  assert.equal(m.hosts.pairs,4);near(m.pairAvailability,2/3);
  const a=L.observe(g,st,v[0],v[2]);
  near(a.pair,2/3);near(a.reach,2/3);assert.equal(a.survivors,0);assert.equal(a.largest,2);
  for(const policy of L.policies){
    assert.equal(run(g,{policy,target:v[2]},st).r.reached,0);
    assert.equal(run(g,{policy,target:v[1]},st).r.max,2);
  }
});
for(const type of ['J','M']){
  test(type+' presets, port rates and recovery via a second leaf',()=>{
    for(const c of Object.values(L.presets[type])){
      const g=L.build(c),r=run(g,{mode:'broadcast'}).r;
      assert.equal(r.reached,g.hosts.length-1);
      for(const v of g.hosts)near(g.adj[v].reduce((a,e)=>a+g.edges[e].gbps,0),800);
    }
    const g=L.build(L.presets[type].protected);
    assert.equal(run(g,{},L.state(g,{['v'+g.groups[0].leaves[0]]:1})).r.reached,1);
    assert.equal(run(g,{},L.state(g,Object.fromEntries(g.groups[0].leaves.map(i=>['v'+i,1])))).r.reached,0);
  });
  test(type+' independent distance, root, pair and reliability checks on random dual networks',()=>{
    const g=L.build(L.presets[type].protected), rand=L.rng(7700);
    for(let t=0;t<24;t++){
      const st=L.snapshot(g,{},'mixed',rand(),rand),m=L.metrics(g,st);
      const {root,target}=options(g);
      const a=L.observe(g,st,root,target),b=run(g,{mode:'broadcast'},st).r;
      near(a.reach,b.reached/b.goal);near(a.pair,m.pairAvailability);
      assert.equal(a.complete,+(b.reached===b.goal));assert.equal(a.mean,b.mean);
      const counts={all:[0,0,null],hosts:[0,0,null]};
      for(let i=0;i<g.nodes.length;i++){
        const dist=L.search(g,st,i).hops;
        for(let j=i+1;j<dist.length;j++)if(dist[j]>=0){
          for(const label of g.host[i]&&g.host[j]?['all','hosts']:['all']){
            const c=counts[label];c[0]++;c[1]+=dist[j];c[2]=Math.max(c[2],dist[j]);
          }
        }
      }
      for(const k in counts)assert.deepEqual(counts[k],[m[k].pairs,m[k].sum,m[k].diameter]);
    }
  });
  test(type+' matched outage study compares the same events and reports paired errors',()=>{
    const c=L.presets[type].demo,o={trials:250,p:.1,seed:4,root:1,target:37,mode:'compute'};
    for(const mode of ['compute','mixed','domain']){
      const a=L.compare(c,{...o,mode}),b=L.compare(c,{...o,mode});
      assert.deepEqual(a,b);
      if(mode==='compute')for(const row of a){near(row.delta,0);near(row.deltaSE,0);}
      near(a[2].delta,0);near(a[2].deltaSE,0);
      if(mode==='mixed'){assert.ok(a[1].delta>0);assert.ok(a[1].deltaSE>0);}
    }
    const a=L.compare(c,{...o,mode:'mixed',p:1});
    for(const row of a)assert.equal(row.pair,0);
  });
}
test('streamed trial summaries match raw data and can be replayed at every cursor',()=>{
  const g=L.build(L.presets.J.protected),options={root:g.hosts[0],target:g.hosts[22],modes:L.scenarios,seed:40,p:.12,trials:31,every:true};
  const stream=[],f={v2:.24,g4:1,e16:.55};
  const rows=L.experiment(g,f,options,(_,item)=>stream.push(item));
  assert.equal(stream.length,217);
  for(const x of stream){
    const r=rows.find(a=>a.mode===x.mode);
    assert.deepEqual(x.trial,r.raw[x.number-1]);
    near(x.pair,r.raw.slice(0,x.number).reduce((a,b)=>a+b.pair,0)/x.number);
    const st=L.snapshot(g,f,x.mode,options.p,L.rng(x.cursor));
    assert.deepEqual(L.observe(g,st,options.root,options.target),x.trial);
  }
});
test('invalid constraints and incompatible attachments are rejected',()=>{
  assert.throws(()=>L.workload({load:100}));
  assert.throws(()=>L.workload({kib:0}));
  assert.throws(()=>L.workload({serial:-1}));
  assert.throws(()=>L.workload({overrides:{3:{load:-1,delay:0}}}));
  assert.throws(()=>L.build({...L.presets.M.demo,ratio:0}));
  assert.throws(()=>L.build({...L.presets.J.demo,dual:true,leaves:1}));
});

test('feasibility filters every hop and distinguishes a physical cut from a deadline miss',()=>{
  const g=L.build(L.presets.J.sparse),first=run(g).r;
  const mid=first.paths.find(a=>g.edges[a.e].kind==='global').e;
  const settings={overrides:{[mid]:{load:95,delay:0}},kib:.01,limit:100};
  const o={policy:'bounded',settings};
  const {r,p}=run(g,o);
  assert.ok(r.max>5);assert.ok(p.passes);
  assert.equal(run(g,{...o,settings:{...settings,deadline:.01}}).r.reason,'Limits infeasible');
  assert.equal(run(g,{...o,settings:{...settings,limit:500}}).r.reason,'Limits infeasible');
  assert.equal(run(g,o,L.state(g,{['e'+g.adj[g.hosts[0]][0]]:1})).r.reason,'No working path');
  assert.throws(()=>run(g,{...o,mode:'broadcast'}));
});
