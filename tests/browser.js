// Optional browser integration test. Install playwright and Edge or use CHANNEL=chromium.
const assert=require('node:assert/strict'),pw=require('playwright');
const fs=require('node:fs'),path=require('node:path'),url=require('node:url');
(async()=>{
  const dir=path.resolve(process.argv[2]||'test-results');
  fs.mkdirSync(dir,{recursive:true});
  const browser=await pw.chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:1366,height:768},acceptDownloads:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  await page.goto(url.pathToFileURL(path.resolve(__dirname,'../index.html')).href);
  const click=s=>page.click(s),set=(id,n)=>page.fill('#'+id,String(n)),text=s=>page.innerText(s);
  async function save(file,button='#json'){
    await click('#export');
    const download=page.waitForEvent('download');
    await click(button);await (await download).saveAs(path.join(dir,file));
    if(await page.isVisible('#close'))await click('#close');
  }
  if(!await page.locator('[data-page=performance]').count()){
    assert.deepEqual(await page.locator('nav button').allTextContents(),['Topology','Structure','Reliability']);
    assert.equal(await page.locator('#goPerf,button#priceBadge,#openDepth:visible').count(),0);
    await click('#routeSettings summary');
    await set('set_kib',128);await click('#applyWork');
    assert.match(await text('#costStrip'),/128 KiB/);
    await set('set_kib',64);await click('#applyWork');await click('#routeSettings summary');
  }
  await save('demo.json');
  await click('#path .link:nth-of-type(6)');
  await click('#saveFault');
  assert.match(await text('#routeTitle'),/Connected/);
  assert.equal(await text('#faultNumber'),'1');
  await click('#path button:nth-of-type(3)');
  await click('#saveFault');
  assert.match(await text('#path'),/Critical node/);
  await save('blocked.json');
  await click('#clear');
  await click('#add');await set('filter','N0001');await click('#choose');await set('chance',25);await click('#saveFault');
  assert.match(await text('#routeStats'),/75%/);
  await click('[value=broadcast]');assert.match(await text('#path'),/71 of 71/);
  await save('broadcast.json');
  await click('[value=gather]');await click('#inspectRoute');await click('#close');
  await save('gather.json');
  await click('#export');await page.setInputFiles('#load',path.join(dir,'blocked.json'));
  await page.waitForSelector('#dialog',{state:'hidden'});
  assert.match(await text('#path'),/Critical node/);
  await click('#clear');await click('[value=custom]');await set('width',1);await click('#apply');
  await click('#path .link:nth-of-type(6)');await set('chance',50);await click('#saveFault');
  assert.match(await text('#routeStats'),/100%/);await save('detour.json');
  await page.selectOption('#policy','short');assert.match(await text('#routeStats'),/50%/);
  await click('[value=reference]');await save('J.json');
  await page.evaluate(()=>inside('0'));await click('#expand');await click('#expand');
  await click('[data-page=structure]');assert.match(await text('#structure'),/17,307,786/);
  assert.match(await text('#lecture'),/1,377,805/);
  assert.match(await text('#lecture'),/0\.223737/);
  const metricsFile=page.waitForEvent('download');
  await click('#lectureCSV');await (await metricsFile).saveAs(path.join(dir,'lecture.csv'));
  assert.match(fs.readFileSync(path.join(dir,'lecture.csv'),'utf8'),/6721,17980,41,5,4\.586607/);
  await page.screenshot({path:path.join(dir,'lecture.png')});
  await click('[data-page=reliability]');
  await set('trials',10);await click('#run');await page.waitForSelector('#history');
  await page.selectOption('#system','M');await click('#run');await page.waitForFunction(()=>document.querySelectorAll('#history option').length===2);
  await save('all.csv','#allCSV');
  assert.equal(fs.readFileSync(path.join(dir,'all.csv'),'utf8').trim().split('\n').length,1 + 2 * 9 * 10); // header + two networks, nine scenarios, ten trials each
  await click('#previewTrial');await page.selectOption('#trialMode','6');await click('#firstLoss');await click('#openTrial');
  assert.ok(+(await text('#faultNumber'))>0);
  await click('[value=reference]');await save('M.json');
  await page.evaluate(()=>inside('7'));
  await page.evaluate(()=>inside('all'));
  await click('[value=broadcast]');assert.match(await text('#path'),/1,119 of 1,119/);
  await click('#add');await set('filter','I02 ·');await click('#choose');await click('#saveFault');
  assert.match(await text('#path'),/959 of 1,119/);await save('partial.json');
  await click('[value=custom]');await set('groups',20);await click('#apply');
  // The reference 64-port limit cannot support 20 islands on this core.
  assert.match(await text('#stats'),/1,120/);
  assert.equal(await page.evaluate(()=>g.c.groups),7);
  await set('radix',80);await click('#apply');
  assert.match(await text('#stats'),/3,200/);
  await save('map.png','#png');
  await click('[value=demo]');
  await page.setViewportSize({width:390,height:844});
  for(const section of ['topology','structure','reliability']){
    await click('[data-page='+section+']');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),section+' overflows');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS browser interaction, files, mobile layout, routing, faults and experiments');
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
