'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),L=require('../src/engine');
const opts=(g,extra={})=>({seed:318,trials:1,mode:'manual',modes:['baseline'],p:0,root:g.hosts[0],target:g.hosts.at(-1),routeScope:'all',sources:16,...extra});
const close=(a,b,eps=1e-10)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
for(const t of ['J','M']){
  test(t+' exact route distances and per-source pair counts match independent shortest paths',()=>{
    for(const scale of ['demo','protected']){
      const g=L.build(L.presets[t][scale]),w=L.routeWork(g),rand=L.rng(33);
      for(const p of [0,.04,.25,.5,1]){
        const st=L.snapshot(g,{},'mixed',p,rand),a=L.observe(g,st,g.hosts[0],g.hosts[1],w);
        const avg=L.routeAverage(g,st,w,rand);
        let count=0,sum=0;
        for(const root of g.hosts){
          const {hops}=L.search(g,st,root);
          const others=g.hosts.filter(v=>hops[v]>0);
          assert.equal(w.peers[root],others.length);
          count+=others.length;
          for(const v of others)sum+=hops[v];
        }
        close(a.pair,count/(g.hosts.length*(g.hosts.length-1)));
        if(count)close(avg.hops,sum/count);else assert.equal(avg.hops,null);
      }
    }
  });
  test(t+' every delivery outcome agrees with exhaustive one-route recovery studies',()=>{
    const g=L.build(L.presets[t].small),faults={['v'+g.groups[0].leaves[0]]:1,['e'+g.adj[g.hosts[3]][0]]:1};
    for(const kind of ['delay','drop','outage','wrong']){
      const o=opts(g,{kind,delay:17,deadline:18}),avg=L.recovery.study(g,faults,o);
      const keys=['wrong','dropped','late','blocked','correct'];
      const sums=avg.map(()=>Object.fromEntries([...keys,'delayUs'].map(k=>[k,0])));
      for(const root of g.hosts)for(const target of g.hosts)if(root!==target){
        const one=L.recovery.study(g,faults,{...o,routeScope:'single',root,target});
        one.forEach((r,i)=>{for(const k in sums[i])sums[i][k]+=r[k]??0;});
      }
      avg.forEach((r,i)=>{
        const n=g.hosts.length*(g.hosts.length-1);
        for(const k of keys)close(r[k],sums[i][k]/n);
        if(kind==='delay')close(r.delayUs,sums[i].delayUs/(n-sums[i].blocked));
      });
    }
  });
}
test('weighted sampling near a local fault recovers the exhaustive network share',()=>{
  const g=L.build({...L.presets.J.demo,hosts:8}),faults={['v'+g.groups[0].leaves[0]]:1};
  const input=opts(g,{kind:'wrong',sources:8,trials:500});
  const approx=L.recovery.study(g,faults,input)[1];
  const exact=L.recovery.study(g,faults,{...input,sources:256,trials:1})[1];
  assert.equal(g.hosts.length,144);
  assert.equal(exact.sampledSources,144);
  assert.equal(approx.sampledSources,8);
  assert.equal(approx.pair,1);
  close(approx.wrong,exact.wrong,.001);
  close(approx.wrong+approx.correct,1);
});
test('changing sampling leaves the sequence of outages and exact pairs unchanged',()=>{
  const g=L.build(L.presets.M.campus);
  const run=(sources,routeScope)=>L.experiment(g,{},opts(g,{modes:['mixed'],trials:25,p:.04,sources,routeScope}))[0];
  const a=run(8,'all'),b=run(32,'all'),single=run(8,'single');
  assert.deepEqual(a,run(8,'all'));
  for(const row of [b,single]){
    assert.deepEqual(row.cursors,a.cursors);
    assert.deepEqual(row.raw.map(x=>x.pair),a.raw.map(x=>x.pair));
  }
  assert.equal(a.mean.sampledSources,8);
  assert.equal(b.mean.sampledSources,32);
});
test('partition, profile and all kinds preserve probability mass with weighted sampling',()=>{
  const g=L.build({...L.presets.M.demo,hosts:8,dual:true});
  for(const kind in L.recovery.kinds){
    const o=opts(g,{kind,mode:kind==='partition'?'links':'profile',p:1,trials:15,rates:{switch:.05,global:.08,domain:.1}});
    const rows=L.recovery.study(g,{},o);
    assert.deepEqual(rows,L.recovery.study(g,{},o));
    for(const r of rows){
      close(r.correct+r.wrong+r.dropped+r.late+r.blocked,1);
      close(r.pair+r.blocked,1);
      if(kind==='partition')assert.ok(r.blocked>0&&r.blocked<1);
    }
  }
});
