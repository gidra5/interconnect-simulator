'use strict';
// Matched primary outages for all three strategies. Graph snapshots are reused
// within a sweep, but every trial starts with the complete installed network.
const Outages=(()=>{
  const rules=['coarse','fine','active'];
  const scenarios={mixed:'All nodes and links',compute:'Compute nodes',switch:'Switches',link:'All links',
    internal:'Internal network',global:'Global links',randomLink:'Local + global links',domain:'Whole groups',
    rack:'Rack outages',region:'Regional outages',busySwitch:'Busiest switches',busyLink:'Busiest local + global links'};
  function series(L,config,o,progress=()=>{}){
    const g=L.build(config),{trials,seed,manual={},scope='both',hit=1,start=0,end=100,step=5,extra=[]}=o;
    const root=o.root??g.hosts[0],target=o.target??g.hosts.at(-1);
    if(!g.hosts.includes(root)||!g.hosts.includes(target)||root===target)throw Error('Choose two different compute nodes.');
    if(!Number.isInteger(trials)||trials<1||trials>10000||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Use 1–10,000 trials and an integer seed from 0 to 4294967295.');
    if(![start,end,step,...extra].every(Number.isFinite)||start<0||end>100||start>=end||step<=0||(end-start)/step>200||extra.some(x=>x<start||x>end))throw Error('Choose an increasing range within 0–100% and at most 200 steps.');
    const grid=[start,end,...extra];
    for(let i=1;i*step<end-start;i++)grid.push(start+i*step);
    const levels=o.mode?[o.p*100]:[...new Set(grid.map(x=>+x.toFixed(8)))].sort((a,b)=>a-b);
    if(o.mode&&(!Object.hasOwn(scenarios,o.mode)||!Number.isFinite(o.p)||o.p<0||o.p>1))throw Error('Choose a scenario and a probability from 0 to 100%.');
    if((!o.mode&&levels.length<2)||levels.length>201)throw Error('Use 2–201 probability levels.');
    if(hit!==1&&hit!==2)throw Error('Select one or two affected copies.');
    L.recovery.config({scope,hit});
    const prices=o.prices||L.market(config.type),bill=L.bill(L.inventory(g),prices);
    const stock={vertices:bill.switches,links:bill.connections};
    const rows=(o.mode?[o.mode]:Object.keys(scenarios)).map(mode=>({mode,points:[]}));
    const studies=rules.map(rule=>({config,size:g.hosts.length,rule,scope,hit,trials,seed,manual,levels,
      units:L.recovery.provision(stock,{scope,rule}).total/prices.compute,
      route:[g.nodes[root].id,g.nodes[target].id],rows:rows.map(r=>({mode:r.mode,points:[]}))}));
    const primary=L.scratch(g),backup=L.scratch(g),coarse=L.state(g),active=L.state(g);
    const pinned=L.state(g,Object.fromEntries(Object.entries(manual).filter(([k])=>k.startsWith('g'))));
    const hasManual=Object.keys(manual).length!==0;
    L.state(g,manual);
    const pairStreams=(seed,mode)=>L.pairedScenarios.includes(mode)||mode==='internal'?L.fabricStreams(seed,mode):
      L.rng(['rack','region'].includes(mode)?L.domainSeed(seed,mode):(seed+Math.imul(L.scenarios.indexOf(mode),0x9e3779b9))>>>0);
    const observe=st=>L.observe(g,st,root,target,primary);
    const keys=['pair','probe','survivors','all','available','blocked','components','isolated'];
    let done=0;
    for(const [idx,{mode}] of rows.entries()){
      const shared=['domain','rack','region'].includes(mode);
      // A targeted event selects busy primaries. Standbys face ordinary
      // independent outages at the same rate, not a second targeted event.
      const spareMode=shared?'baseline':mode==='busySwitch'?'randomSwitch':mode==='busyLink'?'randomLink':mode;
      for(const level of levels){
        const p=level/100,rand=pairStreams(seed,mode),spare=pairStreams(seed^0x47b6137b,spareMode);
        const totals=rules.map(()=>Object.fromEntries([...keys,'squares'].map(k=>[k,0])));
        const samples=!hasManual&&(p===0||p===1)?1:trials;
        for(let t=0;t<samples;t++){
          const cursor=hasManual&&(rand.manual||rand).cursor();
          const st=L.snapshot(g,manual,mode,p,rand,primary,hasManual);
          // Shared events also disable local replicas. Replay the same domain
          // draws after consuming any probabilistic manual draws.
          let reserve;
          if(shared&&!hasManual)reserve=st;
          else if(shared){
            const repeat=L.rng(cursor);
            if(hasManual)L.state(g,manual,repeat);
            reserve=L.snapshot(g,{},mode,p,repeat,backup,false);
          }else reserve=L.snapshot(g,{},spareMode,p,spare,backup,false);
          // Repeat a manual draw on both copies only for a two-copy hit.
          const fixed=hit===2&&hasManual?L.state(g,manual,L.rng(cursor)):pinned;
          coarse.nv.set(st.nv);coarse.ne=st.ne;L.recovery.reduce(g,coarse.nv);
          for(const k of ['nv','ne']){
            const common=scope===(k==='nv'?'links':'vertices');
            const live=active[k],a=st[k],b=reserve[k],c=fixed[k];
            if(common)live.set(a);
            else for(let i=0;i<a.length;i++)live[i]=a[i]&&(b[i]||c[i]);
          }
          for(const [i,state] of [coarse,st,active].entries()){
            const a=observe(state),counts=L.countComponents(g,state,primary),v=totals[i];
            v.pair+=a.pair;v.squares+=a.pair*a.pair;v.blocked+=1-a.pair;
            v.probe+=a.probe;v.all+=+(a.pair===1);v.survivors+=a.survivors;
            v.available+=a.alive/g.hosts.length;v.components+=counts.components;v.isolated+=counts.isolated;
          }
        }
        for(const [i,sum] of totals.entries()){
          const point=Object.fromEntries(keys.map(k=>[k,sum[k]/samples]));
          point.se=trials===1?null:Math.sqrt(Math.max(0,sum.squares/samples-point.pair**2)/(trials-1));
          studies[i].rows[idx].points.push(point);
        }
        progress({mode,level,done:++done,total:rows.length*levels.length});
      }
    }
    return studies;
  }
  function csv(studies){
    const data=[['system','hosts','scenario','chance_percent','policy','protected','manual_copies','trials','seed','network_units','reachable_fraction','reachable_se','blocked_fraction','host_availability','all_connected','survivors_connected','components','isolated_hosts','source','target','route_success','manual_faults','configuration']];
    for(const s of studies)for(const row of s.rows)row.points.forEach((v,i)=>data.push([s.config.type,s.size,row.mode,s.levels[i],s.rule,s.scope,s.hit,s.trials,s.seed,s.units,v.pair,v.se,v.blocked,v.available,v.all,v.survivors,v.components,v.isolated,...s.route,v.probe,JSON.stringify(s.manual),JSON.stringify(s.config)]));
    return data.map(r=>r.map(v=>typeof v==='string'?'"'+v.replaceAll('"','""')+'"':v??'').join(',')).join('\r\n');
  }
  function compare(L,config,manual,o,progress){
    if(['profile','manual','vertices'].includes(o.mode))
      return L.recovery.study(L.build(config),manual,{...o,outageOnly:true},progress);
    const data=series(L,config,{...o,manual,mode:o.mode==='links'?'link':o.mode},a=>progress(a.done/a.total));
    return data.map(s=>{
      const v=s.rows[0].points[0];
      return {rule:s.rule,alive:v.available*s.size,pair:v.pair,pairSE:v.se,probe:v.probe,allConnected:v.all};
    });
  }
  return {rules,scenarios,series,csv,compare};
})();
if(typeof module!=='undefined')module.exports=Outages;
