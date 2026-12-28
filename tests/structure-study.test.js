'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/engine'),create=require('../src/structure-study'),{probabilitySweep,sweepCsv}=require('../src/sweep');
for(const type of ['J','M'])for(const dual of [false,true]){
  test(type+' topology sweep matches independent component and route checks, dual='+dual,()=>{
    const g=L.build({...L.presets[type].demo,dual}),study=create(L,g),rand=L.rng(77);
    const healthy=g.hosts.map(v=>L.search(g,L.state(g),v).hops);
    for(const mode of ['mixed','switch','compute','domain','global','link'])for(const p of [0,.12,.33,.58,.89,1]){
      const st=L.snapshot(g,{},mode,p,rand),a=study.measure(st),m=L.metrics(g,st);
      for(const [key,value] of Object.entries({N:m.active,R:m.links,S:m.lecture.S,C:m.lecture.C,cycles:m.cycles,isolated:m.isolated,
        components:m.full.components,bridges:m.full.bridges.length,critical:m.full.cut.length,fabricCritical:m.fabric.cut.length,
        fabricBridges:m.fabric.bridges.length,avgDegree:m.avgDegree,hostMean:m.hosts.mean,hostD:m.hosts.diameter}))
        assert.equal(a[key],value,mode+' '+p+' '+key);
      const adj=g.nodes.map(()=>[]),seen=new Set();
      for(const [e,{a:u,b:v}] of g.edges.entries())if(st.nv[u]===0&&st.nv[v]===0&&st.ne[e]===0){
        adj[u].push(v);adj[v].push(u);
      }
      let biggest=[];
      for(let v=0;v<adj.length;v++)if(!seen.has(v)&&st.nv[v]===0){
        const list=[v];seen.add(v);
        for(const u of list)for(const w of adj[u])if(!seen.has(w)){seen.add(w);list.push(w);}
        if(list.length>biggest.length)biggest=list;
      }
      assert.equal(biggest.length,a.largest);
      const mask=new Uint8Array(adj.length);for(const v of biggest)mask[v]=1;
      const b=L.lecture(adj,mask);
      assert.equal(a.mainR,b.R);assert.equal(a.mainS,b.S);
      assert.equal(a.D,b.N>1?b.D:null);assert.equal(a.mean,b.Ds);assert.equal(a.Q,b.Q);
      assert.equal(a.load,L.edgeLoad(b));assert.equal(a.CD,b.N>1?b.CD:null);assert.equal(a.SD,b.N>1?b.SD:null);
      let count=0,add=0;
      for(const [i,u] of g.hosts.entries()){
        const d=L.search(g,st,u).hops;
        for(const v of g.hosts)if(d[v]>0){count++;add+=d[v]-healthy[i][v];}
      }
      assert.equal(a.detour,count?add/count:null);
    }
  });
}
test('topology sampling supports custom runs and missing distances',()=>{
  const c=L.presets.J.demo,options={trials:4,seed:42,structureTrials:3,step:50};
  const s=probabilitySweep(L,c,options),mixed=s.rows.find(r=>r.mode==='mixed').points;
  assert.equal(mixed[0].D,5);assert.equal(mixed[2].N,0);assert.equal(mixed[2].D,null);
  assert.equal(mixed[2].hostTrials,0);assert.equal(mixed[2].mainTrials,0);
  assert.ok(sweepCsv([s]).includes('largest_component_Q'));
});
