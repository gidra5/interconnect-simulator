'use strict';
// Extend the saved connectivity sweep with exact graph statistics per snapshot.
// Run after examples/sweep.js. The browser uses the same calculation in one worker.
const fs=require('node:fs'),path=require('node:path');
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const L=require('../src/engine'),study=require('../src/structure-study');
if(isMainThread){
  const studies=require('./sweep.json'),jobs=[];
  for(const [system,s] of studies.entries()){
    s.structureTrials=Math.min(s.trials,128);
    for(const [row,r] of s.rows.entries())for(const [i,p] of s.levels.entries()){
      if(!r.fixed||i===0)jobs.push({system,row,mode:r.mode,i,p:p/100});
    }
  }
  const configs=studies.map(({config,seed,manual,rates,recovery,structureTrials})=>({config,seed,manual,rates,recovery,structureTrials}));
  let remaining=jobs.length;
  for(let k=0;k<6;k++){
    const w=new Worker(__filename,{workerData:configs});
    w.on('message',({job,point})=>{
      const row=studies[job.system].rows[job.row];
      if(row.fixed)for(const x of row.points)Object.assign(x,point);
      else Object.assign(row.points[job.i],point);
      if(jobs.length)w.postMessage(jobs.shift());else w.terminate();
      if(--remaining%100===0)console.log(remaining,'points left');
      if(!remaining){
        fs.writeFileSync(path.join(__dirname,'sweep.json'),JSON.stringify(studies));
        fs.writeFileSync(path.join(__dirname,'sweep.csv'),require('../src/sweep').sweepCsv(studies));
      }
    });
    if(jobs.length)w.postMessage(jobs.shift());else w.terminate();
  }
}else{
  const labs=workerData.map(s=>study(L,L.build(s.config)));
  parentPort.on('message',job=>parentPort.postMessage({job,point:labs[job.system].point(job.mode,job.p,workerData[job.system])}));
}
