// Reproduce the reference studies from the offline graph engine.
const fs=require('node:fs'),path=require('node:path');
const L=require('../src/engine'),R=L.recovery,data=[];
for(const type of ['J','M']){
  const g=L.build(L.presets[type].reference),root=g.hosts[0],target=g.groups[Math.floor(g.c.groups/2)].hosts[0];
  const costs=R.parts(L.bill(L.inventory(g)));
  for(const kind of Object.keys(R.kinds)){
    const input={root,target,kind,mode:['drop','partition'].includes(kind)?'links':'mixed',seed:42,trials:300,p:.02,scope:'both',activation:.2,delay:50,deadline:20};
    for(const row of R.study(g,{},input)){
      const cost=R.provision(costs,{rule:row.rule});
      data.push({type,scale:'reference',...input,root:g.nodes[root].id,target:g.nodes[target].id,...row,totalUSD:cost.total});
    }
  }
}
const keys=Object.keys(data[0]);
fs.writeFileSync(path.join(__dirname,'recovery.csv'),[keys,...data.map(r=>keys.map(k=>r[k]??''))].map(a=>a.join(',')).join('\r\n')+'\r\n');
console.log('Wrote',data.length,'policy comparisons');
