// Cost study with joint draws, identical host counts and explicit service floors.
const fs=require('node:fs'),path=require('node:path'),L=require('../src/engine');
const data=[];
for(const type of ['J','M']){
  const c=L.presets[type].reference,g=L.build(c);
  const opts={root:1,target:1+g.hosts.indexOf(g.groups[Math.floor(c.groups/2)].hosts[0]),
    economy:true,policy:'safe',seed:42,mode:'mixed',p:.02,trials:1000};
  const rows=L.compare(c,opts);
  for(const [caseName,limits] of Object.entries({
    defaults:{},balanced:{rate:400,delay:10},full:{rate:400,delay:10,capacity:100},
    efficiency:{objective:'value',rate:400,delay:10},cluster:{scope:'total',rate:400,delay:10}
  })){
    const t=L.criteria(limits);
    const {results,winner}=L.rank(rows,L.prices,t);
    if(!winner)throw Error('No feasible design for '+type+' '+caseName);
    console.log(type,caseName,results[0].pair,results[0].cost,winner.label,winner.pair,winner.cost,winner.rate,winner.latency,winner.capacity/rows[0].capacity);
    for(const a of results){
      data.push({type,caseName,...opts,...t,design:a.label,selected:a===winner,failedLimits:a.fail.join(' / '),
        networkUSD:a.costs.network,totalUSD:a.costs.total,comparisonUSD:a.cost,
        pairsPer1000USD:a.value,meanPair:a.pair,pairedDelta:a.delta,deltaSE:a.deltaSE,
        hosts:a.inventory.quantities.compute,links:a.links,switches:a.switches,portEnds:a.inventory.quantities.port,
        peakPorts:a.inventory.maxPorts,probeGbps:a.rate,probeMicroseconds:a.latency,globalTbps:a.capacity/1000,
        accessCount:a.config.dual?2:1,spines:a.config.spines,width:a.config.width,
        coresPerGroup:type==='M'?a.config.perCore:'',ratio:type==='M'?a.config.ratio??2:'',globalLinkGbps:type==='J'?(a.config.trunk??1)*400:''});
    }
  }
}
const keys=Object.keys(data[0]);
fs.writeFileSync(path.join(__dirname,'cost-study.csv'),[keys,...data.map(r=>keys.map(k=>r[k]))].map(r=>r.join(',')).join('\r\n')+'\r\n');
