'use strict';
// Rebuild the standalone offline plot from the numerical sweep output.
const fs=require('node:fs'),path=require('node:path');
const plot=require('../src/sweep-plot'),data=require('./sweep.json');
const dest=path.resolve(process.argv[2]||__dirname);
const src=f=>fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
const page='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Failure probability sweep</title><style>'+
  src('style.css')+src('sweep.css')+
  '#sweepFigures{max-width:1540px;margin:0 auto;padding:0 2vw 24px}.sweepTools{position:sticky;top:0;background:#f4f6fa;padding:12px 0;z-index:2;margin:0}.sweepTools select{font-weight:600}.sweepTools select,.sweepTools button{min-height:40px}</style>'+
  '<div id="sweepFigures"></div><script>'+src('sweep.js')+'\n'+src('stress.js')+'\n'+src('sweep-plot.js')+
  '\nfunction save(name,data,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}'+
  '\nSweepPlot.mount(document.getElementById("sweepFigures"),'+JSON.stringify(data)+',sweepCsv,save);</script></html>';
const stress=require('./stress.json');
const stressPage=page.replace('Failure probability sweep','Network stress tests').replace(JSON.stringify(data),()=>JSON.stringify(stress)).replace('sweepCsv,save);</script>',"stressCsv,save,'overview-internal');</script>");
fs.writeFileSync(path.join(dest,'Stress.html'),stressPage);
fs.writeFileSync(path.join(dest,'Stress.svg'),plot.chart(stress,'overview-internal'));
fs.copyFileSync(path.join(__dirname,'stress.csv'),path.join(dest,'Stress.csv'));
fs.writeFileSync(path.join(dest,'Sweep.html'),page);
fs.writeFileSync(path.join(dest,'Components.html'),page.replace('sweepCsv,save);</script>',"sweepCsv,save,'components');</script>"));
fs.writeFileSync(path.join(dest,'Topology.html'),page.replace('sweepCsv,save);</script>',"sweepCsv,save,'overview-mixed');</script>"));
fs.writeFileSync(path.join(dest,'Topology.svg'),plot.chart(data,'overview-mixed',30));
fs.writeFileSync(path.join(dest,'Sweep.svg'),plot.chart(data));
fs.copyFileSync(path.join(__dirname,'sweep.csv'),path.join(dest,'Sweep.csv'));
