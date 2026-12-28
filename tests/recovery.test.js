'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/engine'),R=L.recovery,S=L.synthesis;
const cube=S.direct({base:'cube',overlay:'none',n:8});
const opts={mode:'manual',seed:42,root:0,target:6,trials:10,p:.1};
function run(kind,manual={v0:1},o={}){
  return Object.fromEntries(R.study(cube,manual,{...opts,kind,...o}).map(r=>[r.rule,r]));
}
test('coarse removes a Q3 face, fine removes one vertex, protected models preserve Q3',()=>{
  for(const rule of R.rules){
    const st=R.live(cube,{v7:1},{rule}),a=S.analyze(cube,st);
    assert.deepEqual([a.N,a.R,a.S,a.D],rule==='coarse'?[4,4,2,2]:rule==='fine'?[7,9,3,3]:[8,12,3,3]);
    assert.deepEqual(st.excluded,rule==='coarse'?[1,3,5]:[]);
    const observed=R.observe(cube,st,0,6);
    assert.equal(observed.pair,a.N*(a.N-1)/56);
    assert.equal(L.route(cube,st,{mode:'broadcast',root:0}).reached,a.N-1);
    assert.equal(L.route(cube,st,{mode:'gather',root:0}).reached,a.N-1);
    assert.equal(run('outage',{v7:1})[rule].alive,a.N);
  }
  assert.equal(S.analyze(cube,R.live(cube,{e0:1},{rule:'coarse'})).N,8);
  assert.equal(S.analyze(cube,R.live(cube,{v0:1,v7:1},{rule:'coarse'})).N,2);
});
test('inactive spare, passive vote, hybrid replacement and limits of protection',()=>{
  for(const r of R.rules)for(let i=0;i<16;i++)assert.equal(R.response(r,i),R.failed[r][i]);
  assert.equal(R.response('passive',1|32),1); // one missing, two disagree
  assert.equal(R.response('hybrid',1|32),0); // spare breaks tie
  assert.equal(R.response('passive',16|32),2); // two matching wrong responses
  assert.equal(run('outage').active.correct,1);
  assert.equal(run('outage',{v0:1},{scope:'links'}).active.blocked,1);
  assert.equal(run('outage',{v0:1},{hit:2}).active.blocked,1);
  assert.equal(run('outage',{v0:1},{hit:2}).hybrid.correct,1);
  assert.equal(run('outage',{v0:1},{hit:3}).hybrid.blocked,1);
  assert.equal(run('wrong').active.wrong,1);
  assert.equal(run('wrong').passive.correct,1);
  assert.equal(run('latent',{v0:1},{activation:0}).fine.correct,1);
  assert.equal(run('latent',{v0:1},{activation:1}).fine.wrong,1);
  assert.equal(run('drop').fine.dropped,1);
  assert.equal(run('delay').fine.late,1);
  assert.equal(run('delay',{v0:1},{deadline:200}).fine.correct,1);
  const a=run('partition',{},{p:1,target:7});
  assert.equal(a.hybrid.blocked,1);assert.ok(Math.abs(a.hybrid.pair-3/7)<1e-12);
});
test('sampling uses shared outcomes, one retry and disjoint probe results',()=>{
  const a=run('intermittent',{v0:.5},{trials:2000});
  assert.ok(Math.abs(a.fine.blocked-.25)<.04);
  for(const kind of Object.keys(R.kinds)){
    const args={...opts,mode:'mixed',kind,trials:50};
    const rows=R.study(cube,{},args);
    assert.deepEqual(rows,R.study(cube,{},args));
    for(const r of rows){
      assert.ok(Math.abs(r.wrong+r.dropped+r.late+r.blocked+r.correct-1)<1e-9);
      assert.ok(Math.abs(r.blocked+r.probe-1)<1e-9);
    }
  }
});
for(const type of ['J','M'])test(type+' group isolation, domain failures, costs, and all simulation kinds',()=>{
  const g=L.build(L.presets[type].demo),root=g.hosts[0],target=g.hosts.at(-1);
  const c=R.live(g,{['v'+root]:1},{rule:'coarse'});
  assert.equal(c.excluded.length,g.groups[0].members.length-1);
  const domain=R.live(g,{g0:1,['v'+root]:1},{rule:'hybrid'});
  assert.equal(domain.nv[root],Infinity);assert.equal(domain.covered.length,0);
  const bill=L.bill(L.inventory(g)),costs=R.parts(bill);
  assert.equal(R.provision(costs,{rule:'hybrid'}).total,4*bill.total);
  assert.equal(R.provision(costs,{rule:'active',scope:'links'}).extra,bill.connections);
  for(const kind in R.kinds){
    const rows=R.study(g,{},{...opts,kind,mode:'mixed',p:1,root,target});
    for(const r of rows){
      if(kind==='wrong'){assert.equal(r.pair,1);assert.equal(r.wrong,1);}
      if(kind==='partition')assert.equal(r.blocked,1);
      if(kind==='outage')assert.equal(r.alive,0);
    }
  }
});
