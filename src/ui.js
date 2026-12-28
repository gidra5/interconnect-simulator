function chooseFault(subset){
  const keys=subset||[
    ...[...g.groups,...g.cores].map((_,i)=>'g'+i),
    ...g.nodes.map((_,i)=>'v'+i),...g.edges.map((_,i)=>'e'+i)];
  popup(subset?'Select a link':'Select a component',(subset?'':'<div id="faultGraph"></div>')+
    '<label>Filter by ID or type<input type="search" id="filter" placeholder="Find a node, switch, link or group"></label><div class="pickLine"><select size="6" aria-label="Components" id="choices"></select><span id="found"></span></div>'+
    '<button class="primary wide" id="choose">Inspect component</button><h3>Current route</h3><div class="tags">'+
    ['v'+Lab.other(g.edges[g.adj[opt.root][0]],opt.root),...result.paths.filter(t=>['uplink','global'].includes(g.edges[t.e].kind)).slice(0,3).map(t=>'e'+t.e)]
    .map(k=>'<button data-inspect="'+k+'">'+nameOf(k)+'</button>').join('')+'</div>');
  if(!subset)mountPicker();
  const choices=keys.map(k=>[k,describe(k)]);
  function filter(){
    const query=$('filter').value.trim().toLowerCase();
    const matches=choices.filter(([k,s])=>s.toLowerCase().includes(query)||(k[0]==='g'&&'group'.includes(query)));
    html('choices',matches.slice(0,300).map(([k,s])=>option(k,s)).join(''));
    txt('found',fmt(matches.length)+' matches'+(matches.length>300?' · first 300 shown. Refine your search.':''));
    $('choices').selectedIndex=0;$('choose').disabled=!matches.length;
  }
  $('filter').oninput=filter;filter();if(subset)$('filter').focus();
  $('filter').onkeydown=e=>{if(e.key==='Enter')$('choose').click();};
  $('choose').onclick=$('choices').ondblclick=()=>{if($('choices').value)inspect($('choices').value);};
}
$('add').onclick=()=>chooseFault();
function inspect(k){
  const i=+k.slice(1), group=k[0]==='g', node=k[0]==='v', n=node?g.nodes[i]:null;
  const host=n?.kind==='compute', down=node?st.nv[i]===Infinity:!group&&(st.ne[i]+st.nv[g.edges[i].a]+st.nv[g.edges[i].b]===Infinity);
  let actions='';
  if(group)actions='<button class="outline wide" id="inside">Open group view</button>';
  if(host)actions='<div class="grid2"><button class="outline wide" id="from">Set as root</button><button class="outline wide" id="to">Set as destination</button></div>';
  const edges=node?g.adj[i]:[];
  popup(nameOf(k),'<p>'+describe(k)+(down?' · unavailable':'')+'</p>'+actions+
    (group?'<p>This disables every member. Restoring the group preserves individual faults.</p>':
      '<label>Outage probability per operation (%)<input type="number" id="chance" min="0" max="100" step="any" value="'+(faults[k]??1)*100+'"></label>'+
      '<p>100% forces an outage. Lower values set the risk per operation.</p>')+
    '<div class="grid2"><button class="primary wide" id="saveFault">'+(group?'Fail group':'Apply fault')+'</button><button class="outline wide" id="restore" '+(!faults[k]?'disabled':'')+'>Restore</button></div>'+
    (!group&&!node?linkSettings(i):'')+
    (node?'<h3>Incident links</h3><div class="tags">'+edges.map(e=>'<button data-inspect="e'+e+'">'+g.edges[e].id+'</button>').join('')+'</div>':''));
  if(!group&&!node)bindLinkSettings(i);
  if(group)$('inside').onclick=()=>{closeDialog();switchPage('topology');inside(i);};
  if(host){
    $('from').onclick=()=>{
      const num=g.hosts.indexOf(i)+1;
      if(read('target')===num)$('target').value=read('root');
      $('root').value=num;closeDialog();switchPage('topology');trace(true);
    };
    $('to').onclick=()=>{
      const num=g.hosts.indexOf(i)+1;
      if(read('root')===num)$('root').value=read('target');
      $('target').value=num;mode='unicast';setMode();closeDialog();switchPage('topology');trace(true);
    };
  }
  $('saveFault').onclick=()=>{
    const p=group?1:read('chance')/100;
    if(!(p>=0&&p<=1)){notify('Enter a probability from 0 to 100%.');return;}
    if(p){faults[k]=p;if(drawn)drawn.include=true;if(drawn||page==='reliability')$('include').checked=true;}else delete faults[k];
    closeDialog();refresh();
  };
  $('restore').onclick=()=>{delete faults[k];closeDialog();refresh();};
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;
  if(b.dataset.inspect)inspect(b.dataset.inspect);
  if(b.dataset.remove){delete faults[b.dataset.remove];refresh();}
});
$('inspectRoute').onclick=()=>{
  const r=result;
  popup('Routing details','<p>'+fmt(r.reached)+' / '+fmt(r.goal)+' delivered · '+fmt(r.mean)+' mean hops · '+pct(r.success)+' success for the displayed '+(mode==='unicast'?'path':'tree')+'.</p>'+
    (r.missing.length?'<h3>Unreachable ('+r.missing.length+')</h3><p>'+r.missing.slice(0,100).map(i=>g.nodes[i].id).join(', ')+(r.missing.length>100?' …':'')+'</p>':'')+
    table(['Round','From','To','Link'],r.paths.slice(0,500).map(t=>[t.step,g.nodes[t.from].id,g.nodes[t.to].id,'<button class="text" data-inspect="e'+t.e+'">Inspect</button>']))+
    (r.paths.length>500?'<p>First 500 transmissions shown.</p>':''));
};
const lectureNumber=x=>x==null?'—':x.toLocaleString('en-US',{maximumFractionDigits:6});
function lecturePanel(a){
  const rows=[
    ['N','Vertices','Hosts + switches',a.N],
    ['R','Edges','Logical links',a.R],
    ['S','Maximum degree','max deg(v)',a.S],
    ['D','Diameter','max d(i, j)',a.D],
    ['D̄','Mean shortest distance','Σᵢ≠ⱼ d(i, j) / [N(N − 1)]',a.Ds,'D̄ averages the shortest distances between all distinct vertex pairs, including switches. The compute-only mean is shown below.'],
    ['Q','Topological traffic','2D̄ / S',a.T,'Q uses the maximum degree S. It equals the mean load per edge only for a regular graph, where every vertex has S neighbors.'],
    ['N D̄ / R','Mean load per edge','N × D̄ / actual edge count',Lab.edgeLoad(a),'Expected traversals per logical edge if every vertex sends one packet to a uniformly chosen other vertex along a shortest path. Uses the actual number of links. This structural estimate excludes bandwidth and contention.'],
    ['C','Topology cost','N × S',a.C],
    ['Cᴅ','Cost with diameter','D × N × S',a.CD],
    ['S × D','Design criterion','Minimize, then minimize |Q − 1|',a.SD]
  ];
  const note=a.N<2?'Fewer than two vertices remain. Pair metrics are undefined.':
    a.D===null?'The graph is disconnected. All-pair distances and derived metrics are undefined. See reachable pairs below.':'';
  return '<div class="card panel" id="lecture"><div class="row"><h2>Topology metrics<button type="button" class="hint" aria-label="About topology metrics" aria-description="Counts all active hosts and switches. Each working logical edge counts once. Intermittent components remain available. C and Cᴅ describe topology. Network cost estimates installed hardware separately."></button></h2><button id="lectureCSV" class="outline">Metrics CSV</button></div>'+
    (note?'<p class="warn">'+note+'</p>':'')+
    table(['Symbol','Metric','Value','Definition'],rows.map(([k,name,rule,v,help])=>['<b>'+k+'</b>'+(help?'<button class="hint" aria-label="Define '+k+'" aria-description="'+help+'"></button>':''),name,'<b>'+lectureNumber(v)+'</b>',rule]))+
    '</div>';
}
function criticalList(id,title,keys){
  const box=$(id),size=30,last=Math.max(0,Math.ceil(keys.length/size)-1);
  keys.sort((a,b)=>nameOf(a).localeCompare(nameOf(b)));
  box.innerHTML='<div class="pager"><h3>'+title+' · '+fmt(keys.length)+'</h3>'+
    (last?'<div><button aria-label="First page">«</button><button aria-label="Previous page">‹</button>'+
    '<span aria-live="polite"></span><button aria-label="Next page">›</button><button aria-label="Last page">»</button></div>':'')+
    '</div><div class="tags"></div>';
  const controls=box.querySelectorAll('.pager button');
  function show(page){
    const start=page*size;
    box.querySelector('.tags').innerHTML=keys.slice(start,start+size).map(k=>
      '<button data-inspect="'+k+'">'+nameOf(k)+'</button>').join('')||'None';
    if(!last)return;
    box.querySelector('span').textContent=fmt(start+1)+'–'+fmt(Math.min(keys.length,start+size))+' of '+fmt(keys.length);
    controls.forEach((b,i)=>{
      b.disabled=i<2?page===0:page===last;
      b.onclick=()=>show([0,page-1,page+1,last][i]);
    });
  }
  show(0);
}
function structure(){
  const m=metrics, {all,hosts,full,fabric}=m;
  html('structure',lecturePanel(m.lecture)+'<div class="card panel"><h2>Routing connectivity &amp; distance<button type="button" class="hint" aria-label="About routing distances" aria-description="Hops count working links. Only switches forward packets. Averages and diameters use reachable pairs, excluding self-pairs. Check disconnected pairs before comparing networks."></button></h2>'+
    table(['Metric','Compute pairs','All vertices'],[
      ['Active vertices',fmt(m.liveHosts),fmt(m.active)],
      ['Reachable pairs',fmt(hosts.pairs),fmt(all.pairs)],
      ['Average path length',fmt(hosts.mean),fmt(all.mean)],
      ['Diameter of reachable pairs',fmt(hosts.diameter),fmt(all.diameter)],
      ['Disconnected pairs',fmt(m.liveHosts*(m.liveHosts-1)/2-hosts.pairs),fmt(m.active*(m.active-1)/2-all.pairs)]
    ])+'<h3>Compute path distribution</h3>'+
    (hosts.pairs?bars(m.hist.map((v,i)=>v?[i+' hops',v/hosts.pairs,fmt(v)]:null).filter(Boolean)):'<p>No connected compute pairs.</p>')+
    '</div>'+
    '<div class="card panel"><h2>Failure sensitivity<button type="button" class="hint" aria-label="About failure sensitivity" aria-description="Each isolated live vertex counts as one component. A connected graph has one component and zero outside the largest. Removing a critical node or a bridge splits a connected component. Switch-only counts exclude host links. These counts use the undirected graph."></button></h2>'+table(['Metric','Value'],[
      ['Available pairs / configured pairs',pct(m.pairAvailability)],['Largest host set on one fabric component',fmt(m.largest)],
      ['Connected components · live graph',fmt(full.components)],['Components outside the largest',fmt(full.outside)],
      ['Components with 2+ vertices',fmt(full.multi)],['Isolated live compute nodes',fmt(m.isolated)],['Isolated switches',fmt(full.singletons-m.isolated)],
      ['Average vertex degree',fmt(m.avgDegree)],['Independent cycles',fmt(m.cycles)],
      ['Critical nodes · whole graph',fmt(full.cut.length)],['Bridges · whole graph',fmt(full.bridges.length)],
      ['Critical nodes · switches only',fmt(fabric.cut.length)],['Bridges · switches only',fmt(fabric.bridges.length)]
    ])+''+
    '<div id="cutList"></div><div id="bridgeList"></div></div>');
  criticalList('cutList','Critical nodes',full.cut.map(v=>'v'+v));
  criticalList('bridgeList','Bridges',full.bridges.map(([a,b])=>'e'+g.adj[a].find(i=>Lab.other(g.edges[i],a)===b)));
  $('lectureCSV').onclick=()=>{
    const data={system:g.c.type,preset:scale,activeHosts:m.liveHosts,tiers:Lab.tiers(g.c),peakPorts:stock.maxPorts,edgeLoad:Lab.edgeLoad(m.lecture),...m.lecture,components:full.components,outsideLargest:full.outside,multiVertex:full.multi,isolatedHosts:m.isolated,isolatedSwitches:full.singletons-m.isolated};
    download('topology-metrics-'+g.c.type+'.csv',Object.keys(data).join(',')+'\r\n'+Object.values(data).join(',')+'\r\n','text/csv');
  };
}
const modes={profile:'Failure profile',baseline:'Baseline',compute:'Compute nodes',switch:'Switches',link:'All links',global:'Global links',domain:'Whole groups',mixed:'All nodes and links',...stressNames};
html('scenario',option('all','Compare all standard scenarios')+option('baseline','Manual faults only')+
  '<optgroup label="Highest load first">'+option('paired','Compare random vs. busiest')+['busySwitch','busyLink'].map(k=>option(k,modes[k])).join('')+'</optgroup>'+
  '<optgroup label="Correlated failures">'+['rack','region','domain'].map(k=>option(k,modes[k])).join('')+'</optgroup>'+
  '<optgroup label="Independent failures">'+['compute','switch','link','randomLink','internal','global','mixed'].map(k=>option(k,modes[k])).join('')+'</optgroup>'+option('profile','Custom failure profile'));
