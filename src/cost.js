// Installed capital resources are independent of today's reachability.
const systemRates={};
let unitCosts=Lab.market('J'),costTargets=Lab.criteria(),stock;
const lineNames={compute:'Compute host',leaf:'Leaf chassis',spine:'Spine chassis',core:'Core chassis',
  hostOptic:'Host optic · 400 Gb/s',twinOptic:'Switch optic · 2 × 400 Gb/s',port:'Extra charge / port',run:'Connection installation',access:'Access',
  local:'Local',global:'Global'};
const budgetFields={budget:'Budget (units)',availability:'Min pairs (%)',rate:'Min rate (Gb/s)',delay:'Max delay (µs)',ports:'Ports / switch',capacity:'Min global (%)'};
// Retain the source price ledger for exact sums and legacy project imports.
const inUnits=(n,u=unitCosts)=>n/u.compute;
const unitText=n=>n.toLocaleString('en-US',{maximumFractionDigits:Math.abs(n)<1?8:Math.abs(n)<10?4:2});
function money(n,u=unitCosts){
  if(n==null)return '—';
  const value=inUnits(n,u);
  if(value===1)return '1 unit';
  const decimals=Math.abs(value)>=10?2:Math.abs(value)>=.01?4:8;
  return value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:decimals})+' units';
}
function normalizedBill(b,u){
  const norm=values=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,inUnits(v,u)]));
  return {basis:'shared reference node',sourcePrice:u.compute,network:inUnits(b.network,u),total:inUnits(b.total,u),
    networkPerHost:inUnits(b.network/b.quantities.compute,u),items:norm(b.items),
    rates:norm(Object.fromEntries(Object.entries(u).filter(([k])=>k!=='lengths')))};
}
const relativePrice=(n,u)=>Number(inUnits(n,u).toFixed(10));
const pairsPerUnit=v=>v==null?null:v*unitCosts.compute/1000;
const convertedTargets=(u,t=costTargets)=>Lab.criteria({...t,budget:inUnits(t.budget)*u.compute});
const plus=n=>(n>0?'+':'')+fmt(n);
const resourceNames={network:'Network',total:'Entire cluster'};
function networkBuild(){
  const bill=Lab.bill(stock,unitCosts);
  return Recovery.provision({vertices:bill.switches,links:bill.connections},recoveryUI.cluster.value());
}
function costBadge(){
  $('priceBadge')?.remove();
  const cost=networkBuild();
  const b=document.createElement(reportMode?'div':'button');
  b.id='priceBadge';b.className='stat';
  b.title='1 unit = 1 shared reference node. Includes switches, optics, ports, cables and installation'+(cost.extra?' with network replicas':'')+'. Excludes compute hosts.';
  b.innerHTML='<span>'+icon('layers')+'Network cost</span><b>'+money(cost.total)+'</b>';
  if(!reportMode)b.onclick=()=>switchPage('upgrades');
  $('stats').appendChild(b);
}
function drawCriteria(){
  html('budgetInputs','<h3>Cost and service limits<button type="button" class="hint" aria-label="About cost and service limits" aria-description="Zero disables a limit. Min pairs is average pair availability. Min global is the share of current global capacity to retain. The capacity shortcuts set 95% pairs, 400 Gb/s, 10 µs and 64 ports."></button></h3>'+
    '<label>Optimize<select id="objective">'+option('min','Lowest qualifying cost')+option('value','Most reachable pairs per unit')+option('lecture','Lowest S × D')+'</select></label>'+
    '<label>Cost basis<select id="costScope">'+option('network','Network only')+option('total','Entire cluster')+'</select></label>'+
    '<div class="grid2">'+Object.entries(budgetFields).map(([k,v])=>field('goal_'+k,v,k==='budget'?relativePrice(costTargets[k],unitCosts):costTargets[k])).join('')+'</div>'+
    '<div class="quick"><button class="text" id="balanced">Half capacity</button><button class="text" id="preserve">Full capacity</button></div>'+
    '<button class="outline wide" id="applyBudget">Update ranking</button>');
  $('objective').value=costTargets.objective;$('costScope').value=costTargets.scope;
  function setStudyFloor(capacity){
    for(const [k,v] of Object.entries({availability:95,rate:400,delay:10,ports:64,capacity}))$('goal_'+k).value=v;
    $('applyBudget').click();
  }
  $('balanced').onclick=()=>setStudyFloor(50);
  $('preserve').onclick=()=>setStudyFloor(100);
  $('applyBudget').onclick=()=>{if(applyCriteria()){renderDesigns();if(!comparison)notify('Limits saved. Compare designs to rank them.');}};
}
function applyCriteria(){
  try{
    const values={objective:$('objective').value,scope:$('costScope').value};
    for(const k in budgetFields)values[k]=read('goal_'+k);
    values.budget=Math.round(values.budget*unitCosts.compute*100)/100;
    costTargets=Lab.criteria(values);
    return true;
  }catch(e){notify(e.message);return false;}
}
function billLines(inv,unit,edit=false){
  const a=Lab.bill(inv,unit),len=unit.lengths||Lab.lengths;
  const show=k=>edit?'<input type="number" min="0" step="any" aria-label="'+lineNames[k]+'" id="unit_'+k+'" value="'+relativePrice(unit[k],unit)+'"'+(k==='compute'?' readonly':'')+'>':unitText(inUnits(unit[k],unit));
  const hardware=Object.keys(a.quantities).filter(k=>!(k in len)&&(edit||a.quantities[k]&&unit[k]));
  const head=table(['Resource','Quantity','Units each','Cost (units)'],hardware.map(k=>[
    lineNames[k],fmt(a.quantities[k]),show(k),'<span data-line="'+k+'">'+unitText(inUnits(a.items[k],unit))+'</span>']));
  const runs=Object.keys(len).filter(k=>edit||a.quantities[k]).map(k=>[
    lineNames[k],fmt(a.quantities[k]),edit?'<select id="metres_'+k+'" aria-label="'+k+' length in metres">'+Object.keys(Lab.fibre).map(n=>'<option '+(+n===len[k]?'selected':'')+' value="'+n+'">'+n+'</option>').join('')+'</select>':len[k],
    '<span data-metres="'+k+'">'+fmt(a.metres[k])+'</span>',show(k),'<span data-per="'+k+'">'+unitText(inUnits(unit[k]/len[k],unit))+'</span>','<span data-line="'+k+'">'+unitText(inUnits(a.items[k],unit))+'</span>']);
  return head+'<h3>Estimated fibre · <span data-length>'+fmt(a.cableMetres)+' m</span><button type="button" class="hint" aria-label="About cable lengths" aria-description="Every started 400 Gb/s on a link uses one cable. Length is the assumed run for its class. Units per metre equal the assembly price divided by its length. Optics are separate."></button></h3>'+
    table(['Cable','Runs','m / run','Total m','Units / run','Units / m','Cost (units)'],runs);
}
function costTable(inv){return billLines(inv,unitCosts);}
function pricesDialog(){
  popup('Resource costs · 1 compute node = 1 unit','<div class="row"><button class="text" id="defaultPricing">Hardware estimates</button><button class="text" id="labPricing">Lab 3 weights</button></div>'+
    '<div class="priceSheet" id="priceSheet"></div><div class="row"><h3 id="previewPrice"></h3><button class="primary" id="applyPricing">Save and recalculate</button></div>');
  const sheet=$('priceSheet');
  let basis;
  function fill(u){basis=u;html('priceSheet',billLines(stock,u,true));preview();}
  function readPrices(){
    const raw={lengths:{}};
    for(const input of sheet.querySelectorAll('input')){
      if(!(input.valueAsNumber>=0))throw Error('Enter nonnegative unit costs.');
      const k=input.id.slice(5);
      raw[k]=k==='compute'?basis.compute:Math.round(input.valueAsNumber*basis.compute*100)/100;
    }
    for(const k in Lab.lengths)raw.lengths[k]=readLength(k);
    return Lab.priceList(raw);
  }
  function readLength(k){return Number($('metres_'+k).value);}
  function preview(){
    try{
      const u=readPrices(),b=Lab.bill(stock,u);
      for(const el of sheet.querySelectorAll('[data-line]'))el.textContent=unitText(inUnits(b.items[el.dataset.line],u));
      for(const el of sheet.querySelectorAll('[data-metres]'))el.textContent=fmt(b.metres[el.dataset.metres]);
      for(const el of sheet.querySelectorAll('[data-per]'))el.textContent=unitText(inUnits(u[el.dataset.per]/u.lengths[el.dataset.per],u));
      sheet.querySelector('[data-length]').textContent=fmt(b.cableMetres)+' m';
      txt('previewPrice',money(b.network,u)+' network · '+money(b.total,u)+' with hosts');
    }catch{txt('previewPrice','Check the unit costs');}
  }
  sheet.oninput=e=>{
    if(e.target.tagName==='SELECT'){
      const k=e.target.id.slice(7);
      $('unit_'+k).value=relativePrice(Lab.fibre[readLength(k)],basis);
    }
    preview();
  };
  fill(unitCosts);
  $('defaultPricing').onclick=()=>fill(Lab.market(g.c.type));
  $('labPricing').onclick=()=>fill(Lab.prices);
  $('applyPricing').onclick=()=>{
    try{
      const keep=$('billDetails').open;
      const next=readPrices();
      costTargets=convertedTargets(next);
      unitCosts=next;closeDialog();costBadge();recoveryUI.cluster.summary(st);renderDesigns();
      $('billDetails').open=keep;
    }catch(e){notify(e.message);}
  };
}
function priceSources(){
  const link=(url,name)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+name+' ↗</a>';
  const part=(id,name)=>link('https://www.colfaxdirect.com/store/pc/viewPrd.asp?idproduct='+id,name);
  popup('Hardware estimates · USD','<h3>Shared reference node · $'+fmt(Lab.referencePrice)+'</h3><p>One unit is the arithmetic mean of two estimated node prices. Both networks use this value for each compute node.</p><p>JUPITER · '+
    link('https://apps.fz-juelich.de/jsc/hps/jupiter/configuration.html','Four GH200 chips per node')+' · 4 × '+link('https://gatewellusa.com/ai-compute/p/nvidia-gh200-grace-hopper-server','$40,150 single-GH200 server')+' = $160,600. Scaling four servers can overstate shared chassis costs.</p><p>MareNostrum ACC · '+
    link('https://res2.bsc.es/en/about-res/nodes/marenostrum-5-bsc','Four Hopper GPUs per node')+' · ½ × '+link('https://gatewellusa.com/ai-compute/p/nvidia-hgx-h100-8gpu','$276,500 eight-H100 server')+' = $138,250. This scales the GPU count and approximates CPU and memory costs.</p>'+
    '<p>Public starting prices are comparison points. Actual contracts, discounts and rack layouts are unknown. Power, cooling, taxes and installation labor are excluded by default.</p>'+
    '<h3>Network · Colfax Direct</h3><p>'+part(4163,'QM9700')+' · $34,555 per switch, 64 × 400 Gb/s. Larger custom switches use the same unit price as a placeholder. Port charges default to zero.</p><p>'+
    link('https://www.colfaxdirect.com/store/pc/viewPrd.asp?idcategory=25&idproduct=4271','Single-port optic')+' · $1,535 per host-side 400 Gb/s channel. '+part(4272,'Twin-port optic')+' · $2,125 for each pair of switch channels, rounded up on each switch. The model represents host access in 400 Gb/s equivalents.</p>'+
    '<h3>Fibre · MFP7E10 assemblies</h3><p>'+Object.entries(Lab.fibre).map(([n,usd],i)=>part([4220,4223,4227,4230][i],n+' m · $'+usd)).join(' &nbsp; ')+'</p><p>Assume 3 m for access, 10 m within groups and 30 m between groups or up to the core. Selecting a length loads its listed price. You can override it in Edit costs. The original normalized study is available under Lab 3 weights.</p>');
}
function billCSV(){
  const a=Lab.bill(stock,unitCosts),len=unitCosts.lengths||Lab.lengths;
  const rows=Object.entries(a.quantities).map(([k,q])=>[lineNames[k],q,relativePrice(unitCosts[k],unitCosts),inUnits(a.items[k]),len[k]??'',a.metres[k]??'',len[k]?inUnits(unitCosts[k]/len[k]):'']);
  const csv=[['Resource','Quantity','Units each','Cost units','Metres per run','Total metres','Units per metre'],...rows,['Total fibre','','','','',a.cableMetres,''],['Network subtotal','','',inUnits(a.network),'','',''],['Cluster total','','',inUnits(a.total),'','','']];
  download('resources-'+g.c.type+'.csv',csv.map(r=>r.join(',')).join('\r\n'),'text/csv');
}
function pricePanel(){
  const a=Lab.bill(stock,unitCosts),inv=stock.quantities;
  const optics=a.items.port+(a.items.hostOptic||0)+(a.items.twinOptic||0);
  const mix=[['Switches',a.switches],['Optics & ports',optics],['Cables & labor',Math.round((a.connections-optics)*100)/100]];
  const listed='hostOptic' in unitCosts,base=listed?Lab.market(g.c.type):Lab.prices;
  const changed=Object.keys(a.items).some(k=>unitCosts[k]!==base[k])||Object.keys(Lab.lengths).some(k=>(unitCosts.lengths??Lab.lengths)[k]!==Lab.lengths[k]);
  const tag=changed?'Custom prices':listed?'Hardware estimates':'Lab 3 weights';
  const reference=['efficient','fullDual'].includes(scale)?Lab.bill(Lab.inventory(Lab.build(Lab.presets[g.c.type].reference)),unitCosts):null;
  const referenceNote=['efficient','fullDual'].includes(scale)?'<p>Compared with Reference at the same host count · network cost '+money(a.network-reference.network)+' · '+(scale==='fullDual'?'100%':'50%')+' of reference global capacity. Recalculate for your own prices and limits.</p>':'';
  const group=mix.map(([label,v],i)=>'<span><i class="cat'+i+'"></i>'+label+' <b>'+unitText(inUnits(v))+'</b></span>').join('');
  return '<div class="card panel"><div class="row"><h2>Installed resources · 1 compute node = 1 unit<button type="button" class="hint" aria-label="About installed resources" aria-description="Both systems use the same reference price per node. Estimates include installed hardware, even during faults. Open the pricing sources for server assumptions, optics and fibre lengths."></button></h2><div class="actions"><button class="text" id="priceSources">'+tag+' · sources</button><button class="text" id="billCSV">Bill CSV</button><button id="editPrices" class="outline">Edit costs</button></div></div>'+
    '<div class="measures">'+tile('Network cost',money(a.network),'Switches + connections')+tile('Network per host',money(a.network/inv.compute),'Network ÷ installed hosts')+
    tile('Fibre length',fmt(a.cableMetres)+' m','All cable runs')+tile('Peak ports',fmt(stock.maxPorts),'400 Gb/s units per switch')+'</div>'+referenceNote+
    '<div class="priceBar">'+mix.map(([,v],i)=>'<i class="cat'+i+'" style="width:'+(a.network?v/a.network*100:0)+'%"></i>').join('')+'</div><div class="costKey">'+group+'</div>'+
    '<details id="billDetails"><summary>Bill of resources · '+fmt(inv.run)+' connections · '+fmt(inv.port)+' port ends · '+fmt(a.cableMetres)+' m fibre</summary>'+
    '<h3>'+money(a.network)+' network · '+money(a.total)+' including compute hosts</h3>'+costTable(stock)+'</details></div>';
}
function costReport(){
  const {args,rows}=comparison,t=costTargets;
  const {results,winner,eligible}=Lab.rank(rows,unitCosts,t);
  const baseline=results[0],base=baseline.cost;
  const scope=resourceNames[t.scope];
  const academic=t.objective==='lecture';
  let out='<div class="card panel"><div class="row"><h2>'+scope+' · '+(academic?'lowest S × D':t.objective==='min'?'minimum cost':'best value')+'</h2><button class="outline" id="saveStudy">Study CSV</button></div>'+
    '<p>'+modes[args.mode]+' · '+pct(args.p)+' outage · '+fmt(args.trials)+' trials · seed '+args.seed+' · '+eligible+' of '+results.length+' qualify</p>';
  if(winner){
    const savings=base-winner.cost;
    out+='<div class="choice"><div><span>Best qualifying design tested</span><h2 id="winnerLabel">'+winner.label+'</h2><p>'+money(winner.cost)+' · '+
      (savings>0?'saves '+money(savings)+' ('+pct(savings/base)+')':savings<0?'adds '+money(-savings):'same cost as current')+
      ' · '+pct(winner.pair)+' reachable pairs</p></div>'+
      (winner.index?'<button class="primary" id="buildBest" data-design="'+winner.index+'">Build winner '+icon('arrow')+'</button>':'<span class="good">Already active</span>')+'</div>';
    if(t.budget)out+='<p>Budget remaining after build · '+money(t.budget-winner.cost)+'</p>';
    if(academic)out+='<p id="lectureWinner">S × D = '+winner.lecture.SD+' · Q = '+lectureNumber(winner.lecture.T)+' · |Q − 1| = '+lectureNumber(Math.abs(winner.lecture.T-1))+'</p>';
    const capacity=baseline.capacity?winner.capacity/baseline.capacity:null;
    out+='<div class="measures">'+tile('Mean pair gain',plus(winner.delta*100)+' pp','Paired SE '+(winner.deltaSE==null?'—':fmt(winner.deltaSE*100)+' pp'))+
      tile('Global capacity',capacity===null?'—':pct(capacity),fmt(winner.capacity/1000)+' Tb/s installed')+
      tile('Healthy probe',rateText(winner.rate),duration(winner.latency)+' delay')+
      tile('Pairs / unit',winner.value===null?'—':fmt(pairsPerUnit(winner.value)),scope+' basis')+'</div>';
  }else{
    const affordable=results.filter(a=>a.fail.length===1&&a.fail[0]==='budget').sort((a,b)=>a.cost-b.cost)[0];
    out+='<p id="noWinner" class="warn">No tested design qualifies. '+(affordable?'The lowest budget meeting all other limits is '+money(affordable.cost)+' for '+affordable.label+'.':'Review the failed limits below.')+'</p>';
  }
  out+='<p>Limits · '+(t.budget?money(t.budget):'open budget')+' · '+fmt(t.availability)+'% pairs · '+(t.rate?rateText(t.rate):'any rate')+' · '+(t.delay?duration(t.delay):'any delay')+' · '+(t.ports?t.ports+' ports':'unlimited ports')+' · '+fmt(t.capacity)+'% global capacity</p>';
  const order=results.slice().sort((a,b)=>a.cost-b.cost||b.pair-a.pair);
  out+='<h3>Cost and availability<button type="button" class="hint" aria-label="About cost and availability" aria-description="Bars compare each cost to the most expensive design. A frontier design has no cheaper qualifying option with equal or better availability. Select a name for the bill. Pairs per unit divides expected reachable pairs by cost in compute node units."></button></h3>'+
    table(['Design','Cost (units)','Pairs','Pairs / unit','Ports','Qualification'],order.map(a=>[
      '<button class="text" data-plan="'+a.index+'">'+a.label+'</button>',
      '<span class="costCell"><i style="width:'+100*a.cost/Math.max(1,...order.map(v=>v.cost))+'%"></i><b>'+unitText(inUnits(a.cost))+'</b></span>',
      pct(a.pair),a.value===null?'—':fmt(pairsPerUnit(a.value)),a.inventory.maxPorts,
      a.fail.length?'<span class="reason">'+a.fail.join(', ')+'</span>':a===winner?'<span class="good">Picked</span>':a.frontier?'<span class="chip">Frontier</span>':'Meets limits'
    ]))+
    '<details id="lectureComparison"'+(academic?' open':'')+'><summary>Topology metrics by design</summary>'+
    '<p>Healthy graph · C = N × S · Cᴅ = D × N × S</p>'+
    table(['Design','N','R','S','D','D̄','Q','C','Cᴅ','S × D'],results.map(a=>{
      const v=a.lecture;
      return [a===winner?'<b class="good">✓ '+a.label+'</b>':a.label,...[v.N,v.R,v.S,v.D,v.Ds,v.T,v.C,v.CD,v.SD].map(lectureNumber)];
    }))+'</details>'+
    '<details><summary>Availability and hardware tradeoffs</summary>'+
    table(['Design','Pair Δ (pp)','Δ SE (pp)','Probe','All reached','Links','Switches'],results.map(a=>[a.label,fmt(a.delta*100),a.deltaSE===null?'—':fmt(a.deltaSE*100),pct(a.probe),pct(a.complete),fmt(a.links),fmt(a.switches)]))+
    '<p>Δ is the change in percentage points from the current design. SE is the paired standard error. Small changes may be sampling noise. Availability limits use the observed mean.</p>'+
    '<h3>Healthy probe '+args.root+' → '+args.target+'</h3><p>'+policyNames[args.policy]+' · '+fmt(args.settings.kib)+' KiB · '+fmt(args.settings.load)+'% background load</p>'+
    table(['Design','Global links','Sum (Tb/s)','Hops','Ceiling','Delay'],results.map(a=>[a.label,fmt(a.external),fmt(a.capacity/1000),a.hops,rateText(a.rate),duration(a.latency)]))+
    '<p>Global capacity sums each provisioned inter-group or core link once. Rate and delay limits concern the selected healthy probe. Actual traffic and outage rates may differ.</p></details></div>';
  return out;
}
function studyCSV(){
  const {args,rows}=comparison;
  const {winner,results}=Lab.rank(rows,unitCosts,costTargets);
  const prefix=(obj,key)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[key+k,v]));
  const data=results.map(({config,inventory,costs,fail,lecture,...a})=>({...a,...config,...prefix(lecture,'topology_'),
    dual:!!config.dual,ratio:config.type==='M'?config.ratio??2:'',trunk:config.type==='J'?config.trunk??1:'',
    ...prefix(costs.quantities,'qty_'),...prefix(Object.fromEntries(Object.entries(unitCosts).filter(([k])=>k!=='lengths')),'unit_'),...prefix(unitCosts.lengths||Lab.lengths,'runMetres_'),...prefix(costs.metres,'metres_'),cableMetres:costs.cableMetres,...prefix(costs.items,'line_'),
    costUnits:inUnits(a.cost),pairsPerUnit:pairsPerUnit(a.value),totalUnits:inUnits(costs.total),networkUnits:inUnits(costs.network),budgetUnits:inUnits(costTargets.budget),totalUSD:costs.total,networkUSD:costs.network,perHostUSD:costs.perHost,peakPorts:inventory.maxPorts,
    ...prefix({...costTargets,objective:costTargets.objective==='lecture'?'min_SD':costTargets.objective},'target_'),eligible:!fail.length,rejected:fail.join(' / '),picked:a.index===winner?.index,
    mode:args.mode,p:args.p,seed:args.seed,trials:args.trials,root:args.root,target:args.target,policy:args.policy,kib:args.settings.kib,load:args.settings.load,hop:args.settings.hop,remote:args.settings.remote}));
  const keys=[...new Set(data.flatMap(Object.keys))];
  download('designs.csv',[keys.join(','),...data.map(a=>keys.map(k=>a[k]??'').join(','))].join('\r\n'),'text/csv');
}
function renderDesigns(){
  const plans=comparison?.rows??Lab.designs(g.c,$('designSet').value==='expanded'),J=g.c.type==='J';
  const protectedBuild=networkBuild();
  let out=(protectedBuild.extra?'<div class="card panel"><h2>Network with fault protection · '+money(protectedBuild.total)+'</h2><p>Replica surcharge · '+money(protectedBuild.extra)+'. The bill, design search and CSV below use the base hardware. Compare recovery policies to include replicas.</p></div>':'')+pricePanel();
  if(comparison)out+=costReport();
  else out+='<div class="card panel"><h2>Optimize cost<button type="button" class="hint" aria-label="About optimization" aria-description="Only designs that meet all limits qualify. Lowest S × D breaks ties by traffic closest to 1, then by lower installed cost."></button></h2><p>'+plans.length+' designs · '+fmt(g.hosts.length)+' hosts each</p>'+
    '<button class="primary wide" id="startStudy">Compare designs</button></div>';
  out+='<div class="card panel"><h2>Design options<button type="button" class="hint" aria-label="About design options" aria-description="Dual attachment splits 800 Gb/s over two leaves. A narrower backbone reduces capacity. Consolidating switches can increase port demand on each remaining switch. Building clears faults and comparison results."></button></h2>'+
    table(['Configuration','Access (Gb/s)','Spines / group',J?'Rails / pair':'Core groups',J?'Trunk rate':'Cores / group · ratio',''],plans.map(({label,config:c},i)=>[label,c.dual?'2 × 400':'1 × 800',c.spines,c.width,J?rateText((c.trunk||1)*400):c.perCore+' · '+(c.ratio||2)+':1',i?'<button data-design="'+i+'" class="text">Build →</button>':'Active']))+
    '</div>';
  html('upgrades',out);$('priceSources').onclick=priceSources;$('editPrices').onclick=pricesDialog;$('billCSV').onclick=billCSV;
  if($('startStudy')){$('startStudy').onclick=()=>$('study').click();$('startStudy').disabled=!!comparing;}
  if($('saveStudy'))$('saveStudy').onclick=studyCSV;
  $('upgrades').querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{
    const plan=plans[+b.dataset.plan],total=Lab.bill(plan.inventory,unitCosts);
    popup(plan.label,'<p>'+money(total.network)+' network · '+money(total.total)+' with hosts · '+plan.inventory.maxPorts+' peak port units</p>'+costTable(plan.inventory));
  });
  $('upgrades').querySelectorAll('[data-design]').forEach(b=>b.onclick=()=>{
    if(comparing)return;
    const c=plans[+b.dataset.design].config;
    const saved={root:g.hosts.indexOf(opt.root)+1,target:g.hosts.indexOf(opt.target)+1,mode:opt.mode,policy:opt.policy};
    build(c,'custom',saved);switchPage('topology');window.scrollTo(0,0);
  });
}
