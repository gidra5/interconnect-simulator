const test=require('node:test'),assert=require('node:assert/strict'),L=require('../src/engine'),R=L.recovery;
for(const t of ['J','M']){
 const g=L.build(L.presets[t].demo);
 test(t+' profile eligibility and shared group failure',()=>{
   for(const type of ['compute','switch','domain','local','global']){
     const s=R.sample(g,{},{rates:{[type]:1},recovery:{rule:type==='domain'?'hybrid':'fine'}},L.rng(11));
     g.nodes.forEach((v,i)=>assert.equal(s.nv[i]===Infinity,type==='domain'||type===(g.host[i]?'compute':'switch')));
     g.edges.forEach((e,i)=>assert.equal(s.ne[i]===Infinity,type===(g.external.includes(i)?'global':'local')));
   }
   assert.throws(()=>R.profile({compute:1.1}));
 });
 test(t+' identical trials for map, profile experiment and recovery comparison',()=>{
   const rates={compute:.1,switch:.02,local:.01,global:.05,domain:.01};
   const f={v1:.2,e1:.5},o={rates,mode:'profile',modes:['profile'],p:0,kind:'outage',scope:'both',seed:42,trials:50,root:g.hosts[0],target:g.hosts[36]};
   for(const row of R.study(g,f,o)){
     const input={...o,recovery:{rule:row.rule}},[a]=L.experiment(g,f,input);
     for(const key of ['alive','pair','probe','complete','reach'])assert.equal(a.mean[key],row[key]);
     const r=R.sample(g,f,input,L.rng(a.cursors[6]));
     assert.equal(r.next,a.cursors[7]);assert.deepEqual(L.observe(g,r,o.root,o.target),a.raw[6]);
   }
 });
}
