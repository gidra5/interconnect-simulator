'use strict';
const assert=require('node:assert/strict'),L=require('../src/engine'),O=require('../src/outages');
const refs=require('../examples/recovery-sweep.json');
for(const type of ['J','M']){
  const config=L.presets[type].demo,g=L.build(config);
  const root=g.hosts[0],target=g.hosts.at(-1),o={seed:42,trials:21,root,target,step:50,extra:[10]};
  const all=O.series(L,config,o);
  assert.equal(all[0].rows.length,12);
  for(const [i,row] of all[1].rows.entries()){
    const mode=row.mode;
    const [x]=L.experiment(g,{}, {...o,p:.1,modes:[mode],componentCounts:true});
    for(const k of ['pair','probe','survivors','isolated','components'])assert.ok(Math.abs(x.mean[k]-row.points[1][k])<1e-10,mode+' '+k);
    for(const [j,v] of row.points.entries()){
      assert.ok(all[0].rows[i].points[j].pair<=v.pair && v.pair<=all[2].rows[i].points[j].pair);
      if(['rack','domain','region'].includes(mode))assert.deepEqual(v,all[2].rows[i].points[j]);
    }
    const single=O.compare(L,config,{}, {...o,p:.1,mode},()=>{});
    for(const [j,a] of single.entries())assert.equal(a.pair,all[j].rows[i].points[1].pair);
  }
  const targetFault={['v'+root]:1};
  for(const mode of ['link','rack','mixed','domain','region','busySwitch']){
    const one=O.compare(L,config,targetFault,{...o,p:0,mode},()=>{});
    assert.equal(one[2].probe,1);assert.equal(one[1].probe,0);
    const both=O.compare(L,config,targetFault,{...o,p:0,mode,hit:2},()=>{});
    assert.equal(both[2].probe,0);
  }
  assert.throws(()=>O.series(L,config,{...o,step:0}));
  assert.throws(()=>O.series(L,config,{...o,trials:0}));
  assert.equal(all[2].units,2*all[0].units);
  const ref=refs.filter(s=>s.config.type===type);
  assert.equal(ref.length,3);
  const [a,b,c]=ref;
  for(let i=0;i<a.rows.length;i++){
    const mode=a.rows[i].mode;
    for(let j=0;j<a.levels.length;j++){
      const [x,y,z]=ref.map(r=>r.rows[i].points[j]);
      assert.ok(x.pair<=y.pair&&y.pair<=z.pair);
      if(['domain','region','rack'].includes(mode))assert.deepEqual(y,z);
      if(['domain','region','link','randomLink','global','busyLink'].includes(mode))assert.deepEqual(x,y);
      if(!j)assert.equal(x.pair,1);
    }
  }
}
console.log('PASS matched primary failures, shared outages, standby masks, baseline and reference results');