// Run with Node.js to rebuild the portable app. No npm packages required.
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'src',name),'utf8');
const full=process.argv.includes('--full');
const page=read('page.html')
  .replace(/<!-- extra tabs -->(.*?)<!-- end extra tabs -->/, (_,buttons)=>full?buttons:'')
  .replace('/* CSS */',()=>read('style.css')+'\n'+read('sweep.css'))
  .replace('/* ENGINE */',()=>['synthesis','recovery','engine','outages','structure-study','sweep','heat','stress'].map(k=>read(k+'.js')).join('\n'))
  .replace('/* MAIN */',()=>['app','hints','map','map-tools','ui','analysis','cost','live','recovery-ui','studio','profile','depth','help','sweep-plot','sweep-ui','outage-ui'].map(k=>read(k+'.js')).join('\n'))
  .replace('/* OUTAGE_DATA */',()=>read('../examples/recovery-sweep.json'))
  .replace('/* STRESS_DATA */',()=>read('../examples/stress.json'))
  .replace('/* SWEEP_DATA */',()=>read('../examples/sweep.json'));
fs.writeFileSync(path.join(__dirname,'index.html'),page);