let worker=null,runs=[],active=0;
function runLabel(r){
  const c=r.config;
  const scope=r.opts.modes.length===4?'Random vs. busiest':r.opts.modes.length>1?'All scenarios':r.opts.modes[0]==='baseline'?(Object.keys(r.manual).length?'Manual faults only':'Healthy baseline'):modes[r.opts.modes[0]];
  return title(c.type)+' · '+fmt(r.size)+ ' hosts · '+(r.opts.routeScope==='all'?'All routes':r.root+' → '+r.target)+' · '+scope+(r.opts.rates?' · '+riskText(r.opts.rates)+' · '+Recovery.labels[r.opts.recovery.rule]:r.opts.modes[0]==='baseline'?'':' · '+pct(r.opts.p))+' · '+fmt(r.opts.trials)+(r.opts.trials===1?' trial':' trials')+(r.opts.modes.length>1?' per scenario':'')+' · seed '+r.opts.seed;
}
const scenarioTitle=(a,r)=>a.mode==='baseline'&&Object.keys(r.manual).length?'Manual only':modes[a.mode];
const ci=a=>a.map(v=>pct(v)).join(' – ');
function report(){
  const r=runs[active];$('csv').disabled=!r;
  $('testResults').hidden=!r;$('runComparison').hidden=runs.length<2;
  if(!r)return;
  html('runs','<label>Saved run<select id="history">'+runs.map((a,i)=>option(i,'#'+(runs.length-i)+' · '+runLabel(a))).join('')+'</select></label>');
  $('history').value=active;$('history').onchange=()=>{active=+$('history').value;report();};
  const rows=r.rows;
  const scenarioName=a=>scenarioTitle(a,r),faultCount=Object.keys(r.manual).length;
  const average=r.opts.routeScope==='all';
  const fixedBaseline=Object.values(r.manual).every(p=>p===1);
  html('report','<p>'+(average?routeMethod(r.size,r.opts.sources):'Test route '+r.root+' → '+r.target)+' · '+faultCount+(faultCount===1?' manual fault · ':' manual faults · ')+r.config.width+(r.config.type==='J'?' links / group pair':' core groups')+'</p>'+
    '<button class="text" id="previewTrial">'+icon('graph')+'View a sampled trial on the map</button>'+
    '<h3>Mean share of reachable pairs<button type="button" class="hint" aria-label="About reachability statistics" aria-description="Reachability counts every configured pair, including failed endpoints. SE is the standard error across trials. Mean hops uses connected pairs. All connected counts trials where every pair can communicate."></button></h3>'+bars(rows.map(a=>[scenarioName(a),a.mean.pair]))+
    (average?
      table(['Scenario','Reachable pairs','Pair SE','Mean hops','Hop SE','All connected','Survivors connected'],rows.map(a=>[
        scenarioName(a),pct(a.mean.pair),pct(a.se),fmt(a.mean.routeHops),a.mean.hopSE==null?'—':a.mean.hopSE.toFixed(4),pct(a.mean.allConnected),pct(a.mean.survivors)]))+
      table(['Scenario','Live hosts','Largest host set','Mean sources evaluated'],rows.map(a=>[scenarioName(a),fmt(a.mean.alive),fmt(a.mean.largest),fmt(a.mean.sampledSources)])):
    table(['Scenario','Pair SE','Test route connected','95% interval','Source reach','All reached','Survivors connected'],rows.map(a=>[
      scenarioName(a),pct(a.se),pct(a.mean.probe),a.mode==='baseline'&&fixedBaseline?'Fixed':ci(a.ci),pct(a.mean.reach),pct(a.mean.complete),pct(a.mean.survivors)]))+
    table(['Scenario','Live hosts','Largest host set','Test route hops','Mean hops from source'],rows.map(a=>[scenarioName(a),fmt(a.mean.alive),fmt(a.mean.largest),fmt(a.mean.probeHops),fmt(a.mean.mean)]))));
  $('previewTrial').onclick=()=>previewTrial(r);
  html('comparison',table(['Run','Network','Nodes','Scenario','Outage','Pairs','Routes','Mean hops','One route connected'],runs.flatMap((r,i)=>r.rows.map(a=>[
    '#'+(runs.length-i),title(r.config.type),fmt(r.size),scenarioTitle(a,r),a.mode==='baseline'?'0% added':(r.opts.rates?riskText(r.opts.rates)+' · '+Recovery.labels[r.opts.recovery.rule]:pct(r.opts.p)),pct(a.mean.pair),r.opts.routeScope==='all'?'All pairs':r.root+' → '+r.target,fmt(a.mean.routeHops??a.mean.probeHops),r.opts.routeScope==='all'?'—':pct(a.mean.probe)]))));
}
function previewTrial(record){
  popup('Inspect a sampled trial','<p>'+runLabel(record)+'</p>'+
    '<label>Scenario<select id="trialMode">'+record.rows.map((a,i)=>option(i,scenarioTitle(a,record))).join('')+'</select></label>'+
    '<label>Trial number (1–'+record.opts.trials+')<input type="number" min="1" id="trialNum" value="1"></label>'+
    '<button class="text" id="firstLoss">Find first incomplete delivery</button><p id="trialInfo"></p>'+
    '<p>Opening a trial replaces the current network and faults. Experiment history stays available.</p>'+
    '<button class="primary wide" id="openTrial">Open on map</button>');
  const selected=()=>record.rows[+$('trialMode').value];
  const update=()=>{
    const m=selected().raw[read('trialNum')-1];
    $('openTrial').disabled=!m;
    txt('trialInfo',m?record.opts.routeScope==='all'?pct(m.pair)+' of pairs available · '+fmt(m.routeHops)+' mean hops. Map shows an example route.':'Test route '+(m.probe?'connected':'unreachable')+' · '+pct(m.pair)+' of pairs available · '+pct(m.reach)+' root reach.':'Enter a valid trial number.');
  };
  $('firstLoss').onclick=()=>{
    const i=selected().raw.findIndex(m=>!(m.allConnected??m.complete));
    if(i<0){txt('trialInfo','Every trial in this scenario reached all endpoints.');return;}
    $('trialNum').value=i+1;update();
  };
  $('trialMode').onchange=$('trialNum').oninput=update;update();
  $('openTrial').onclick=()=>{
    const row=selected(),index=read('trialNum')-1;
    const net=Lab.build(record.config);
    if(row.mode==='profile'){closeDialog();loadProfile(record,row.cursors[index],index+1);return;}
    const state=trialState(net,record,row.mode,row.cursors[index]);
    const f={};
    state.nv.forEach((v,i)=>{if(v===Infinity)f['v'+i]=1;});
    state.ne.forEach((v,i)=>{if(v===Infinity)f['e'+i]=1;});
    build(record.config,record.scale,{root:net.hosts.indexOf(record.opts.root)+1,target:net.hosts.indexOf(record.opts.target)+1,mode:'unicast',faults:f,safe:false});
    closeDialog();switchPage('topology');window.scrollTo(0,0);
    notify(scenarioTitle(row,record)+' · trial '+(index+1)+' · '+Object.keys(f).length+' sampled outages');
  };
}
function csv(r){
  const fields=['alive','largest','pair','reach','complete','survivors','probe','probeHops','mean','routeHops','sampledSources','allConnected'];
  const average=r.opts.routeScope==='all';
  const header=['system','hosts','config','manual_faults','seed','root','target','mode','p','trial','profile','recovery','routeScope','sourceBudget',...fields];
  const lines=[header.join(',')];
  const quote=x=>'"'+JSON.stringify(x).replaceAll('"','""')+'"';
  const prefix=[r.config.type,r.size,quote(r.config),quote(r.manual),r.opts.seed,average?'':r.root,average?'':r.target];
  for(const a of r.rows)a.raw.forEach((v,i)=>lines.push([...prefix,a.mode,a.mode==='profile'?'':a.mode==='baseline'?0:r.opts.p,i+1,quote(r.opts.rates||{}),quote(r.opts.recovery||{}),r.opts.routeScope,average?r.opts.sources:'',...fields.map(k=>average&&['reach','complete','probe','probeHops','mean'].includes(k)?'':v[k])].join(',')));
  return lines.join('\r\n');
}
function download(name,data,type){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
$('csv').onclick=()=>download('reliability-'+runs[active].config.type+'.csv',csv(runs[active]),'text/csv');
function exportMetrics({cut,...rest}){return {...rest,criticalNodes:cut};}
function project(){
  const {tree,...route}=result;
  return {version:1,config:g.c,scale,faults,profile:{rates,drawn,enabled:$('scenario').value==='profile',seed:read('seed'),include:$('include').checked},root:g.hosts.indexOf(opt.root)+1,target:g.hosts.indexOf(opt.target)+1,mode:opt.mode,safe:opt.safe,policy:opt.policy,settings,
    prices:unitCosts,targets:costTargets,inventory:stock,costs:Lab.bill(stock,unitCosts),
    costUnits:{...normalizedBill(Lab.bill(stock,unitCosts),unitCosts),budget:inUnits(costTargets.budget),
      installedNetwork:inUnits(networkBuild().total),installedCluster:inUnits(recoveryUI.cluster.cost().total)},
    recovery:recoveryUI.cluster.value(),protection:recoveryUI.cluster.cost(),excluded:st.excluded,covered:st.covered,
    nodes:g.nodes,edges:g.edges,metrics:{...metrics,edgeLoad:Lab.edgeLoad(metrics.lecture),tiers:Lab.tiers(g.c),full:exportMetrics(metrics.full),fabric:exportMetrics(metrics.fabric)},route,performance:estimateNow,runs,comparison,
    ranking:comparison?Lab.rank(comparison.rows,unitCosts,costTargets):null};
}
$('export').onclick=()=>{
  if(page==='synthesis')return $('depthPanel').hidden?studio.save():depthUI.exportStudy();
  popup('Export & import','<p>JSON restores the model and settings. Study results stay in the file.</p>'+
    '<button class="primary wide" id="json">Download project JSON</button><button class="outline wide" id="png">Save map as PNG</button>'+
    '<button class="outline wide" id="allCSV" '+(!runs.length?'disabled':'')+'>Download all trials as CSV</button>'+
    '<h3>Open a saved model</h3><p>Opening a model replaces the current network and faults.</p><input type="file" id="load" accept=".json">');
  $('json').onclick=()=>download('topology-'+g.c.type+'.json',JSON.stringify(project()),'application/json');
  $('png').onclick=()=>{
    closeDialog();switchPage('topology');redraw();
    const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
    const c=copy.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,copy.width,copy.height);c.drawImage(canvas,0,0);
    c.scale(canvas.width/W,canvas.height/H);c.fillStyle='#14243e';c.font='600 16px Segoe UI, Arial';
    c.fillText(title(g.c.type)+' · '+mapTitle()+' · '+opt.mode,16,30);
    copy.toBlob(b=>download('topology-'+g.c.type+'.png',b,'image/png'));
  };
  $('allCSV').onclick=()=>{
    const output=[];
    runs.forEach((r,i)=>{
      const [head,...rows]=csv(r).split('\r\n');
      if(!i)output.push('run,'+head);
      for(const row of rows)output.push((runs.length-i)+','+row);
    });
    download('all-trials.csv',output.join('\r\n'),'text/csv');
  };
  $('load').onchange=async e=>{
    try{
      const d=JSON.parse(await e.target.files[0].text());
      if(d.kind==='topology-synthesis'||d.kind==='ClusterLab synthesis'){
        if(reportMode)throw Error('This file requires the full simulator. Open a cluster project instead.');
        return studio.load(d);
      }
      if(d.version!==1||!Object.hasOwn(presetNames,d.scale)||!d.faults||Object.getPrototypeOf(d.faults)!==Object.prototype)throw Error('Unknown project format.');
      build(d.config,d.scale,d);closeDialog();switchPage('topology');
    }catch(err){notify('Could not open model. '+err.message);}
  };
};

