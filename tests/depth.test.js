const L=require('../src/engine'),test=require('node:test'),assert=require('node:assert/strict');
const opts={radix:40,bank:4,both:true,availability:95,delay:18,minLocal:25.6,p:.02,seed:42,trials:1000};
for(const type of ['J','M']){
 const J=type==='J',base=J?2:3;
 test(type+' native tiers are exact and the port limit counts physical units',()=>{
   const c=L.presets[type].reference, net=L.build(c), inv=L.inventory(net);
   const imported=L.build({...c,depth:base,radix:inv.maxPorts});
   assert.deepEqual(net.edges,imported.edges);assert.deepEqual(net.nodes,imported.nodes);
   assert.equal(net.edges.length,J?17980:2800);
   assert.throws(()=>L.build({...c,depth:base,radix:inv.maxPorts-1}),/physical ports/);
   assert.throws(()=>L.build({...c,depth:base-1,radix:64}),/tiers/);
   assert.throws(()=>L.build({...c,depth:base+1}),/ports/);
 });
 test(type+' added tiers cover odd banks and participate in routing, failures and cost',()=>{
   const c={...L.presets[type].demo,depth:base+2,bank:2,radix:64};
   const net=L.build(c),grp=net.groups[0],o={mode:'unicast',root:net.hosts[0],target:net.hosts.at(-1)};
   assert.deepEqual(grp.layers.map(a=>a.length),[4,2]);
   assert.equal(new Set(net.groups.flatMap(g=>g.members).concat(net.cores.flat())).size,net.nodes.length);
   const path=L.route(net,L.state(net),o);assert.equal(path.max,J?9:10);
   assert.equal(L.route(net,L.state(net),{...o,mode:'gather'}).missing.length,0);
   assert.equal(L.route(net,L.state(net),{...o,mode:'broadcast'}).missing.length,0);
   const down=grp.layers.at(-1).map(v=>['v'+v,1]);
   assert.equal(L.route(net,L.state(net,Object.fromEntries(down)),o).reached,0);
   assert.equal(L.route(net,L.state(net,Object.fromEntries(down.slice(1))),o).reached,1);
   assert.equal(L.inventory(net).quantities.spine,9*6);
   assert.equal(L.inventory(net).quantities.port,net.edges.reduce((s,e)=>s+2*Math.ceil(e.gbps/400),0));
 });
 test(type+' depth study qualifies and rebuilds the cheapest feasible candidate',()=>{
   const c=L.depthExample(type),r=L.depthStudy(c,opts),a=r.rows[r.winner];
   assert.equal(r.hosts,1024);assert.equal(r.rows.length,10);
   assert.equal(a.config.depth,J?3:5);assert.equal(a.peakPorts,36);assert.equal(a.network,J?13020:17984);
   assert.equal(a.network,Math.min(...r.rows.filter(v=>!v.fail.length).map(v=>v.network)));
   assert.equal(a.localGbps,25600);assert.ok(a.pair>=.95);
   assert.throws(()=>L.build(r.rows[0].config),/physical ports/);
   const net=L.build(a.config);
   assert.equal(net.hosts.length,1024);
   const p={mode:'unicast',root:net.hosts[0],target:net.hosts.at(-1),policy:'short'};
   assert.equal(L.performanceModel(net,L.route(net,L.state(net),p),p).latency,a.latency);
   const impossible=L.depthStudy(c,{...opts,trials:2,radix:1});
   assert.equal(impossible.winner,-1);assert.ok(impossible.rows.every(row=>row.fail.includes('ports')));
 });
}
test('actual edge count agrees for regular graphs and differs for a star',()=>{
 const cycle=L.lecture([[1,3],[0,2],[1,3],[0,2]]),star=L.lecture([[1,2,3],[0],[0],[0]]);
 assert.equal(L.edgeLoad(cycle),cycle.T);assert.equal(L.edgeLoad(star),2);assert.equal(star.T,1);
 assert.equal(L.edgeLoad(L.lecture([[],[]])),null);
});
