'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const L=require('../src/engine'),{probabilitySweep,sweepCsv}=require('../src/sweep'),plot=require('../src/sweep-plot');
const data=require('../examples/sweep.json'),c=L.presets.J.demo;
const setup={seed:42,trials:40,rates:{compute:.1},start:0,end:100,step:30};
test('component counts agree with full topology trials even when distances are disabled',()=>{
  const keys=Object.keys(require('../src/sweep').componentMetrics);
  for(const dual of [true,false]){
    const cfg={...c,dual},opts={...setup,trials:6};
    const fast=probabilitySweep(L,cfg,opts),full=probabilitySweep(L,cfg,{...opts,structureTrials:opts.trials});
    for(const [i,row] of fast.rows.entries())for(const [j,a] of row.points.entries()){
      for(const key of keys){
        assert.ok(Number.isFinite(a[key]),key);
        assert.equal(a[key],full.rows[i].points[j][key],row.mode+' '+j+' '+key);
      }
    }
    const header=sweepCsv([fast]).split('\n')[0];
    for(const key of keys)assert.ok(header.includes(key));
  }
});
test('saved probability sweeps account for all live components',()=>{
  for(const s of data)for(const row of s.rows)for(const a of row.points){
    assert.equal(a.components,a.multi+a.singletons);
    assert.equal(a.singletons,a.isolated+a.isolatedSwitches);
    assert.ok(a.outside>=0&&a.outside<=a.components);
  }
});
test('sweep reuses scenario draws and handles fixed profiles, manual faults and the final partial step',()=>{
  const g=L.build(c),root=g.hosts[0],target=g.hosts.at(-1);
  const opt={...setup,single:true,root,target,manual:{['v'+root]:1}};
  const s=probabilitySweep(L,c,opt);
  assert.deepEqual(s.levels,[0,30,60,90,100]);
  assert.deepEqual(s,probabilitySweep(L,c,opt));
  assert.equal(s.rows.length,8);
  for(const row of s.rows){
    for(const a of row.points)assert.equal(a.probe,0);
    if(row.fixed)assert.ok(row.points.every(a=>a.pair===row.points[0].pair));
    else{
      const standalone=L.experiment(g,opt.manual,{...opt,p:.3,modes:[row.mode]})[0];
      assert.equal(row.points[1].pair,standalone.mean.pair);
    }
  }
});
test('invalid ranges cannot start a long sweep',()=>{
  for(const bad of [{start:-1},{end:101},{step:0},{step:.001},{step:NaN},{start:100},{trials:0}])
    assert.throws(()=>probabilitySweep(L,c,{...setup,...bad}));
});
test('reference curves include all scenarios and agree with analytic endpoints',()=>{
  for(const s of data){
    assert.equal(s.levels.length,71);
    assert.equal(s.trials,1000);
    const g=L.build(s.config);
    for(const r of s.rows){
      assert.equal(r.points.length,s.levels.length);
      if(r.fixed){assert.deepEqual(r.points[0],r.points.at(-1));continue;}
      assert.equal(r.points[0].pair,1);
      const local=g.groups.reduce((a,x)=>a+x.hosts.length*(x.hosts.length-1),0)/(s.size*(s.size-1));
      assert.ok(Math.abs(r.points.at(-1).pair-(r.mode==='global'?local:0))<1e-10);
      r.points.forEach((a,i)=>{
        if(i)assert.ok(a.pair<=r.points[i-1].pair+1e-12);
        if(r.mode==='compute')assert.ok(Math.abs(a.pair-(1-s.levels[i]/100)**2)<.004);
        assert.ok(a.all<=a.pair+1e-12&&a.pair<=1&&a.se>=0);
      });
    }
  }
  assert.equal(sweepCsv(data),require('fs').readFileSync(require.resolve('../examples/sweep.csv'),'utf8'));
  assert.equal(sweepCsv(data).split('\n').length,1137);
  for(const zoom of ['tiny','low','full','high']){
    const svg=plot.chart(data,'pair',99,zoom);
    assert.doesNotMatch(svg,/NaN|undefined/);
    assert.equal(svg.match(/<polyline/g).length,16);
  }
});
