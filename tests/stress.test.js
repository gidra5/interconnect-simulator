'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const L=require('../src/engine'),{stressSweep,stressCsv,stressNames}=require('../src/stress'),plot=require('../src/sweep-plot');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const settings={levels:[0,10,50,100],trials:6,seed:42,retained:20};
for(const type of ['J','M'])test(type+' targeted connectivity matches stress trials, rank order and playback',()=>{
  const c=L.presets[type].demo,g=L.build(c),root=g.hosts[0],target=g.hosts.at(-1);
  const modes=[...L.pairedScenarios,'internal'];
  const opts={...settings,modes,root,target,p:.5,routeScope:'all',sources:16};
  for(const manual of [{},{['v'+root]:.3,['e'+g.adj[target][0]]:1}]){
    const sweep=stressSweep(L,c,{...settings,modes,manual});
    const rows=L.experiment(g,manual,opts);
    const traffic=require('../src/heat')(g,L.state(g),Infinity);
    rows.forEach((row,j)=>{
      near(row.mean.pair,sweep.rows[j].points[2].pair);
      for(const [i,cursor] of row.cursors.entries()){
        const st=L.snapshot(g,manual,row.mode,.5,L.rng(cursor));
        near(L.observe(g,st,root,target).pair,row.raw[i].pair);
        if(!row.mode.startsWith('busy')||Object.keys(manual).length)continue;
        const control=rows[j-1],base=L.snapshot(g,{},control.mode,.5,L.rng(control.cursors[i]));
        const sw=row.mode==='busySwitch',field=sw?'nv':'ne',values=sw?traffic.nodes:traffic.edges;
        const units=sw?g.fabric:L.fabricModel(g).links;
        const failed=units.filter(u=>st[field][u]===Infinity);
        assert.equal(failed.length,units.filter(u=>base[field][u]===Infinity).length);
        const healthy=units.filter(u=>st[field][u]===0);
        assert.ok(Math.min(...failed.map(u=>values[u]))+1e-6>=Math.max(...healthy.map(u=>values[u])));
        for(const u of g.hosts)assert.equal(st.nv[u],0);
        g.edges.forEach((edge,k)=>{if(edge.kind==='access')assert.equal(st.ne[k],0);});
      }
    });
  }
});
for(const type of ['J','M'])for(const dual of [false,true]){
  test(type+' stress test limits, paired draws, components and demand, dual='+dual,()=>{
    const c={...L.presets[type].demo,dual},g=L.build(c);
    const s=stressSweep(L,c,settings);
    assert.deepEqual(s,stressSweep(L,c,settings));
    const r=Object.fromEntries(s.rows.map(row=>[row.mode,row.points]));
    assert.equal(s.rows.length,8);
    assert.equal(new Set(s.transfers.flat()).size,2*s.flows);
    for(const m of ['internal','randomSwitch','busySwitch']){
      const a=r[m].at(-1);
      assert.equal(a.components,g.hosts.length);
      assert.equal(a.isolated,g.hosts.length);
      assert.equal(a.N,g.hosts.length);
      assert.equal(a.capacity,0);
      assert.equal(a.service,0);
      assert.equal(a.hostTrials,0);
      assert.equal(a.inflation,null);
    }
    for(const m of ['rack','region']){
      assert.equal(r[m].at(-1).pair,0);
      const domains=L.outageDomains(g)[m];
      const root=g.hosts[0],target=g.hosts.at(-1);
      const opts={root,target,modes:[m],seed:settings.seed,trials:settings.trials};
      for(const [j,level] of settings.levels.entries()){
        const [row]=L.experiment(g,{}, {...opts,p:level/100});
        near(row.mean.pair,r[m][j].pair);
        for(const [i,cursor] of row.cursors.entries()){
          const st=L.snapshot(g,{},m,level/100,L.rng(cursor));
          for(const members of domains)assert.ok(members.every(v=>st.nv[v]===st.nv[members[0]]));
          near(L.observe(g,st,root,target).pair,row.raw[i].pair);
        }
      }
      const manual={['v'+root]:.5,['v'+target]:1};
      const [combined]=L.experiment(g,manual,{...opts,p:.2});
      for(const [i,cursor] of combined.cursors.entries()){
        const st=L.snapshot(g,manual,m,.2,L.rng(cursor));
        assert.equal(st.nv[target],Infinity);
        near(L.observe(g,st,root,target).pair,combined.raw[i].pair);
      }
    }
    assert.equal(r.slow.at(-1).pair,1);
    near(r.slow.at(-1).capacity,.2);
    assert.equal(r.slow.at(-1).inflation,0);
    for(const label of ['Switch','Link'])assert.deepEqual(r['busy'+label].map(a=>a.affected),r['random'+label].map(a=>a.affected));
    for(const row of s.rows)for(const [i,a] of row.points.entries()){
      near(a.multi+a.singletons,a.components);
      near(a.gbps,s.flows*s.demand*a.service);
      assert.ok(a.service>=0&&a.service<=1);
      if(i===0){assert.equal(a.pair,1);assert.equal(a.components,1);assert.equal(a.outside,0);}
      if(i)assert.ok(a.pair<=row.points[i-1].pair+1e-10);
    }
  });
}
test('an exact split and an isolated node are reported separately',()=>{
  const g=L.build(L.presets.J.demo),st=L.state(g,{});
  for(const i of g.external)st.ne[i]=Infinity;
  st.ne[g.adj[g.hosts[0]][0]]=Infinity;
  const graph=L.metrics(g,st),stats=require('../src/structure-study')(L,g).measure(st);
  for(const k of ['components','multi','singletons','outside'])assert.equal(graph.full[k],stats[k]);
  assert.equal(stats.components,7);assert.equal(stats.multi,6);assert.equal(stats.singletons,1);assert.equal(stats.outside,6);
});
test('reference stress data and exports stay in sync',()=>{
  const s=require('../examples/stress.json');
  assert.equal(stressCsv(s),fs.readFileSync(require.resolve('../examples/stress.csv'),'utf8'));
  for(const a of s){
    assert.equal(a.trials,64);assert.equal(a.levels.length,33);
    assert.deepEqual(a.rows.map(x=>x.mode),Object.keys(stressNames));
    for(const row of a.rows)for(const point of row.points){
      near(point.multi+point.singletons,point.components);
      assert.ok(point.inflation===null||point.inflation>=0);
    }
  }
  for(const key of ['overview-internal','components','multi','inflation','capacity','service','overview-busySwitch','overview-region'])
    assert.doesNotMatch(plot.chart(s,key),/NaN|undefined|Infinity/);
});
test('invalid probability levels, rates and seeds are rejected',()=>{
  for(const bad of [{retained:0},{retained:101},{seed:-1},{trials:0},{step:0},{levels:[90,10]}])
    assert.throws(()=>stressSweep(L,L.presets.J.demo,{...settings,...bad}));
});
