'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const path=require('node:path'),url=require('node:url'),fs=require('node:fs');
(async()=>{
  const dir=path.resolve(process.argv[2]||'test-results');fs.mkdirSync(dir,{recursive:true});
  const b=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true});
  const p=await b.newPage({viewport:{width:1366,height:824},acceptDownloads:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8500);
  await p.goto(url.pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const click=s=>p.click(s),text=s=>p.innerText(s),nav=t=>click('[data-page='+t+']');
  async function download(key,file){
    const pending=p.waitForEvent('download');await click(key);await(await pending).saveAs(path.join(dir,file));
    return fs.readFileSync(path.join(dir,file),'utf8');
  }
  await nav('synthesis');
  assert.equal(await p.locator('#synMap circle').count(),15);
  assert.match(await text('#synStats'),/15.62/);
  const path1=await text('#synPath');
  await click('#synBreak');assert.notEqual(await text('#synPath'),path1);
  await click('#synClear');assert.equal(await text('#synPath'),path1);
  await p.fill('#synLoss','60');await click('[data-fault=v7] text');
  assert.match(await text('#synStatus'),/40%/);
  await click('#synClear');
  await p.selectOption('#synMode','broadcast');assert.match(await text('#synStatus'),/14 \/ 14/);
  await p.selectOption('#synMode','gather');assert.match(await text('#synPath'),/inward/);
  await click('#synDetails');assert.equal(await p.locator('#body tbody tr').count(),14);await click('#close');
  await click('#synSlide');await click('#synCompare');await p.waitForSelector('#synStudyCSV');
  assert.match(await text('#synResults'),/96.83%/);
  assert.match(await download('#synStudyCSV','study.csv'),/levels/);
  assert.match(await download('#synCSV','metrics.csv'),/31,5,3/);
  assert.match(await download('#synSVG','pattern.svg'),/viewBox/);
  await click('#synBreak');await click('#export');
  const s=JSON.parse(await download('#synJSON','synthesis.json'));await click('#close');
  assert.equal(s.edges.length,31);assert.equal(s.study.rows.length,6);
  await click('#synLarge');assert.match(await text('#synStats'),/1,023/);
  await click('#synthControls summary');await p.fill('#synA','1022');await p.fill('#synB','510');
  await click('#synSetFault');assert.match(await text('#synFaults'),/510–1022/);
  await click('#export');await p.setInputFiles('#synLoad',path.join(dir,'synthesis.json'));await p.waitForSelector('#dialog',{state:'hidden'});
  assert.match(await text('#synFaults'),/100%/);
  await p.fill('#synLoss','100');await p.selectOption('#synOverlay','none');await click('#synBuild');await click('[data-fault=v0] text');
  assert.match(await text('#synStatus'),/No working path/);
  await click('#synSlide');
  for(const width of [320,375,600,820,901,1024,1150,1366,1440]){
    await p.setViewportSize({width,height:824});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' overflow');
  }
  for(const type of ['J','M']){
    await nav('topology');await p.selectOption('#system',type);await click('[value=demo]');
    await nav('synthesis');await click('#synApply');
    assert.match(await text('#summary'),/8 added links/);
    await click('#export');const x=JSON.parse(await download('#json',type+'.json'));await click('#close');
    assert.equal(x.edges.filter(e=>e.synthesis).length,8);
    assert.equal(x.config.synthesis.overlay,'levels');
    await p.uncheck('#keepSynth');await click('#apply');assert.doesNotMatch(await text('#summary'),/added links/);
    await click('#export');await p.setInputFiles('#load',path.join(dir,type+'.json'));await p.waitForSelector('#dialog',{state:'hidden'});
    assert.match(await text('#summary'),/8 added links/);
    await nav('structure');await nav('reliability');await p.fill('#trials','5');await click('#run');
    await p.waitForFunction(()=>document.getElementById('run').textContent.includes('Run connectivity test')&&document.getElementById('history'));
  }
  assert.deepEqual(errors,[]);
  await b.close();console.log('PASS synthesis, faults, study, files, layouts and custom cluster integration');
})().catch(e=>{console.error(e);process.exit(1);});
