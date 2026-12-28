'use strict';
const fs=require('node:fs'),path=require('node:path');
const L=require('../src/engine'),O=require('../src/outages');
const settings={seed:42,trials:128,start:0,end:100,step:5,extra:[.001,.005,.01,.025,.05,.1,.25,.5,1,2,3,4,7.5,97,99,99.9]};
const studies=['J','M'].flatMap(type=>{
  console.time(type);
  const s=O.series(L,L.presets[type].reference,settings);
  console.timeEnd(type);
  return s;
});
fs.writeFileSync(path.join(__dirname,'recovery-sweep.json'),JSON.stringify(studies));
fs.writeFileSync(path.join(__dirname,'recovery-sweep.csv'),O.csv(studies));

const plot=require('../src/sweep-plot');
for(const type of ['J','M'])fs.writeFileSync(path.join(__dirname,'recovery-'+type+'.svg'),plot.chart(studies.filter(s=>s.config.type===type)));
