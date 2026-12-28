const riskFields={compute:'Compute nodes',switch:'Switches',local:'Local + access links',global:'Global links',domain:'Whole groups'};
let rates=Recovery.profile({compute:.1}),drawn=null;
function routeSelection(){
  const routeScope=$('routeScope').value,sources=Number($('sourceCount').value);
  const average=routeScope==='all';
  return {routeScope,sources,root:average?g.hosts[0]:g.hosts[read('probeRoot')-1],
    target:average?g.hosts.at(-1):g.hosts[read('probeTarget')-1]};
}
function routeMethod(n,sources){
  return n<=Math.max(96,sources)?'Exact · all host pairs':'Weighted sample · up to '+sources+' sources per trial';
}
function riskText(p){return Object.keys(riskFields).filter(k=>p[k]).map(k=>riskFields[k]+' '+pct(p[k])).join(' · ')||'No random outages';}
function useProfile(){
  const scenario=$('scenario').value,enabled=scenario==='profile',only=scenario==='baseline';
  txt('probLabel',(scenario==='paired'||scenario.startsWith('busy'))?'Expected outage share (%)':'Chance per '+({rack:'rack',region:'region',domain:'group'}[scenario]||'component')+' (%)');
  $('prob').parentNode.hidden=enabled||only;
  $('rateInfo').hidden=!enabled;
  txt('rateInfo',riskText(rates)+' · '+Recovery.labels[recoveryUI.cluster.value().rule]);
  if(!g)return;
  const {routeScope,sources}=routeSelection(),average=routeScope==='all',size=g.hosts.length;
  $('probeFields').hidden=average;
  $('sourceBudget').hidden=!average||size<=96;
  $('routeMethod').hidden=!average;
  html('routeMethod','<strong>'+fmt(size*(size-1))+' directed host pairs</strong>'+(size<=Math.max(96,sources)?'Exact route averages':'Exact reachability · weighted path sample'));
  const entries=Object.entries(faults);
  $('manualOnly').hidden=only;
  $('useManual').hidden=!entries.length||only;
  if(only)$('include').checked=true;
  $('testFaults').hidden=!entries.length;
  html('testFaults',entries.map(([key,p])=>'<div class="fault"><button data-inspect="'+key+'">'+nameOf(key)+' · '+(p===1?'Always down':pct(p)+' chance')+'</button><button data-remove="'+key+'" aria-label="Remove fault on '+nameOf(key)+'">'+icon('close')+'</button></div>').join(''));
  $('testFaults').classList.toggle('mutedFaults',!$('include').checked);
  const kinds={compute:[g.hosts.length,'compute nodes'],switch:[g.fabric.length,'switches'],link:[g.edges.length,'links'],global:[g.external.length,'global links'],domain:[g.groups.length+g.cores.length,'groups'],mixed:[g.nodes.length+g.edges.length,'nodes and links']};
  const chance=read('prob')/100;
  let summary='';
  if(scenario==='all')summary='One baseline and eight separate tests, including rack, group and regional outages.';
  else if(scenario==='paired')summary='Compare switches and inter-switch links. Each pair of tests removes the same number, randomly or busiest first.';
  else if(scenario.startsWith('busy')){
    const switches=scenario==='busySwitch';
    summary=fmt(switches?g.fabric.length:Lab.fabricModel(g).links.length)+(switches?' switches':' local + global links')+' · Each trial draws an outage count and removes the busiest first. Ties are randomized.';
  }
  else if(scenario==='internal')summary='Switches and inter-switch links fail independently. Hosts and access cables are excluded.';
  else if(scenario==='randomLink')summary='Local and global links fail independently. Host cables are excluded.';
  else if(only)summary=!entries.length?'No faults selected. This tests the healthy network.':entries.every(([,p])=>p===1)?average&&size>Math.max(96,sources)?'Outages stay fixed. Each trial samples routes again.':'Fixed outages repeat unchanged. One trial is enough.':'Each trial uses only the probabilities on the components you picked.';
  else if(scenario==='rack'||scenario==='region'){
    const rack=scenario==='rack',total=Lab.outageDomains(g)[scenario].length;
    const unit=rack?'rack':'region';
    const group=g.c.type==='J'?'group':'island';
    const effect=rack?'A leaf switch and its primary hosts fail together.':
      'Adjacent '+group+'s fail together in pairs.'+(g.c.groups%2?' The last '+group+' forms its own region.':'');
    summary=fmt(total)+' modeled '+unit+(total===1?'':'s')+' · '+effect;
  }
  else if(kinds[scenario]){
    const [size,what]=kinds[scenario];
    summary=chance>=0&&chance<=1?'Each of '+fmt(size)+' '+what+' has a '+pct(chance)+' chance of failing per trial.':'Enter a probability between 0% and 100%.';
    if(scenario==='domain')summary+=' A failed group takes all its members offline.';
  }
  $('scenarioSummary').hidden=!summary;txt('scenarioSummary',summary);
}
function profileMap(net,manual,policy){
  return drawn?Recovery.sample(net,drawn.include?manual:{},{rates,recovery:policy},Lab.rng(drawn.cursor)):Recovery.live(net,manual,policy);
}
function profileState(){
  $('sampleTools').hidden=!drawn;
  txt('sampleInfo',drawn?'Sample '+drawn.number+' · '+riskText(rates)+(drawn.include?'':' · manual faults off'):'');
  $('clear').disabled=!drawn&&!Object.keys(faults).length;
  useProfile();
}
function trialState(net,record,mode,cursor){
  const rand=Lab.rng(cursor);
  return mode==='profile'?Recovery.sample(net,record.manual,record.opts,rand):Lab.snapshot(net,record.manual,mode,record.opts.p,rand);
}
function loadProfile(record,cursor,number){
  const {config,scale,opts,manual}=record,net=Lab.build(config);
  build(config,scale,{root:net.hosts.indexOf(opts.root)+1,target:net.hosts.indexOf(opts.target)+1,
    mode:'unicast',policy:'short',faults:manual,recovery:opts.recovery,
    profile:{rates:opts.rates,enabled:true,drawn:{cursor,number,include:true},seed:opts.seed}});
  switchPage('topology');
}
function configProfile(loaded){
  const p=loaded?.profile;
  if(!p)return {rates:loaded?Recovery.profile({compute:.1}):rates,enabled:!loaded&&$('scenario').value==='profile',drawn:null};
  const d=p.drawn;
  const seed=x=>Number.isInteger(x)&&x>=0&&x<=4294967295;
  if((p.seed!=null&&!seed(p.seed))||(d&&(!seed(d.cursor)||!Number.isSafeInteger(d.number)||d.number<1||typeof d.include!=='boolean')))throw Error('Invalid sample settings.');
  return {rates:Recovery.profile(p.rates),enabled:!!p.enabled,drawn:d||null,seed:p.seed,include:p.include};
}
function editProfile(){
  popup('Failure profile','<div class="row"><h3>Probability per trial (%)<button class="hint" aria-label="About probabilities" aria-description="Independent draws for every component and protected copy. Local includes host access. A group outage disables all its members and copies together. Manual faults add independent events. The map shows one realized draw."></button></h3></div>'+
    '<div class="grid2">'+Object.entries(riskFields).map(([k,s])=>field('risk_'+k,s,+(rates[k]*100).toFixed(8))).join('')+
    field('risk_seed','Seed',read('seed'))+'</div>'+
    '<label>Recovery policy<select id="riskRule">'+(reportMode?Outages.rules:Recovery.rules).map(k=>option(k,Recovery.labels[k])).join('')+'</select></label>'+
    '<label><input type="checkbox" id="riskManual"> Include manual faults</label>'+
    '<div class="quick"><button class="text" id="justHosts">10% hosts</button><button class="text" id="articleMix">Report settings</button><button class="text" id="noRisks">Zero all</button></div>'+
    '<div class="grid2"><button class="outline wide" id="sampleMap">Sample on map</button><button class="primary wide" id="studyProfile">Use in Reliability</button></div>');
  $('riskManual').checked=$('include').checked;
  $('riskRule').value=recoveryUI.cluster.value().rule;
  const set=values=>Object.keys(riskFields).forEach((k,i)=>$('risk_'+k).value=values[i]||0);
  $('justHosts').onclick=()=>set([10]);$('noRisks').onclick=()=>set([]);
  let reportPreset=false;
  $('articleMix').onclick=()=>{reportPreset=true;set([10,2,1,5,1]);$('risk_seed').value=42;$('riskManual').checked=false;$('riskRule').value='fine';};
  function apply(map){
    try{
      const next=Recovery.profile(Object.fromEntries(Object.keys(riskFields).map(k=>[k,read('risk_'+k)/100])));
      const seed=read('risk_seed'),include=$('riskManual').checked;
      if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('Seed must be an integer from 0 to 4294967295.');
      recoveryUI.cluster.reset({...(reportPreset?{scope:'both',hit:1}:recoveryUI.cluster.value()),rule:$('riskRule').value});
      rates=next;$('seed').value=seed;$('include').checked=include;$('scenario').value='profile';
      if(reportPreset)$('trials').value=1000;
      drawn=map?{cursor:seed,include,number:1}:null;
      closeDialog();refresh();switchPage(map?'topology':'reliability');
    }catch(e){notify(e.message);}
  }
  $('sampleMap').onclick=()=>apply(true);$('studyProfile').onclick=()=>apply(false);
}
$('profileMap').onclick=$('profileStudy').onclick=editProfile;
$('scenario').onchange=useProfile;
$('routeScope').onchange=$('sourceCount').onchange=useProfile;
for(const id of ['include','trials','prob','probeRoot','probeTarget'])$(id).addEventListener('input',useProfile);
$('pickManual').onclick=()=>chooseFault();
$('manualOnly').onclick=()=>{$('scenario').value='baseline';useProfile();if(!Object.keys(faults).length)chooseFault();};
$('sampleNext').onclick=()=>{drawn={...drawn,cursor:st.next,number:drawn.number+1};refresh();};
$('sampleEnd').onclick=()=>{drawn=null;refresh();};
