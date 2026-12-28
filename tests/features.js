// End-to-end tests of the standalone page, including the worker and camera.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),url=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true});
 const out=path.resolve(process.argv[2]||'test-results');fs.mkdirSync(out,{recursive:true});
 const p=await browser.newPage({viewport:{width:1400,height:970},acceptDownloads:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(10000);
 await p.goto(url.pathToFileURL(path.resolve(__dirname,'../index.html')).href);
 const click=s=>p.click(s), nav=name=>click('[data-page='+name+']'), fill=(id,n)=>p.fill('#'+id,String(n)),
 select=(id,v)=>p.selectOption('#'+id,v),value=id=>p.inputValue('#'+id),view=id=>p.innerText('#'+id);
 async function download(selector,file){
   const pending=p.waitForEvent('download');await click(selector);await (await pending).saveAs(path.join(out,file));
 }
 async function save(file){
   await click('#export');await download('#json',file);await click('#close');
   return JSON.parse(fs.readFileSync(path.join(out,file)));
 }
 const point=async k=>p.evaluate(k=>{
   const a=points.find(v=>v?.key===k),rect=canvas.getBoundingClientRect();
   return {x:rect.left+a.x*zoom+panX,y:rect.top+a.y*zoom+panY};
 },k);
 await click('[value=reference]');
 await p.waitForTimeout(80);
 const xy=await point('g0');
 await p.mouse.click(xy.x,xy.y);assert.equal(await value('scope'),'0');
 assert.equal(await p.evaluate(()=>points.filter(Boolean).length),266);
 await click('#back');assert.equal(await value('scope'),'all');
 await p.mouse.move(xy.x,xy.y);
 for(let i=0;i<4;i++){await p.mouse.wheel(0,-60);await p.waitForTimeout(75);}
 assert.equal(await value('scope'),'0');
 await click('#scopeFault');assert.match(await view('dialogTitle'),/G01/);await click('#close');
 await click('#back');await click('#replay');
 await p.waitForFunction(()=>activeStep===1&&playing);await click('#playPause');
 assert.equal(await value('scope'),'0');assert.equal(await p.evaluate(()=>playing),false);
 await click('#nextHop');await click('#nextHop');assert.equal(await value('scope'),'all');
 await click('#nextHop');assert.equal(await value('scope'),'12');
 await click('#prevHop');assert.equal(await value('scope'),'all');
 await select('speed','4');await click('#playPause');await p.waitForFunction(()=>!playing);
 assert.equal(await value('scope'),'all');
 await click('#focus');assert.equal(await p.getAttribute('#focus','aria-pressed'),'true');
 await click('#focus');
 await select('preset','sparse');await click('#stress');await select('policy','short');
 assert.match(await view('costStrip'),/20 Gb\/s/);
 await select('policy','delay');assert.match(await view('costStrip'),/400 Gb\/s/);
 await save('loaded-delay.json');
 await select('policy','wide');await save('loaded-wide.json');
 await nav('performance');await select('workProfile','congested');
 assert.match(await view('performance'),/Target missed/);
 await select('policy','bounded');assert.match(await view('performance'),/Limits infeasible/);
 await save('deadline.json');await fill('set_load',0);await fill('set_limit',10);
 await fill('set_deadline',5000);await click('#applyWork');assert.match(await view('performance'),/Targets met/);
 const feasible=await save('feasible.json');
 assert.ok(feasible.performance.passes);await download('#scheduleCSV','transfers.csv');
 assert.equal(fs.readFileSync(path.join(out,'transfers.csv'),'utf8').trim().split('\n').length,feasible.route.paths.length+1);
 await click('[data-use=short]');assert.equal(await value('policy'),'short');
 await click('#showSelected');await click('#cut');assert.match(await view('routeTitle'),/Connected/);
 await click('#clear');
 await select('preset','protected');
 await click('#path button:nth-of-type(3)');await click('#saveFault');
 assert.match(await view('routeTitle'),/Connected/);
 const d=await save('protected.json');assert.equal(d.config.dual,true);
 await click('#export');await p.setInputFiles('#load',path.join(out,'loaded-wide.json'));
 await p.waitForSelector('#dialog',{state:'hidden'});assert.equal(await value('policy'),'wide');
 assert.equal(await value('preset'),'sparse');assert.match(await view('loadList'),/95%/);
 await select('preset','demo');await nav('reliability');
 await select('scenario','mixed');await fill('prob',30);await fill('trials',10);await select('pace','each');
 await click('#run');await p.waitForSelector('#inlinePause');await click('#inlinePause');
 await p.waitForTimeout(150);
 const a=await p.evaluate(()=>({n:latest.number,p:latest.trial.pair,truth:Lab.metrics(g,st).pairAvailability,failed:points.filter(x=>x?.dead).length}));
 assert.equal(a.p,a.truth);assert.ok(a.failed>0);
 await p.waitForTimeout(550);assert.equal(await p.evaluate(()=>latest.number),a.n);
 await nav('topology');assert.ok(await p.isVisible('#canvas'));await click('#inlinePause');
 await p.waitForFunction(n=>latest.number>n,a.n);
 await click('#inlinePause');await click('#capture');assert.ok(+(await view('faultNumber'))>0);
 await click('#clear');await nav('reliability');await click('#run');await p.waitForSelector('#inlineStop');await click('#inlineStop');
 assert.equal(await p.evaluate(()=>worker),null);
 await select('pace','fast');await fill('trials',40);await click('#run');await p.waitForSelector('#history');
 assert.match(await view('expStatus'),/40 trials/);
 await nav('upgrades');await select('designSet','original');await fill('designN',100);await click('#study');await p.waitForSelector('#saveStudy');
 assert.match(await view('upgrades'),/Dual attachment/);await download('#saveStudy','design.csv');
 assert.equal(fs.readFileSync(path.join(out,'design.csv'),'utf8').trim().split('\n').length,6);
 await click('[data-design="1"]');assert.equal(await p.isChecked('#dual'),true);
 await select('system','M');await select('preset','reference');await select('speed','4');
 await click('#replay');await p.waitForFunction(()=>activeStep===3);
 assert.ok(Number(await value('scope'))>=7);
 await p.waitForFunction(()=>!playing);assert.equal(await value('scope'),'all');
 await select('preset','protected');await click('[value=gather]');await select('policy','wide');await save('protected-gather.json');
 await nav('performance');assert.match(await view('performance'),/Gather to/);
 for(const width of [375,820,1024,1440]){
   await p.setViewportSize({width,height:835});
   for(const tab of ['topology','structure','reliability','performance','upgrades']){
     await nav(tab);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+tab+' overflow');
   }
 }
 assert.deepEqual(errors,[]);
 await browser.close();console.log('PASS group drill, replay, load-aware routing, estimates, live worker, upgrades, file round trips and 20 layout checks');
})().catch(e=>{console.error(e);process.exit(1)});

