'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const path=require('node:path'),url=require('node:url'),fs=require('node:fs');
(async()=>{
  const dir=path.resolve(process.argv[2]||'test-results');fs.mkdirSync(dir,{recursive:true});
  const b=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true});
  const p=await b.newPage({viewport:{width:1366,height:824},acceptDownloads:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto(url.pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const click=s=>p.click(s),text=s=>p.innerText(s),nav=t=>click('[data-page='+t+']');
  async function download(key,file){
    const pending=p.waitForEvent('download');await click(key);await(await pending).saveAs(path.join(dir,file));
    return fs.readFileSync(path.join(dir,file),'utf8');
  }
  await nav('synthesis');await click('#cubeDemo');
  for(const [rule,count] of [['coarse',4],['fine',7],['active',8],['passive',8],['hybrid',8]]){
    await click('#cubeChoices button[value='+rule+']');
    assert.equal(await text('#synStats .stat:first-child b'),''+count);
    if(rule!=='hybrid'&&rule!=='passive')await download('#synSVG',rule+'.svg');
  }
  await click('#cubeStudy');
  await p.selectOption('#protectMode','manual');await click('#protectRun');await p.waitForSelector('#protectCSV');
  assert.match(await text('#protectionTrials'),/21.43%/);
  await p.selectOption('#protectHit','3');await click('#usePolicy');
  assert.equal(await text('#synStats .stat:first-child b'),'7');
  await click('#export');const s=JSON.parse(await download('#synJSON','cube.json'));await click('#close');
  assert.equal(s.recovery.hit,3);assert.equal(s.protection.total,32.96);assert.equal(s.installedUnits,32.96);
  await nav('topology');await click('#cut');await p.selectOption('#clusterRule','active');
  assert.match(await text('#clusterInfo'),/1 faults covered/);
  await click('#export');const proj=JSON.parse(await download('#json','cluster.json'));await click('#close');
  assert.equal(proj.protection.total,proj.costs.total*2);
  assert.equal(proj.costUnits.installedNetwork,proj.costUnits.network*2);
  await click('#clear');await nav('reliability');await p.selectOption('#quickKind','wrong');
  assert.match(await text('#kindSummary'),/incorrect value/);
  assert.equal(await p.locator('#kindGlossary tbody tr').count(),8);
  assert.equal(await p.locator('#trialPlan,#trialRoute').count(),0);
  for(const mode of ['busySwitch','busyLink','paired']){
    await p.selectOption('#scenario',mode);
    assert.equal(await text('#probLabel'),'Expected outage share (%)');
    assert.match(await text('#scenarioSummary'),/busiest first/);
  }
  assert.equal(await p.locator('#trialFooter button').count(),3);
  for(const mode of ['rack','region']){
    await p.selectOption('#scenario',mode);
    assert.equal(await text('#probLabel'),'Chance per '+mode+' (%)');
    assert.match(await text('#scenarioSummary'),/fail together/);
  }
  await p.selectOption('#scenario','all');
  assert.equal(await p.inputValue('#routeScope'),'all');
  assert.match(await text('#routeMethod'),/5,112 directed host pairs/);
  assert.match(await text('#routeMethod'),/Exact route averages/);
  await p.selectOption('#routeScope','single');
  assert.ok(await p.isVisible('#probeFields'));
  await click('#manualOnly');await p.fill('#filter','N0001 · compute');await click('#choose');await click('#saveFault');
  assert.equal(await p.inputValue('#scenario'),'baseline');
  assert.match(await text('#testFaults'),/N0001.*Always down/);
  assert.equal(await p.isVisible('#prob'),false);
  await p.fill('#trials','1');await p.selectOption('#pace','fast');await click('#run');await p.waitForSelector('#history');
  assert.match(await text('#report'),/97\.22%/);
  assert.equal(await text('#report table:first-of-type tbody tr td:nth-child(3) >> nth=0'),'0%');
  await p.selectOption('#scenario','all');await p.uncheck('#include');await p.fill('#prob','100');
  await click('#run');await p.waitForFunction(()=>document.querySelectorAll('#history option').length===2);
  const connected=await p.locator('#report table').first().locator('tbody tr td:nth-child(3)').allInnerTexts();
  assert.equal(connected.length,9);
  assert.deepEqual(connected.slice(-2),['0%','0%']);
  assert.match(await text('#report'),/Rack outages/);
  assert.match(await text('#report'),/Regional outages/);
  assert.equal(connected[0],'100%');
  assert.equal(connected[1],'0%');
  await click('#testFaults [data-remove]');await p.fill('#prob','2');
  await p.selectOption('#routeScope','all');
  assert.ok(!await p.isVisible('#probeFields'));
  await click('#compareProtection');assert.equal(await p.inputValue('#faultKind'),'wrong');
  for(const kind of ['wrong','outage','partition','intermittent','latent','delay','drop','mixed']){
    await p.selectOption('#faultKind',kind);
    assert.ok((await text('#kindDetail')).length>20);
    assert.equal(await p.isVisible('#activation'),kind==='latent');
    assert.equal(await p.isVisible('#latencyBudget'),kind==='delay');
    assert.equal(await p.isVisible('#protectMode'),kind!=='partition');
    await p.fill('#protectP','100');await p.fill('#protectN','10');
    await click('#protectRun');await p.waitForSelector('#protectCSV');
    assert.equal(await p.locator('.outcomeRow').count(),5);
    assert.match(await text('#protectionTrials'),/All-route outcomes/);
    if(kind==='wrong')assert.equal(await text('#protectionTrials tbody tr:first-child td:nth-child(3) >> nth=0'),'100%');
    assert.match(await download('#protectCSV',kind+'.csv'),/correct/);
  }
  await p.setViewportSize({width:375,height:824});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('#close');await nav('synthesis');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);await b.close();
  console.log('PASS Q3, policy controls, hardware protection, 8 failure kinds, CSV, JSON and mobile');
})().catch(e=>{console.error(e);process.exit(1);});
