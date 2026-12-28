// Single-threaded throughput. Optional argument is the old engine.js for comparison.
const path=require('node:path'),assert=require('node:assert/strict');
const current=require('../src/engine');
const engines=[['current',current]];
if(process.argv[2])engines.unshift(['previous',require(path.resolve(process.argv[2]))]);
const median=xs=>xs.toSorted((a,b)=>a-b)[Math.floor(xs.length/2)];
const report=[];
for(const type of ['J','M']){
  let reference;
  for(const [version,L] of engines){
    const g=L.build(L.presets[type].reference);
    const opts={root:g.hosts[0],target:g.hosts.at(-1),modes:L.scenarios,trials:100,p:.02,seed:42};
    const run=()=>L.experiment(g,{},opts);
    const warm=run().map(row=>row.raw);
    if(reference)assert.deepEqual(warm,reference);
    reference=warm;
    const durations=[];
    for(let k=0;k<7;k++){
      const begin=performance.now();run();durations.push(performance.now()-begin);
    }
    const ms=median(durations);
    report.push({version,type,hosts:g.hosts.length,trials:700,medianMs:ms.toFixed(1),trialsPerSecond:Math.round(700000/ms)});
  }
}
console.log(process.version,require('node:os').cpus()[0].model);
console.table(report);

