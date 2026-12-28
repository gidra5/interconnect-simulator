'use strict';
const stressNames={internal:'Internal network',slow:'Degraded local + global links',randomSwitch:'Random switches',busySwitch:'Busiest switches',randomLink:'Random local + global links',busyLink:'Busiest local + global links',rack:'Rack outages',region:'Regional outages'};
const stressStats={capacity:'Local + global capacity left',service:'Demand delivered',gbps:'Delivered Gb/s',fabricGbps:'Live local + global Gb/s',inflation:'Path inflation',affected:'Affected units',outside:'Components outside the largest',multi:'Components with 2+ vertices',singletons:'All isolated vertices'};
function stressSweep(L,config,settings,progress=()=>{}){
  const {seed=42,trials=32,start=0,end=100,step=5,manual={},retained=10}=settings;
  if(!Number.isInteger(trials)||trials<1||trials>10000||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Check trials and seed.');
  if(![start,end,step,retained].every(Number.isFinite)||start<0||end>100||start>=end||step<=0||(end-start)/step>200||retained<=0||retained>100)throw Error('Choose 2–201 levels in 0–100% and a retained rate above 0% and at most 100%.');
  const levels=settings.levels||Array.from({length:1+Math.ceil((end-start)/step)},(_,i)=>Number(Math.min(end,start+i*step).toFixed(8)));
  if(levels.length<2||levels.length>201||levels.some((v,i)=>!Number.isFinite(v)||v<0||v>100||(i&&v<=levels[i-1])))throw Error('Invalid probability grid.');
  const g=L.build(config),{hosts,fabric,edges,adj,offsets,to,ids,host}=g;
  const model=(typeof topologyStudy==='function'?topologyStudy:require('./structure-study'))(L,g);
  const {links}=L.fabricModel(g),{rack:racks,region:regions}=L.outageDomains(g);
  const installed=links.reduce((sum,i)=>sum+edges[i].gbps,0);
  const shuffle=(source,rand)=>{
    const out=source.slice();
    for(let i=out.length-1;i>0;i--){const k=Math.floor((i+1)*rand());[out[i],out[k]]=[out[k],out[i]];}
    return out;
  };
  // A fixed, seeded matching. One full-duplex link has a separate budget in
  // each direction. Divide equally among simultaneous flows using that arc.
  const perm=shuffle(hosts,L.rng(seed^0xd7ab1921)),flows=Math.min(64,Math.floor(perm.length/2)),demand=400;
  const paths=Array.from({length:flows},()=>[]),queue=new Int32Array(adj.length),parent=new Int32Array(adj.length);
  const loads=new Uint16Array(edges.length*2),speed=new Float64Array(edges.length);
  function throughput(st){
    loads.fill(0);
    for(let f=0;f<flows;f++){
      const src=perm[2*f],dst=perm[2*f+1],path=paths[f];path.length=0;
      if(!isFinite(st.nv[src]+st.nv[dst]))continue;
      parent.fill(-1);parent[src]=-2;queue[0]=src;let last=1;
      outer:for(let pos=0;pos<last;pos++){
        const u=queue[pos];
        // Seeded, per-flow tie breaking spreads equal-hop routes without
        // changing the preference when some neighbors disappear.
        const begin=offsets[u],span=offsets[u+1]-begin;
        let k=begin+((Math.imul(f+1,0x9e3779b9)^Math.imul(u+1,0x85ebca6b)^seed)>>>0)%span;
        for(let j=0;j<span;j++,k=k+1===begin+span?begin:k+1){
          const v=to[k],e=ids[k];
          if(parent[v]!==-1||st.ne[e]===Infinity||st.nv[v]===Infinity)continue;
          parent[v]=e;
          if(v===dst)break outer;
          if(!host[v])queue[last++]=v;
        }
      }
      if(parent[dst]===-1)continue;
      for(let v=dst;v!==src;){
        const e=parent[v],a=e*2+Number(edges[e].a===v);
        loads[a]++;path.push(a);v=L.other(edges[e],v);
      }
    }
    let sum=0;
    for(const path of paths)if(path.length){
      let rate=demand;
      for(const a of path)rate=Math.min(rate,speed[a>>1]/loads[a]);
      sum+=rate;
    }
    return sum;
  }
  const source={internal:fabric.length+links.length,slow:links.length,randomSwitch:fabric.length,busySwitch:fabric.length,randomLink:links.length,busyLink:links.length,rack:racks.length,region:regions.length};
  const modes=settings.modes||Object.keys(stressNames),rows=[];
  let done=0;
  for(const mode of modes){
    if(!Object.hasOwn(source,mode))throw Error('Unknown stress scenario.');
    const sums=levels.map(()=>({sum:{},counts:{},pairSq:0}));
    const useSwitch=mode.endsWith('Switch'),targeted=mode.startsWith('busy');
    const rand=mode==='rack'||mode==='region'?L.rng(L.domainSeed(seed,mode)):L.fabricStreams(seed,mode);
    const manualRand=rand.manual||L.rng(seed^0x76f2a9cb);
    const thresholds=new Float64Array(source[mode]);
    let baseline=null;
    for(let t=0;t<trials;t++){
      for(let i=0;i<thresholds.length;i++)thresholds[i]=rand();
      const ranked=targeted?L.busiestFirst(g,mode,rand.order):null;
      const initial=L.state(g,manual,manualRand);
      let previous=-1,prior;
      for(let j=0;j<levels.length;j++){
        const p=levels[j]/100,st={nv:initial.nv.slice(),ne:initial.ne.slice()};
        let affected=0;
        for(let i=0;i<thresholds.length;i++)if(thresholds[i]<p){
          affected++;
          if(targeted||mode==='slow')continue;
          if(mode==='internal'){
            if(i<fabric.length)st.nv[fabric[i]]=Infinity;else st.ne[links[i-fabric.length]]=Infinity;
          }else if(mode==='rack'||mode==='region'){
            for(const v of (mode==='rack'?racks:regions)[i])st.nv[v]=Infinity;
          }else if(useSwitch)st.nv[fabric[i]]=Infinity;
          else st.ne[links[i]]=Infinity;
        }
        if(targeted)for(let i=0;i<affected;i++)(useSwitch?st.nv:st.ne)[ranked[i]]=Infinity;
        if(affected!==previous){
          const clean=affected===0&&!Object.keys(manual).length;
          if(clean&&baseline)prior=baseline;
          else{
            const obs=L.observe(g,st,hosts[0],hosts.at(-1));
            const graph=mode==='slow'&&prior?prior:model.measure(st);
            let fabricGbps=0;
            for(let i=0;i<edges.length;i++)speed[i]=edges[i].gbps;
            if(mode==='slow')for(let i=0;i<links.length;i++)if(thresholds[i]<p)speed[links[i]]*=retained/100;
            for(const e of links)if(isFinite(st.ne[e]+st.nv[edges[e].a]+st.nv[edges[e].b]))fabricGbps+=speed[e];
            const gbps=throughput(st);
            prior={...graph,pair:obs.pair,all:+(obs.pair===1),survivors:obs.survivors,affected,
              capacity:installed?fabricGbps/installed:null,fabricGbps,service:gbps/(flows*demand),gbps};
            if(clean)baseline=prior;
          }
          previous=affected;
        }
        const a=sums[j];
        for(const [key,value] of Object.entries(prior)){
          a.sum[key]=(a.sum[key]||0)+(value??0);a.counts[key]=(a.counts[key]||0)+Number(value!==null);
        }
        a.pairSq+=prior.pair**2;
      }
      done++;
      if(t%4===0||t===trials-1)progress({mode,done,total:trials*modes.length});
    }
    const points=sums.map(({sum,counts,pairSq})=>{
      const point=Object.fromEntries(Object.keys(sum).map(k=>[k,counts[k]?sum[k]/counts[k]:null]));
      point.se=trials>1?Math.sqrt(Math.max(0,pairSq-sum.pair**2/trials)/(trials*(trials-1))):null;
      point.hostTrials=counts.hostMean;point.mainTrials=counts.mean;
      return point;
    });
    rows.push({mode,units:source[mode],points});
  }
  return {stress:true,config,size:hosts.length,levels,rows,seed,trials,structureTrials:trials,manual,flows,demand,retained,installed,
    transfers:paths.map((_,i)=>[g.nodes[perm[2*i]].id,g.nodes[perm[2*i+1]].id])};
}
function stressCsv(studies){
  const fields=Object.keys(studies[0].rows[0].points[0]);
  const lines=[['system','hosts','scenario','chance_percent','units','trials','seed','flows','demand_per_flow_gbps','degraded_rate_percent','installed_fabric_gbps',...fields,'config','manual_faults']];
  for(const s of studies)for(const r of s.rows)r.points.forEach((a,i)=>lines.push([s.config.type,s.size,r.mode,s.levels[i],r.units,s.trials,s.seed,s.flows,s.demand,s.retained,s.installed,...fields.map(k=>a[k]),JSON.stringify(s.config),JSON.stringify(s.manual)]));
  return lines.map(row=>row.map(x=>typeof x==='string'?'"'+x.replaceAll('"','""')+'"':x??'').join(',')).join('\r\n');
}
if(typeof module!=='undefined')module.exports={stressSweep,stressCsv,stressNames,stressStats};
