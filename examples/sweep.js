'use strict';
const L=require('../src/engine'),{probabilitySweep,sweepCsv}=require('../src/sweep');
const fs=require('node:fs'),path=require('node:path');
const settings={trials:1000,seed:42,start:0,end:100,step:2,extra:[.001,.005,.01,.025,.05,.1,.25,.5,1,5,91,93,95,97,98.5,99,99.25,99.5,99.75,99.9],rates:{compute:.1},recovery:{rule:'fine',scope:'both',hit:1}};
const studies=['J','M'].map(type=>{
  console.time(type);
  const s=probabilitySweep(L,L.presets[type].reference,settings);
  console.timeEnd(type);
  return s;
});
fs.writeFileSync(path.join(__dirname,'sweep.json'),JSON.stringify(studies));
fs.writeFileSync(path.join(__dirname,'sweep.csv'),sweepCsv(studies));
