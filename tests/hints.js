// Run against a local app or the standalone portable export with networking disabled.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),url=require('node:url');
(async()=>{
  const file=process.argv[2]||path.resolve(__dirname,'../index.html');
  const b=await chromium.launch({channel:process.env.CHANNEL||'msedge'});
  const errors=[];
  for(const mobile of [false,true]){
    const p=await b.newPage({offline:true,hasTouch:mobile,viewport:{width:mobile?370:1300,height:765}});
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^http/.test(r.url()))errors.push(r.url());});
    await p.goto(url.pathToFileURL(path.resolve(file)).href);
    const on=async sel=>mobile?p.tap(sel):p.click(sel);
    const tip=p.locator('.helpBubble');
    const check=async()=>{
      await tip.waitFor({state:'visible'});
      assert.ok((await tip.textContent()).length>20);
      assert.ok(await tip.evaluate(el=>{
        const a=el.getBoundingClientRect();return a.left>=0&&a.right<=innerWidth&&a.top>=0&&a.bottom<=innerHeight;
      }));
    };
    for(const tab of ['structure','performance','upgrades','synthesis','reliability','topology']){
      await on('[data-page='+tab+']');
      assert.doesNotMatch(await p.locator('body').innerText(),/lecture/i);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(tab==='structure'){
        const icon='#lecture h2 .hint';
        if(!mobile){
          await p.hover(icon);await check();
          await p.mouse.move(1,1);await tip.waitFor({state:'detached'});
          await p.focus('#about');await p.keyboard.press('Tab');
          await p.focus(icon);await check();
          await p.keyboard.press('Escape');assert.equal(await tip.count(),0);
        }
        await on(icon);await check();await on('#lecture table');assert.equal(await tip.count(),0);
      }
      if(tab==='reliability'){
        await on('#compareProtection');await on('#faultHint');await check();
        await p.keyboard.press('Escape');assert.equal(await tip.count(),0);
        assert.ok(await p.isVisible('#dialog'));await on('#close');
      }
    }
    await on('#guide');
    if(await p.locator('.bookNav').count()){
      for(const key of ['README.md','DEMO_UA.md','assets']){
        await on('.bookNav [data-chapter="'+key+'"]');
        assert.doesNotMatch(await p.innerText('.bookContent'),/lecture|лекці/i);
        if(key==='README.md'){
          await on('[data-book-scroll]');assert.equal(await p.innerText('#bookMetrics'),'Topology metrics');
        }
      }
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);await b.close();
  console.log('PASS offline labels, desktop and touch hints, keyboard dismissal and guide');
})().catch(e=>{console.error(e);process.exit(1);});
