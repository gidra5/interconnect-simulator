'use strict';
const componentMetrics={components:'Connected components',outside:'Components outside the largest',multi:'Components with 2+ vertices',isolated:'Isolated live compute nodes',isolatedSwitches:'Isolated switches',singletons:'All isolated vertices'};
const structureMetrics={
  hostMean:'Mean route length',hostD:'Longest shortest route',detour:'Extra hops for surviving pairs',
  N:'N · Live vertices',R:'R · Working links',S:'S · Maximum degree',avgDegree:'Average degree',C:'C · Live topology cost',
  ...componentMetrics,connected:'Live graph connected',largest:'Largest component size',
  cycles:'Independent cycles',critical:'Critical nodes',bridges:'Bridges',fabricCritical:'Critical nodes · switches only',fabricBridges:'Bridges · switches only',
  D:'D · Diameter',mean:'D̄ · Mean distance',Q:'Q · Topological traffic',load:'Mean load per edge',CD:'Cᴅ · Cost with diameter',SD:'S × D · Design criterion',
  mainR:'Links in largest component',mainS:'Degree in largest component'
};
const mainKeys=['mainR','mainS','D','mean','Q','load','CD','SD'];
const routeKeys=['hostMean','hostD','detour'];
// Shared between the offline worker and the reproducible reference study.
function probabilitySweep(L,config,settings,onProgress=()=>{}){
  const g=L.build(config),{trials,seed,manual={},rates={},recovery={rule:'fine'},single=false}=settings;
  const root=single?settings.root:g.hosts[0],target=single?settings.target:g.hosts.at(-1);
  const {start=0,end=100,step=5}=settings;
  if(![start,end,step].every(Number.isFinite)||start<0||end>100||start>=end||step<=0||(end-start)/step>200)
    throw Error('Choose an increasing range within 0–100% and at most 200 steps.');
  const grid=[start,end,...(settings.extra||[])];
  for(let i=1;i*step<end-start;i++)grid.push(start+i*step);
  const levels=[...new Set(grid.map(x=>Number(x.toFixed(8))))].sort((a,b)=>a-b);
  if(levels.length<2||levels.length>201||levels[0]<0||levels.at(-1)>100)throw Error('Choose 2–201 distinct probability levels within 0–100%.');
  const rows=[],modes=[...L.scenarios,'profile'],total=(modes.length-2)*levels.length+2;
  const structure=settings.structureTrials?(typeof topologyStudy==='function'?topologyStudy:require('./structure-study'))(L,g):null;
  if(structure&&settings.structureTrials>trials)throw Error('Topology trials cannot exceed trials per point.');
  let done=0;
  for(const mode of modes){
    const fixed=mode==='baseline'||mode==='profile';
    const points=[];
    for(const level of fixed?[0]:levels){
      // Restart the same scenario seed at each p. Each component is assigned
      // the same uniform variate across the sweep for a given trial number.
      const opts={trials,seed,root,target,p:level/100,modes:[mode],rates,recovery,componentCounts:!structure};
      const [r]=L.experiment(g,manual,opts);
      const all=r.raw.reduce((sum,x)=>sum+Number(x.pair===1),0)/trials;
      const structural=structure?structure.point(mode,level/100,settings):
        Object.fromEntries(Object.keys(componentMetrics).map(k=>[k,r.mean[k]]));
      points.push({pair:r.mean.pair,se:r.se,all,survivors:r.mean.survivors,...(single?{probe:r.mean.probe}:{}),...structural});
      onProgress({done:++done,total,mode,level});
    }
    rows.push({mode,fixed,points:fixed?levels.map(()=>points[0]):points});
  }
  return {config,size:g.hosts.length,levels,rows,trials,seed,manual,rates,recovery,structureTrials:settings.structureTrials,
    route:single?[g.nodes[root].id,g.nodes[target].id]:null};
}
function sweepCsv(studies){
  const extra=studies.some(s=>s.structureTrials)?['structureTrials','hostTrials','mainTrials',...Object.keys(structureMetrics)]:Object.keys(componentMetrics);
  const result=[['system','hosts','scenario','chance_percent','fixed_reference','trials','seed','reachable_fraction','reachable_se','all_connected_fraction','survivors_connected_fraction','source','target','route_success_fraction','rule','profile','manual_faults','config']];
  result[0].push(...extra.map(k=>mainKeys.includes(k)?'largest_component_'+k:k));
  for(const s of studies)for(const r of s.rows)r.points.forEach((a,i)=>result.push([
    s.config.type,s.size,r.mode,s.levels[i],r.fixed,s.trials,s.seed,a.pair,a.se,a.all,a.survivors,...(s.route||['','']),a.probe,
    r.mode==='profile'?s.recovery.rule:'fine',r.mode==='profile'?JSON.stringify({rates:s.rates,recovery:s.recovery}):'',JSON.stringify(s.manual),JSON.stringify(s.config),
    ...extra.map(k=>k==='structureTrials'?s.structureTrials:a[k])]));
  return result.map(row=>row.map(x=>typeof x==='string'?'"'+x.replaceAll('"','""')+'"':x??'').join(',')).join('\r\n');
}
if(typeof module!=='undefined')module.exports={probabilitySweep,sweepCsv,structureMetrics,mainKeys,routeKeys,componentMetrics};
