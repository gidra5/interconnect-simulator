// Synthesis view for experiments on switched clusters.
const depthUI=(()=>{
  let job=null,study=null,source=null,options=null,customDraft=null,selected=0;
  const hint=(label,text)=>'<button class="hint" type="button" aria-label="'+label+'" aria-description="'+text+'"></button>';
  $('synthControls').insertAdjacentHTML('afterend','<section id="depthControls" hidden>'+
    '<h3>Cluster depth'+hint('About cluster depth','Switching tiers from the host up to the spine in Dragonfly+ or the core in ACC. Extra tiers are experimental. The study keeps the cluster size and intergroup wiring fixed.')+'</h3>'+
    '<label>Starting layout<select id="depthSource"><option value="active">Current cluster</option><option value="J">Lab 3 · JUPITER</option><option value="M">Lab 3 · MareNostrum</option></select></label>'+
    '<p id="depthSummary"></p><div class="grid2">'+field('dPorts','Ports / switch',40)+field('dBank','Switches / bank',4)+'</div>'+
    '<label><input id="dBoth" type="checkbox" checked> Test single and dual access</label>'+
    '<h3>Failure trials'+hint('About matched trials','Matching components share outages across designs. Each chosen element fails independently. Fine rerouting excludes failed components. No manual faults or backup copies.')+'</h3>'+
    '<label>Failure mode<select id="dMode">'+Lab.scenarios.map(k=>option(k,modes[k])).join('')+'</select></label>'+
    '<div class="grid2">'+field('dLoss','Outage (%)',2)+field('dTrials','Trials',1000)+field('dSeed','Seed',42)+'</div>'+
    '<button class="text wide" id="dPreset">Restore Lab 3 settings</button></section>');
  html('depthPanel','<div class="card panel"><div class="row"><h2>Lowest network cost'+hint('About constraints','Every candidate keeps the same hosts. Delay is a healthy 64 KiB transfer from host 1 to the last host at default settings. Pairs includes failed endpoints. Local capacity is the smallest sum of link rates at a local switch boundary in one group. It excludes access and global links.')+'</h2>'+
    '<button id="dCSV" class="outline" disabled>Study CSV</button></div>'+
    '<div class="synGrid" id="depthLimits">'+field('dDelay','Max delay (µs)',18)+field('dPairs','Min pairs (%)',95)+field('dLocal','Min local (Tb/s)',25.6)+
    '<button id="dRun" class="primary">Compare depths</button></div>'+
    '<progress id="dProgress" max="1" hidden></progress><p id="dStatus" role="status"></p><div id="dTable"></div></div>'+
    '<div class="card panel"><div class="row"><h2 id="dPreview"></h2><button id="dApply" class="outline" hidden>Build as Custom →</button></div>'+
    '<div id="dDiagram"></div><p id="dFoot"></p></div>');
  $('dApply').title='Replace the cluster and reset faults and routing to the study settings.';
  $('dMode').value='mixed';
  function config(){
    const v=$('depthSource').value;
    return v==='draft'?customDraft:v==='active'?g.c:Lab.depthExample(v);
  }
  function preview(c){
    const levels=Lab.tiers(c)-Lab.baseDepth(c),cells=[];
    function cell(label,n,rate){
      cells.push('<div><small>'+label+'</small><b>'+n+'</b><small>'+rate+'</small></div>');
    }
    cell('Hosts',fmt(c.groups*c.hosts*c.leaves-c.spare),c.dual?'2 × 400 Gb/s':'1 × 800 Gb/s');
    cell('Leaf',c.leaves*c.groups,'Tier 1');
    for(let k=1;k<=levels;k++)cell('Bank '+k,Math.ceil(c.leaves/(2**k))*(c.bank??4)*c.groups,'Tier '+(k+1));
    cell('Spine',c.spines*c.groups,'Tier '+(levels+2));
    if(c.type==='M')cell('Core',c.width*c.perCore,'Tier '+Lab.tiers(c));
    txt('dPreview',Lab.tiers(c)+' tiers · '+(c.dual?'dual':'single')+' access');
    html('dDiagram',cells.join('<span>→</span>'));
    txt('dFoot',title(c.type)+' · '+c.groups+(c.type==='J'?' groups · direct spine links':' islands · shared core')+(c.extra?' · auxiliary switches excluded from diagram':'')+(levels?' · 400 Gb/s local links':''));
  }
  function stop(){
    job?.terminate();job=null;$('dProgress').hidden=true;txt('dRun','Compare depths');
  }
  function reset(){
    stop();study=null;$('dCSV').disabled=true;$('dApply').hidden=true;html('dTable','');
    const c=config();
    txt('depthSummary',title(c.type)+' · '+fmt(c.groups*c.leaves*c.hosts-c.spare)+' hosts · '+Lab.baseDepth(c)+'–'+Lab.maxDepth(c)+' tiers');
    $('dBoth').disabled=c.leaves<2;
    txt('dStatus','64 KiB · first to last host · '+($('depthSource').value.length===1?'Lab 3 weights':'current prices'));
    preview(c);
  }
  function preset(){
    const el=$('depthSource');
    if(el.value.length!==1)el.value=config().type;
    for(const [k,v] of Object.entries({dPorts:40,dBank:4,dLoss:2,dTrials:1000,dSeed:42,dDelay:18,dPairs:95,dLocal:25.6,dMode:'mixed'}))$(k).value=v;
    $('dBoth').checked=true;reset();
  }
  let priorCluster=null;
  function sync(){
    const direct=$('depthPanel').hidden;
    if(!direct&&$('depthSource').value==='active'&&priorCluster!==g){
      priorCluster=g;$('dPorts').value=g.c.radix??64;$('dBank').value=g.c.bank??4;reset();
    }
    $('synthControls').hidden=!direct;$('depthControls').hidden=direct;$('directPanel').hidden=!direct;
    buttons('synthTabs',direct?'direct':'depth');
    if(!direct&&(!study&&!job||JSON.stringify(source)!==JSON.stringify(config())||
      ($('depthSource').value.length!==1&&JSON.stringify(options?.prices)!==JSON.stringify(unitCosts))))reset();
  }
  function show(i){
    selected=i;const a=study.rows[i];
    $('dTable').querySelectorAll('tr').forEach((r,j)=>r.classList.toggle('picked',j===i+1));
    preview(a.config);$('dApply').hidden=false;$('dApply').disabled=a.peakPorts>options.radix;
    txt('dApply',$('dApply').disabled?'Over port limit':'Build as Custom →');
    txt('dFoot',$('dFoot').textContent+' · '+fmt(a.switches)+' switches · '+fmt(a.links)+' links · '+money(a.total,options.prices)+' total');
  }
  function render(){
    const {rows,winner,hosts}=study,w=rows[winner];
    $('dCSV').disabled=false;
    txt('dStatus',w?'Lowest qualifying cost · '+money(w.network,options.prices)+' · '+w.label+' · '+fmt(hosts)+' hosts':'No candidate satisfies every limit.');
    html('dTable',table(['Tiers','Access','Ports','Local Tb/s','Delay µs','Pairs','Network','Limits'],rows.map((a,i)=>[
      '<button class="text" data-depth="'+i+'">'+a.config.depth+' →</button>',a.config.dual?'Dual':'Single',a.peakPorts,fmt(a.localGbps/1000),fmt(a.latency),pct(a.pair),money(a.network,options.prices),
      a.fail.length?'<span class="warn">'+a.fail.join(', ')+'</span>':'<span class="good">'+(i===winner?'Best':'Pass')+'</span>'
    ])));
    $('dTable').querySelectorAll('button').forEach(b=>b.onclick=()=>show(+b.dataset.depth));
    show(Math.max(0,winner));
  }
  function exportStudy(){
    if(!study)return notify('Run Compare depths before exporting.');
    const rows=study.rows.map((a,i)=>({system:a.config.type,hosts:study.hosts,depth:a.config.depth,dual:a.config.dual,groups:a.config.groups,leaves:a.config.leaves,spines:a.config.spines,width:a.config.width,perCore:a.config.perCore,
      ...Object.fromEntries(Object.entries(options).filter(([k])=>k!=='prices')),peakPorts:a.peakPorts,localTbps:a.localGbps/1000,delayUs:a.latency,hops:a.hops,pair:a.pair,pairSE:a.se,networkUnits:inUnits(a.network,options.prices),totalUnits:inUnits(a.total,options.prices),networkUSD:a.network,totalUSD:a.total,switches:a.switches,links:a.links,failed:a.fail.join(' | '),winner:i===study.winner,
      cableMetres:a.cableMetres,config:JSON.stringify(a.config),prices:JSON.stringify(options.prices)}));
    const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"';
    download('depth-'+source.type+'.csv',[Object.keys(rows[0]),...rows.map(a=>Object.values(a))].map(row=>row.map(quote).join(',')).join('\r\n'),'text/csv');
  }
  $('dCSV').onclick=exportStudy;
  $('dApply').onclick=()=>{
    const c=study.rows[selected].config;
    try{
      build(c,'custom',{mode:'unicast',root:1,target:study.hosts,policy:'short',settings:{},prices:options.prices,targets:{...convertedTargets(options.prices),ports:c.radix}});
      switchPage('topology');window.scrollTo(0,0);
    }catch(e){notify(e.message);}
  };
  $('dRun').onclick=()=>{
    if(job){reset();txt('dStatus','Cancelled.');return;}
    reset();source=config();
    options={bank:read('dBank'),radix:read('dPorts'),both:$('dBoth').checked,availability:read('dPairs'),delay:read('dDelay'),minLocal:read('dLocal'),
      mode:$('dMode').value,p:read('dLoss')/100,trials:read('dTrials'),seed:read('dSeed'),prices:$('depthSource').value.length===1?Lab.prices:unitCosts};
    job=runWorker('self.onmessage=({data:d})=>{try{postMessage({study:Lab.depthStudy(d.c,d.o,x=>postMessage({x}))})}catch(e){postMessage({error:e.message})}}');
    $('dProgress').hidden=false;$('dProgress').value=0;txt('dRun','Cancel');txt('dStatus','Sampling matched failures…');
    job.onmessage=({data:d})=>{
      if(d.x!=null){$('dProgress').value=d.x;return;}
      stop();if(d.error){txt('dStatus',d.error);return;}study=d.study;render();
    };
    job.onerror=e=>{stop();txt('dStatus',e.message);};
    job.postMessage({c:source,o:options});mobileControls(false);
  };
  $('dPreset').onclick=preset;
  $('depthControls').oninput=e=>{
    if(e.target.id==='depthSource'){
      if($('depthSource').value.length===1){preset();return;}
      $('dPorts').value=config().radix??64;
      if($('depthSource').value==='active')priorCluster=g;
      $('dBank').value=config().bank??4;
    }
    reset();
  };
  $('depthLimits').oninput=reset;
  $('synthTabs').onclick=e=>{if(e.target.value){$('depthPanel').hidden=e.target.value!=='depth';sync();}};
  $('openDepth').onclick=()=>{
    try{
      const c=custom();Lab.validate(c);customDraft=c;
      if(!$('depthSource').querySelector('[value=draft]'))$('depthSource').insertAdjacentHTML('afterbegin',option('draft','Custom draft'));
      $('depthSource').value='draft';$('dPorts').value=c.radix;$('dBank').value=c.bank;
      $('depthPanel').hidden=false;reset();switchPage('synthesis');window.scrollTo(0,0);
    }catch(e){notify(e.message);}
  };
  return {sync,exportStudy};
})();
