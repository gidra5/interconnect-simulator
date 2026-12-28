// Fixed endpoints, pricing and random streams for the Lab 3 depth comparison.
const fs=require('node:fs'),path=require('node:path'),L=require('../src/engine');
const rows=[],sensitivity=[];
for(const system of ['J','M']){
 const c=L.depthExample(system);
 for(const seed of [42,314159]){
  const options={radix:40,bank:4,both:true,availability:95,delay:18,minLocal:25.6,p:.02,seed,trials:1000,mode:'mixed'};
  const r=L.depthStudy(c,options);
  r.rows.forEach((a,i)=>rows.push({system,hosts:r.hosts,...options,depth:a.config.depth,dual:a.config.dual,
   peakPorts:a.peakPorts,localTbps:a.localGbps/1000,switches:a.switches,links:a.links,hops:a.hops,
   latency:a.latency,pair:a.pair,pairSE:a.se,networkUSD:a.network,totalUSD:a.total,failed:a.fail.join(' | '),winner:i===r.winner}));
  for(const radix of [32,36,40,48,64]){
   const [best]=r.rows.filter(a=>a.fail.every(x=>x==='ports')&&a.peakPorts<=radix).sort((a,b)=>a.network-b.network);
   sensitivity.push({system,seed,radix,depth:best?.config.depth,networkUSD:best?.network,latency:best?.latency,pair:best?.pair});
  }
 }
}
for(const [name,data] of Object.entries({depth:rows,radix:sensitivity})){
 const keys=Object.keys(data[0]);
 fs.writeFileSync(path.join(__dirname,name+'.csv'),[keys,...data.map(r=>keys.map(k=>r[k]))].map(r=>r.join(',')).join('\r\n')+'\r\n');
}
