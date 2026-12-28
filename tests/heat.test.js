const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/engine'),traffic=require('../src/heat');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),a+' vs '+b);
const sum=a=>a.reduce((s,x)=>s+x,0);
for(const type of ['J','M'])test(type+' shortest-path load conserves traffic, including failed and dual attachments',()=>{
  for(const dual of [false,true]){
    const g=L.build({...L.presets[type].demo,dual});
    const lost=g.adj[g.hosts[1]][0];
    for(const f of [{},{['v'+g.hosts[0]]:1,['e'+lost]:1},{g1:1}]){
      const st=L.state(g,f),m=L.metrics(g,st),t=traffic(g,st);
      assert.equal(t.pairs,m.hosts.pairs*2);
      close(sum(t.edges),m.hosts.sum*2);
      close(sum(t.nodes),sum(t.edges)+t.pairs);
      if(f['e'+lost]){assert.equal(t.edges[lost],0);assert.equal(t.nodes[g.hosts[0]],0);}
    }
  }
});
test('traffic splits evenly across equivalent shortest routes',()=>{
  const g=L.build({...L.presets.J.small,groups:1,hosts:1,spines:2,leaves:2,width:1});
  const t=traffic(g,L.state(g));
  for(const i of g.groups[0].spines)close(t.nodes[i],1);
  for(const v of g.hosts)assert.equal(t.nodes[v],2);
  assert.equal(t.pairs,2);
});
test('no routable pairs produces finite zero loads',()=>{
  const g=L.build(L.presets.M.demo);
  const t=traffic(g,L.state(g,Object.fromEntries(g.hosts.map(v=>['v'+v,1]))));
  assert.equal(t.pairs+sum(t.nodes)+sum(t.edges),0);
});
