// Hardware estimates for the two reference systems and candidate networks.
const L=require('../src/engine'),fs=require('node:fs'),path=require('node:path');
const rows=[];
for(const system of ['J','M']){
  const prices=L.market(system);
  for(const {label,config} of L.designs(L.presets[system].reference,true)){
    const net=L.build(config),inv=L.inventory(net),b=L.bill(inv,prices);
    const q=b.quantities;
    rows.push({system,design:label,hosts:q.compute,hostUSD:prices.compute,hostsUSD:b.items.compute,
      switches:net.fabric.length,switchesUSD:b.switches,peakPorts:inv.maxPorts,
      hostOptics:q.hostOptic,twinOptics:q.twinOptic,opticsUSD:b.items.hostOptic+b.items.twinOptic,
      accessRuns:q.access,localRuns:q.local,globalRuns:q.global,accessM:b.metres.access,
      localM:b.metres.local,globalM:b.metres.global,fibreM:b.cableMetres,
      fibreUSD:b.items.access+b.items.local+b.items.global,networkUSD:b.network,clusterUSD:b.total,
      networkUnits:b.network/prices.compute,totalUnits:b.total/prices.compute,
      originalHostUSD:L.nodeEstimates[system],originalClusterUSD:b.network+q.compute*L.nodeEstimates[system]});
  }
}
const keys=Object.keys(rows[0]);
fs.writeFileSync(path.join(__dirname,'hardware.csv'),[keys,...rows.map(row=>keys.map(k=>row[k]))].map(row=>row.join(',')).join('\r\n')+'\r\n');
