// Reproduce the bundled experiments with "node examples/study.js".
const fs = require('node:fs');
const path = require('node:path');
const Lab = require('../src/engine');
const rows=[['topology','scale','hosts','switches','logical_links','diameter','avg_hops','root','target','mode',
  'p','seed','trials','mean_pair_fraction','pair_SE','probe_success','probe_CI_low','probe_CI_high',
  'mean_root_reach','all_reached','survivors_connected','mean_largest_host_set','mean_probe_hops']];
for(const type of ['J','M']){
  for(const scale of ['demo','reference']){
    const c=Lab.presets[type][scale],g=Lab.build(c);
    const root=g.hosts[0],target=g.groups[Math.floor(c.groups/2)].hosts[0];
    const m=Lab.metrics(g,Lab.state(g));
    const prefix=[type==='J'?'JUPITER Booster':'MareNostrum 5 ACC',scale,g.hosts.length,
      g.nodes.length-g.hosts.length,g.edges.length,m.hosts.diameter,m.hosts.mean,g.nodes[root].id,g.nodes[target].id];
    for(const p of [.02,.5,.9,.99]){
      const opts={root,target,trials:1000,seed:42,p,modes:p===.02?Lab.scenarios:['global']};
      for(const {mode,mean,se,ci} of Lab.experiment(g,{},opts)){
        rows.push([...prefix,mode,mode==='baseline'?0:p,opts.seed,opts.trials,mean.pair,se,mean.probe,
          ...ci,mean.reach,mean.complete,mean.survivors,mean.largest,mean.probeHops]);
      }
    }
    console.log(type,scale,'done');
  }
}
fs.writeFileSync(path.join(__dirname,'study.csv'),rows.map(row=>row.join(',')).join('\r\n')+'\r\n');
