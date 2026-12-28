'use strict';
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const L=require('../src/engine'),{stressSweep,stressNames,stressCsv}=require('../src/stress');
const settings={seed:42,trials:64,retained:10,levels:[0,.1,.25,.5,1,2,3,4,5,6,8,10,12,15,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95,98,99,100]};
if(isMainThread){
  const fs=require('node:fs'),path=require('node:path'),jobs=[],parts={J:{},M:{}};
  for(const type of ['J','M'])for(const mode of Object.keys(stressNames))jobs.push({type,mode});
  let left=jobs.length;
  for(let i=0;i<6;i++){
    const worker=new Worker(__filename);
    worker.on('message',({type,mode,result})=>{
      parts[type][mode]=result;
      console.log(type,mode,'complete');
      if(jobs.length)worker.postMessage(jobs.shift());else worker.terminate();
      if(!--left){
        const studies=Object.values(parts).map(byMode=>({...byMode.internal,rows:Object.keys(stressNames).map(k=>byMode[k].rows[0])}));
        fs.writeFileSync(path.join(__dirname,'stress.json'),JSON.stringify(studies));
        fs.writeFileSync(path.join(__dirname,'stress.csv'),stressCsv(studies));
      }
    });
    worker.postMessage(jobs.shift());
  }
}else parentPort.on('message',({type,mode})=>{
  const result=stressSweep(L,L.presets[type].reference,{...settings,modes:[mode]});
  parentPort.postMessage({type,mode,result});
});
