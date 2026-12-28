const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),url=require('node:url');
(async()=>{
  const b=await chromium.launch({channel:process.env.CHANNEL||'msedge',headless:true});
  try{
    const p=await b.newPage({viewport:{width:1390,height:830},offline:true});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url.pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../index.html'))).href);
    const click=s=>p.click(s),text=s=>p.innerText(s);
    async function pick(kind){
      await p.locator('#canvas').scrollIntoViewIfNeeded();
      await p.waitForFunction(()=>!zoomMotion);
      const [x,y,key]=await p.evaluate(kind=>{
        const rect=canvas.getBoundingClientRect();
        const pack=(x,y,k)=>[rect.left+x,rect.top+y,k];
        if(kind==='group'||kind==='compute'){
          const node=points.find(v=>v?.kind===kind);
          return pack(node.x,node.y,node.key);
        }
        for(const l of lines){
          if((l.ids.length>1)!==(kind==='bundle'))continue;
          for(const u of [.5,.4,.6,.33,.75]){
            const x=l.p.x*u+l.q.x*(1-u),y=l.p.y*u+l.q.y*(1-u);
            if([0,1,-1].every(dx=>[0,1,-1].every(dy=>hit(x+dx,y+dy)===l)))return pack(x,y,l.key);
          }
        }
        throw Error('missing pickable '+kind);
      },kind);
      await p.mouse.click(x,y);return key;
    }
    assert.equal(await p.locator('select#scope').count(),0);
    assert.match(await text('#priceBadge'),/13\.91 units/);
    await click('#heat');assert.equal(await p.locator('#legend .thermal').count(),0);await click('#heat');
    for(const system of ['J','M']){
      await p.selectOption('#system',system);await click('[value=reference]');await click('[data-page=structure]');
      assert.match(await text("#structure"),/Critical nodes · whole graph/);
      assert.doesNotMatch(await text("#structure"),/articulation|critical vertices/i);
      assert.doesNotMatch(await text('#structure'),/Distance and degree definitions|First 30/);
      for(const el of ['#cutList','#bridgeList']){
        await click(el+' [aria-label="Last page"]');
        const all=system==='J'?[375,5884]:[70,1120];
        const n=all[+(el==='#bridgeList')];
        assert.equal(await p.locator(el+' .tags button').count(),n%30||30);
        await click(el+' .tags button:first-child');await click('#close');
        await click(el+' [aria-label="First page"]');
      }
      await click('#add');assert.match(await text("#legend"),/Contains critical nodes/);await pick('bundle');assert.equal(await text('#dialogTitle'),'Select a link');
      await click('#choose');await click('#saveFault');assert.equal(await text('#faultNumber'),'1');await click('#clear');
      await click('#add');await pick('group');await p.waitForFunction(()=>!!zoomMotion);
      assert.match(await text('#legend'),/Critical node/);const host=await pick('compute');await p.fill('#chance','40');await click('#saveFault');
      assert.equal(await p.evaluate(k=>faults[k],host),.4);
      await click('#add');await pick('group');const link=await pick('edge');await click('#saveFault');
      assert.equal(await p.evaluate(k=>faults[k],link),1);
      await click('#clear');await click('[data-page=topology]');
      await click('#add');await p.keyboard.press('Escape');await p.waitForSelector('#topology #canvas');
    }
    await p.setViewportSize({width:370,height:760});await click('#mobileControls');await click('#add');
    assert.ok(await p.evaluate(()=>$('dialog').scrollWidth<=$('dialog').clientWidth));
    await p.emulateMedia({reducedMotion:'reduce'});await pick('group');
    assert.equal(await p.evaluate(()=>!!zoomMotion),false);
    await click('#back');await click('#close');
    assert.deepEqual(errors,[]);console.log('PASS map picker, heat, paging, motion, mobile, JUPITER and ACC');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
