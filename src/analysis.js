// Workload estimates and matched topology comparisons.
const duration=us=>us==null?'—':us>=1e6?fmt(us/1e6)+' s':us>=1000?fmt(us/1000)+' ms':us<.1?fmt(us*1000)+' ns':fmt(us)+' µs';
const rateText=x=>x==null?'—':x<1?fmt(x*1000)+' Mb/s':fmt(x)+' Gb/s';
const latencyItems={kib:'Message (KiB)',load:'Fabric load (%)',hop:'Local hop (µs)',remote:'Global hop (µs)',limit:'Min rate (Gb/s)',deadline:'Max delay (µs)'};
const computeItems={work:'Work (PFLOP)',efficiency:'Efficiency (%)',serial:'Serial part (%)',syncs:'Transfers'};
const field=(k,label,v)=>'<label>'+label+'<input id="'+k+'" type="number" step="any" value="'+v+'"></label>';
const fieldsFor=o=>'<div class="grid2">'+Object.entries(o).map(([k,label])=>field('set_'+k,label,settings[k])).join('')+'</div>';
const profiles={
 control:['Control message',{kib:1,limit:0,deadline:5}],
 bulk:['Large dataset',{kib:65536,limit:300,deadline:10000}],
 sync:['Frequent synchronization',{kib:256,load:10,syncs:1000,work:1,serial:.01}],
 congested:['Busy fabric',{kib:1024,load:75,limit:200,deadline:250}]
};
function syncInputs(){
  html('params','<h3>'+icon('gauge')+'Workload<button type="button" class="hint" aria-label="About workload limits" aria-description="Load reserves part of each link for other traffic. Set a target to zero to disable it."></button></h3>'+
    '<label>Scenario<select id="workProfile">'+option('current','Current settings')+option('default','Reset to defaults')+
    Object.entries(profiles).map(([k,[name]])=>option(k,name)).join('')+'</select></label>'+
    fieldsFor(latencyItems)+''+
    '<h3>Compute job</h3>'+fieldsFor(computeItems)+'<button class="primary wide" id="applyWork">Update estimates</button>'+
    '<button class="text wide" id="resetLoads">Clear individual link loads</button>');
  if(reportMode){
    $('workProfile').parentElement.hidden=true;
    $('params').querySelectorAll('h3')[1].hidden=true;
    $('set_work').closest('.grid2').hidden=true;
  }
  $('workProfile').onchange=()=>{
    const k=$('workProfile').value;if(k==='current')return;
    const a={...Lab.defaults,...profiles[k]?.[1]};
    for(const key of [...Object.keys(latencyItems),...Object.keys(computeItems)])$('set_'+key).value=a[key];
    $('applyWork').click();
  };
  $('applyWork').onclick=()=>{
    const values={...settings};
    for(const key of [...Object.keys(latencyItems),...Object.keys(computeItems)])values[key]=read('set_'+key);
    try{settings=Lab.workload(values,g);trace(false);clearComparison();}
    catch(e){notify(e.message);}
  };
  $('resetLoads').onclick=()=>{settings={...settings,overrides:{}};trace(false);};
}
function linkSettings(i){
  const current=settings.overrides[i]||{delay:0,load:0};
  const a=Lab.channel(g,i,settings);
  return '<h3>Traffic on this link</h3><p>'+rateText(a.rate)+' available · '+duration(a.delay)+' per '+fmt(settings.kib)+' KiB message.</p>'+
    '<div class="grid2">'+field('extraLoad','Additional load (%)',current.load)+field('extraDelay','Extra delay (µs)',current.delay)+'</div>'+
    '<div class="grid2"><button class="outline wide" id="applyLoad">Update link</button><button class="text wide" id="freeLink">Reset traffic</button></div>';
}
function bindLinkSettings(i){
  $('applyLoad').onclick=()=>{
    try{
      const overrides={...settings.overrides,[i]:{load:read('extraLoad'),delay:read('extraDelay')}};
      if(overrides[i].load===0&&overrides[i].delay===0)delete overrides[i];
      settings=Lab.workload({...settings,overrides},g);closeDialog();trace();
    }catch(e){notify(e.message);}
  };
  $('freeLink').onclick=()=>{$('extraLoad').value=$('extraDelay').value=0;$('applyLoad').click();};
}
function candidate(){
  return result.paths.find(t=>['global','uplink'].includes(g.edges[t.e].kind))||result.paths.find(t=>g.edges[t.e].kind==='local')||result.paths[0];
}
$('stress').onclick=()=>{
  const a=candidate();if(!a)return;
  settings={...settings,overrides:{...settings.overrides,[a.e]:{load:95,delay:0}}};
  trace();notify(g.edges[a.e].id+' · 95% occupied');
};
$('cut').onclick=()=>{
  const a=candidate();if(!a)return;
  faults['e'+a.e]=1;if(drawn){drawn.include=true;$('include').checked=true;}refresh();notify(g.edges[a.e].id+' removed');
};
function updateCost(){
  const e=estimateNow,b=e.bottleneck;
  $('cut').disabled=$('stress').disabled=!result.reached;
  html('costStrip','<div class="row"><div class="tags">'+
    '<span>'+fmt(settings.kib)+' KiB</span><b>'+duration(e.latency)+'</b><span>transfer</span>'+
    '<b>'+rateText(e.rate)+'</b><span>ceiling</span>'+
    (b!=null?'<button title="Binding link" data-inspect="e'+b+'">'+g.edges[b].id+'</button>':'')+
    (settings.deadline||settings.limit?'<span class="'+(e.passes?'good':'warn')+'">'+(e.passes?'Targets met':'Target missed')+'</span>':'')+
    '</div>'+(reportMode?'':'<button class="text" id="goPerf">Performance '+icon('arrow')+'</button>')+'</div>');
  if(!reportMode)$('goPerf').onclick=()=>switchPage('performance');
  const arr=Object.entries(settings.overrides);
  const old=$('loadList');if(old)old.remove();
  if(arr.length){
    $('failurePanel').insertAdjacentHTML('beforeend','<div id="loadList"><h3>Traffic overrides</h3><div class="tags">'+arr.slice(0,10).map(([i,x])=>'<button data-inspect="e'+i+'">'+g.edges[i].id+' · '+fmt(x.load)+'%</button>').join('')+'</div><button class="text" id="clearLoads">Clear traffic</button></div>');
    $('clearLoads').onclick=()=>$('resetLoads').click();
  }
}
const tile=(label,value,sub)=>'<div><span>'+label+'</span><b>'+value+'</b><small>'+sub+'</small></div>';
function renderPerformance(){
  const e=estimateNow, r=result,t=settings,partial=!!r.missing.length;
  const label=opt.mode==='unicast'?g.nodes[opt.root].id+' → '+g.nodes[opt.target].id:
    (opt.mode==='broadcast'?'Broadcast from ':'Gather to ')+g.nodes[opt.root].id;
  const rows=Lab.policies.filter(k=>k!=='bounded'||opt.mode==='unicast').map(k=>{
    const par={...opt,policy:k},route=Lab.route(g,st,par),a=Lab.performanceModel(g,route,par);
    return ['<button class="text" data-use="'+k+'">'+(opt.policy===k?'✓ ':'')+policyNames[k]+'</button>',
      route.max||'—',pct(route.success),rateText(a.rate),duration(a.latency),t.limit||t.deadline?(a.passes?'Met':'Missed'):'—',
      a.bottleneck!=null?'<button class="text" data-inspect="e'+a.bottleneck+'">'+g.edges[a.bottleneck].id+'</button>':'—'];
  });
  let out='<div class="card panel"><div class="row"><h2>'+label+'</h2><span class="'+(partial?'bad':e.passes?'good':'warn')+'">'+
    (partial?(r.reached?'Partial delivery':r.reason):!(t.limit||t.deadline)?'No targets set':e.passes?'Targets met':'Target missed')+'</span></div>'+
    '<p>'+fmt(t.kib)+' KiB per sender · '+fmt(t.load)+'% background load · '+policyNames[opt.policy]+
    (partial?' · Estimates cover only reachable participants.':'')+'</p>'+
    '<div class="measures">'+tile('Transfer delay',duration(e.latency),'Store and forward')+
    tile('Rate ceiling',rateText(e.rate),opt.mode==='gather'?'Per contributing host':'Bottleneck rate')+
    tile('Payload rate',rateText(e.goodput),'One message ÷ delay')+
    tile(opt.policy==='bounded'?'Qualified peak':'Root capacity',fmt(e.clusterPeak)+' PF/s',fmt(e.reachable)+' reachable hosts · peak')+'</div>'+
    (t.limit||t.deadline?'<p>Required rate '+(t.limit?rateText(t.limit):'off')+' · Deadline '+(t.deadline?duration(t.deadline):'off')+'. Both require complete delivery.</p>':'')+
    '<h3>Routing strategies<button type="button" class="hint" aria-label="About routing strategies" aria-description="Select a binding link to edit its traffic. Lowest delay minimizes transfer time. Widest path maximizes the slowest link rate. Meet rate &amp; delay finds the fastest feasible 1-to-1 path."></button></h3>'+table(['Select policy','Depth','Success','Ceiling','Delay','Targets','Binding link'],rows)+
    '<button class="outline wide" id="showSelected">Show selected route on map</button></div>';
  if(r.reached){
    const net=e.networkSeconds/e.seconds;
    out+='<div class="card panel"><h2>Estimated job performance<button type="button" class="hint" aria-label="About performance estimates" aria-description="Uses Amdahl scaling and per-host peak speed for the selected participants. Compute and communication run sequentially. Queues are excluded."></button></h2><p>'+fmt(e.users)+' participants · '+fmt(t.work)+' PFLOP of work · '+fmt(t.syncs)+' transfers · '+fmt(t.serial)+'% serial work</p>'+
      '<div class="measures">'+tile('Elapsed time',duration(e.seconds*1e6),'Compute + communication')+tile('Effective speed',fmt(e.effective)+' PF/s','Work ÷ elapsed time')+
      tile('Compute time',duration(e.computeSeconds*1e6),fmt(t.efficiency)+'% of per-host peak')+tile('Communication',duration(e.networkSeconds*1e6),pct(net)+' of job time')+'</div>'+
      '<div class="stack"><i style="width:'+100*(1-net)+'%"></i></div><div class="row muted"><span>Compute · '+pct(1-net)+'</span><span>Network · '+pct(net)+'</span></div>'+
      '</div>'+
      '<div class="card panel"><div class="row"><h2>Transmission schedule<button type="button" class="hint" aria-label="About transmission schedule" aria-description="Parallel links can overlap. Gather combines incoming messages. Amber marks the limiting rate. Times start at the beginning of the operation."></button></h2><button class="outline" id="scheduleCSV">CSV</button></div>'+
      table(['Round','Link','Payload','Available','Hop time','Finish'],e.schedule.slice(0,500).map(a=>[a.step,
        '<button class="'+(a.e===e.bottleneck?'warn':'text')+'" data-inspect="e'+a.e+'">'+g.edges[a.e].id+'</button>',fmt(a.copies*t.kib)+' KiB',rateText(a.rate),duration(a.time),duration(a.finish)]))+
      (e.schedule.length>500?'<p>First 500 transmissions shown.</p>':'')+'</div>';
  }
  html('performance',out);
  if($('scheduleCSV'))$('scheduleCSV').onclick=()=>{
    const rows=e.schedule.map(a=>[a.step,g.nodes[a.from].id,g.nodes[a.to].id,g.edges[a.e].id,a.copies*t.kib,a.rate,a.base,a.time,a.finish]);
    download('transfers-'+g.c.type+'-'+opt.mode+'.csv',['round,from,to,link,payload_KiB,available_Gbps,base_us,duration_us,finish_us',...rows.map(row=>row.join(','))].join('\r\n'),'text/csv');
  };
  $('showSelected').onclick=()=>{switchPage('topology');window.scrollTo(0,0);};
  $('performance').querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{$('policy').value=b.dataset.use;trace();});
}
let comparing=null,comparison=null;
function runWorker(source){
  const url=URL.createObjectURL(new Blob([$('engine').textContent+'\n'+source],{type:'text/javascript'}));
  const w=new Worker(url);URL.revokeObjectURL(url);return w;
}
function clearComparison(){
  if(comparing)comparing.terminate();
  comparing=null;comparison=null;
  html('compareInputs','<h3>'+icon('upgrade')+'Design study<button type="button" class="hint" aria-label="About design studies" aria-description="Matching components use the same outage samples. Additional components fail independently. Manual faults and link overrides are excluded."></button></h3>'+
    '<label>Design set<select id="designSet"><option value="expanded">Include lower-cost designs</option><option value="original">Original upgrades</option></select></label><label>Failure mode<select id="designMode">'+Lab.scenarios.slice(1).map(k=>option(k,modes[k])).join('')+'</select></label>'+
    '<div class="grid2">'+field('designP','Outage (%)',2)+field('designN','Trials',300)+field('designSeed','Seed',42)+'</div>'+
    '<button id="study" class="primary wide">Compare designs</button><progress id="studyProgress" hidden max="1"></progress>'+
    '<div id="budgetInputs"></div>');
  drawCriteria();
  $('designMode').value='mixed';$('study').onclick=designStudy;
  $('designSet').onchange=()=>{comparison=null;renderDesigns();};
  if(page==='upgrades'&&opt)renderDesigns();
}
function studyDone(){
  if(comparing)comparing.terminate();comparing=null;
  $('compareInputs').querySelectorAll('input,select,#applyBudget,#balanced,#preserve').forEach(a=>a.disabled=false);
  if($('startStudy'))$('startStudy').disabled=false;
  $('studyProgress').hidden=true;txt('study','Compare designs');
  document.querySelector('aside section').inert=false;
  $('export').disabled=false;
}
function designStudy(){
  if(comparing){studyDone();return;}
  if(!applyCriteria())return;
  const args={withCosts:true,economy:$('designSet').value==='expanded',root:g.hosts.indexOf(opt.root)+1,target:g.hosts.indexOf(opt.target)+1,settings,policy:opt.policy==='bounded'?'delay':opt.policy,
    p:read('designP')/100,seed:read('designSeed'),trials:read('designN'),mode:$('designMode').value};
  comparing=runWorker('self.onmessage=({data})=>{try{const rows=Lab.compare(data.config,data.args,x=>postMessage({x}));postMessage({rows});}catch(e){postMessage({error:e.message})}}');
  document.querySelector('aside section').inert=true;$('export').disabled=true;
  $('compareInputs').querySelectorAll('input,select,#applyBudget,#balanced,#preserve').forEach(a=>a.disabled=true);
  if($('startStudy'))$('startStudy').disabled=true;
  if(innerWidth<=900){mobileControls(true);$('study').scrollIntoView({block:'center'});}
  $('studyProgress').hidden=false;$('studyProgress').value=0;txt('study','Cancel study');
  comparing.onmessage=({data})=>{
    if(data.x!==undefined){$('studyProgress').value=data.x;return;}
    studyDone();
    if(data.error){notify(data.error);return;}
    comparison={args,rows:data.rows};renderDesigns();mobileControls(false);if(innerWidth<=900)window.scrollTo(0,0);
  };
  comparing.onerror=e=>{studyDone();notify(e.message);};
  comparing.postMessage({config:g.c,args});
}
