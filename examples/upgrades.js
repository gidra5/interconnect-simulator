// Reproduce the matched outage comparisons. Run from any working directory.
const fs=require('node:fs'),path=require('node:path'),L=require('../src/engine');
const output=[];
for(const type of ['J','M'])for(const scale of ['demo','reference']){
  const c=L.presets[type][scale],g=L.build(c);
  const root=1,target=1+g.hosts.indexOf(g.groups[Math.floor(c.groups/2)].hosts[0]);
  for(const [mode,p] of [['mixed',.02],['global',.9],['global',.99],['domain',.05]]){
    const options={root,target,seed:42,mode,p,trials:1000,policy:'safe'};
    const rows=L.compare(c,options);
    for(const {config,...data} of rows){
      output.push({type,scale,...options,...data,dual:+!!config.dual,spines:config.spines,width:config.width,
        ratio:type==='M'?config.ratio||2:'',trunkGbps:type==='J'?400*(config.trunk||1):''});
    }
    console.log(type,scale,mode,p,'pairs %',rows.map(a=>(100*a.pair).toFixed(3)).join(' '));
  }
}
const keys=Object.keys(output[0]);
fs.writeFileSync(path.join(__dirname,'upgrades.csv'),[keys,...output.map(a=>keys.map(k=>a[k]))].map(row=>row.join(',')).join('\r\n')+'\r\n');

