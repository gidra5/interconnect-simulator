"use strict";
const $=id=>document.getElementById(id);
const pages=new Set(Array.from(document.querySelectorAll('nav [data-page]'),b=>b.dataset.page));
const reportMode=!pages.has('performance');
if(reportMode){
  $('openDepth').hidden=true;
  $('routeSettings').hidden=false;
  $('routeSettings').append($('params'));
  $('params').hidden=false;
}
const icons={
 pause:'M8 5v14m8-14v14',gauge:'M3 18a10 10 0 1 1 18 0H3zM12 14l5-6M12 14h.1',upgrade:'M4 17 10 11 14 15 21 6M14 6h7v7',
 graph:'M12 3l8 4v10l-8 4-8-4V7z M4 7l8 5 8-5M12 12v9',
 layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
 chart:'M3 3v18h18M8 16v-5m5 5V5m5 11V8',
 book:'M12 6C8 3 5 4 2 5v14c4-1 6-2 10 1 4-3 6-2 10-1V5c-4-1-6-2-10 1v14',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
 cpu:'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 route:'M5 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5M19 22a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5M8 4.5h8a3.75 3.75 0 0 1 0 7.5H8a3.75 3.75 0 0 0 0 7.5h8',
 fault:'M13 2 4 14h7l-1 8 10-13h-8z',
 swap:'M3 8h17l-4-4M21 16H4l4 4',
 play:'M6 4v16l13-8z',plus:'M12 5v14M5 12h14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
 info:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M12 11v5m0-9v.1',
 fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 9h6v6H9z',
 expand:'M4 10V4h6m4 0h6v6m0 4v6h-6M4 14v6h6M4 4l6 6m10 10-6-6',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
 link:'M9 15l6-6M10 7l2-2a5 5 0 0 1 7 7l-2 2m-3 3-2 2a5 5 0 0 1-7-7l2-2',
 arrow:'M3 12h18m-6-6 6 6-6 6',
 switch:'M3 5h18v6H3zM3 14h18v6H3zM6 8h2m-2 9h2'
};
function icon(id){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';}
document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
const title=t=>t==='J'?'JUPITER Booster':'MareNostrum 5 ACC';
const fmt=n=>n==null?'—':n.toLocaleString('en-US',{maximumFractionDigits:2});
const pct=n=>n==null?'—':n>0&&n<.00005?'≤0.01%':n<1&&n>.99995?'≥99.99%':fmt(100*n)+'%';
const presetNames={demo:'Demo · 72 hosts',reference:'Reference system',efficient:'Cost study · half global capacity',fullDual:'Cost study · full global capacity',small:'Tutorial · 18 hosts',sparse:'Sparse fabric · 72 hosts',protected:'Dual attachment · 72 hosts',campus:'Campus · 1,024 hosts',large:'Large · 8,192 hosts',custom:'Custom dimensions'};
const policyNames={safe:'Most reliable',short:'Fewest hops',delay:'Lowest transfer delay',wide:'Widest path',bounded:'Meet rate & delay'};
let settings=Lab.workload({overrides:{}}),estimateNow;
const read=id=>$(id).valueAsNumber;
const html=(id,v)=>$(id).innerHTML=v;
const txt=(id,v)=>$(id).textContent=v;
const buttons=(id,value)=>$(id).querySelectorAll('button').forEach(b=>{b.classList.toggle('active',b.value===value);b.setAttribute('aria-pressed',b.value===value);});
const option=(id,text)=>'<option value="'+id+'">'+text+'</option>';
const kv=(k,v)=>'<div><b>'+v+'</b> '+k+'</div>';
function table(head,rows){
  return '<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
function bars(data){
  return data.map(([label,value,display])=>'<div class="chartrow"><span>'+label+'</span><div class="track"><span style="width:'+value*100+'%"></span></div><b>'+(display||pct(value))+'</b></div>').join('');
}
function popup(title,body){
  returnMap?.();
  txt('dialogTitle',title);html('body',body);
  if(!$('dialog').open)$('dialog').showModal();
  $('dialog').scrollTop=0;
}
function closeDialog(){returnMap?.();$('dialog').close();}
$('close').onclick=closeDialog;
function mobileControls(open){
  document.querySelector('aside').classList.toggle('opened',open);
  txt('mobileControls',open?'Hide controls ↑':'Show controls ↓');
  $('mobileControls').setAttribute('aria-expanded',open);
}
$('mobileControls').onclick=()=>mobileControls(!document.querySelector('aside').classList.contains('opened'));
let timer;
function notify(msg){
  if($('dialog').open){
    let el=$('error');if(!el){el=document.createElement('p');el.id='error';el.className='bad';$('body').append(el);}
    el.textContent=msg;el.scrollIntoView({block:'nearest'});return;
  }
  clearTimeout(timer);txt('toast',msg);$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,4000);
}
let g,st,opt,result,metrics,scale='demo',faults={},page='topology',mode='unicast';
const members=i=>g.groups[i]?.members||g.cores[i-g.groups.length];
function nameOf(k){
  const i=+k.slice(1);
  return k[0]==='v'?g.nodes[i].id:k[0]==='e'?g.edges[i].id:g.groups[i]?.id||'Core group '+(i-g.groups.length+1);
}
function describe(k){
  const i=+k.slice(1);
  const info=k[0]==='v'?g.nodes[i].kind:k[0]==='e'?g.edges[i].kind+' · '+fmt(g.edges[i].gbps)+' Gb/s':members(i).length+' vertices';
  return nameOf(k)+' · '+info+(faults[k]?' · '+pct(faults[k])+' outage':'');
}
function fields(c){
  const J=c.type==='J';
  $('keepPattern').hidden=!c.synthesis;$('keepSynth').checked=!!c.synthesis;
  for(const id of ['groups','leaves','spines','hosts','width','spare','perCore'])$(id).value=c[id]??1;
  $('extra').checked=!!c.extra;$('dual').checked=!!c.dual;
  $('bank').value=c.bank??4;$('radix').value=c.radix??Math.max(64,stock.maxPorts);
  fillDepth(c,Lab.tiers(c));
  $('trunk').value=c.trunk??1;$('ratio').value=c.ratio??2;
  $('trunkLabel').hidden=!J;$('ratioLabel').hidden=J;
  $('perCoreLabel').hidden=J;$('auxLabel').hidden=!J;
  txt('groupLabel',J?'Booster groups':'ACC islands');txt('widthLabel',J?'Links / group pair':'Core groups');
  estimate();
}
function custom(){
  const c={type:$('system').value};
  if($('keepSynth').checked&&g?.c.synthesis)c.synthesis=g.c.synthesis;
  for(const id of ['groups','leaves','spines','hosts','width','spare'])c[id]=read(id);
  c.dual=$('dual').checked;
  c.depth=+$('depth').value;c.radix=read('radix');c.bank=c.depth>Lab.baseDepth(c)?read('bank'):4;
  if(c.type==='J'){c.extra=$('extra').checked;c.trunk=+$('trunk').value;}else{c.perCore=read('perCore');c.ratio=+$('ratio').value;}
  return c;
}
function fillDepth(c,n){
  if(!Number.isInteger(c.leaves)||c.leaves<1||c.leaves>24)return;
  const first=Lab.baseDepth(c),last=Lab.maxDepth(c);
  html('depth',Array.from({length:last-first+1},(_,i)=>option(first+i,(first+i)+(i?' · custom':' · native'))).join(''));
  $('depth').value=Math.min(last,n);
}
function estimate(e){
  if(e?.target.id==='leaves')fillDepth(custom(),+$('depth').value);
  const c=custom();
  $('bankLabel').hidden=c.depth===Lab.baseDepth(c);
  const n=c.groups*c.leaves*c.hosts-c.spare;
  txt('estimate','Preview · '+fmt(n)+' hosts · '+(c.depth*2-(c.type==='J'?1:0))+' hops across '+(c.type==='J'?'groups':'islands'));
  if(c.groups<2||c.synthesis)txt('estimate','Preview · '+fmt(n)+' hosts');
}
$('settings').oninput=estimate;
function build(c,s,loaded){
  const fresh=Lab.build(c), f=loaded?.faults||{}, state=Lab.state(fresh,f);
  const centerID=fresh.hosts.indexOf(fresh.groups[Math.floor(c.groups/2)].hosts[0])+1;
  const root=loaded?.root??1,target=loaded?.target??(centerID>1?centerID:fresh.hosts.length);
  if(!Number.isInteger(root)||!Number.isInteger(target)||fresh.hosts[root-1]===undefined||fresh.hosts[target-1]===undefined||root===target)throw Error('Invalid endpoints.');
  if(loaded&&!['broadcast','unicast','gather'].includes(loaded.mode))throw Error('Invalid routing mode.');
  const incomingPricing=Lab.priceList(loaded?.prices??(g?.c.type===c.type?unitCosts:(systemRates[c.type]??Lab.market(c.type))));
  // Upgrade older hardware profiles while preserving component prices and source budgets.
  if(loaded?.prices && 'hostOptic' in incomingPricing && Object.values(Lab.nodeEstimates).includes(incomingPricing.compute)){
    incomingPricing.compute=Lab.referencePrice;
  }
  const profile=configProfile(loaded);
  const protection=Recovery.config(loaded?.recovery??(!loaded&&profile.enabled?recoveryUI.cluster.value():undefined));
  if(reportMode&&(!Outages.rules.includes(protection.rule)||protection.hit>2))throw Error('This project uses an extended recovery policy. Open it in the full build.');
  if(!incomingPricing.compute)throw Error('A positive compute price is required to express costs in node units.');
  const incomingTargets=loaded?.targets?Lab.criteria(loaded.targets):convertedTargets(incomingPricing);
  settings=Lab.workload(loaded?.settings||{...settings,overrides:{}},fresh);
  if(loaded?.policy&&!Lab.policies.includes(loaded.policy))throw Error('Invalid policy.');
  if(g)systemRates[g.c.type]=unitCosts;
  g=fresh;st=state;faults=f;scale=s;
  rates=profile.rates;drawn=profile.drawn;
  if(profile.enabled)$('scenario').value='profile';else if($('scenario').value==='profile')$('scenario').value='all';
  if(profile.seed!=null)$('seed').value=profile.seed;
  if(typeof profile.include==='boolean')$('include').checked=profile.include;
  recoveryUI.cluster.reset(protection);
  unitCosts=incomingPricing;costTargets=incomingTargets;stock=Lab.inventory(g);
  focusOnly=false;$('focus').setAttribute('aria-pressed','false');$('focus').title='Show only the route';
  clearComparison();syncInputs();
  html('preset',Object.entries(presetNames).map(([k,v])=>option(k,k==='reference'?'Reference · '+(c.type==='J'?'5,884':'1,120')+' hosts':v)).join(''));
  $('preset').value=s;
  mode=loaded?.mode??'unicast';
  $('system').value=c.type;buttons('scale',s==='custom'||s==='demo'||s==='reference'?s:'');fields(c);$('settings').hidden=s!=='custom';
  for(const id of ['root','probeRoot','target','probeTarget']){
    $(id).value=id.toLowerCase().includes('root')?root:target;
    $(id).max=g.hosts.length;
  }
  $('policy').value=loaded?.policy??(loaded?.safe===false?'short':'safe');
  setMode();
  txt('name',title(c.type));txt('family',c.type==='J'?'Dragonfly+':'Fat-tree');
  $('summary').hidden=!c.synthesis;txt('summary','');
  if(Lab.tiers(c)>Lab.baseDepth(c))txt('family','Experimental · '+Lab.tiers(c)+' tiers');
  if(c.synthesis){
    txt('family','Custom · synthesized');
    $('summary').textContent=Synth.names[c.synthesis.base]+' + '+Synth.names[c.synthesis.overlay]+' · '+g.edges.filter(e=>e.synthesis).length+' added links';
  }
  $('scope').value='all';
  refresh(true);
}
function refresh(reset=false){
  st=profileMap(g,faults,recoveryUI.cluster.value());profileState();metrics=Lab.metrics(g,st);
  recoveryUI.cluster.summary(st);
  const m=metrics;
  html('stats',[
    ['cpu','Compute nodes',m.liveHosts,g.hosts.length],['switch','Switches',m.active-m.liveHosts,g.nodes.length-g.hosts.length],
    ['link','Logical links',m.links,g.edges.length],['route','Avg. path',m.hosts.mean],['expand','Diameter',m.hosts.diameter]
  ].map(([i,k,v,n])=>'<div class="stat" title="'+(n?'Online out of '+fmt(n):'Reachable compute pairs · hops')+'"><span>'+icon(i)+k+'</span><b>'+fmt(v)+(n&&n!==v?' <small class="muted">/ '+fmt(n)+'</small>':'')+'</b></div>').join(''));
  costBadge();
  const entries=Object.entries(faults);
  txt('faultNumber',entries.length);txt('included',entries.length);$('clear').disabled=!entries.length;
  html('faultList',entries.slice(0,60).map(([k,p])=>'<div class="fault"><button data-inspect="'+k+'">'+nameOf(k)+' · '+(p===1?'Down':pct(p))+'</button><button data-remove="'+k+'" title="Restore">'+icon('close')+'</button></div>').join(''));
  if(entries.length>60)$('faultList').insertAdjacentHTML('beforeend','<p>First 60 shown. Use Add fault to find a specific component.</p>');
  trace(false,reset);structure();
}
function setMode(){
  buttons('mode',mode);const one=mode==='unicast';
  $('toLabel').hidden=$('swap').hidden=!one;
  $('policy').querySelector('[value=bounded]').disabled=!one;
  if(!one&&$('policy').value==='bounded')$('policy').value='delay';
  txt('rootLabel',one?'Source':mode==='broadcast'?'Source · sends to all':'Destination · gathers from all');
}
function trace(play=false,reset=false){
  const root=g.hosts[read('root')-1],target=g.hosts[read('target')-1];
  const next={root,target,mode,safe:$('policy').value==='safe',policy:$('policy').value,settings};
  try{result=Lab.route(g,st,next);}catch(e){
    notify(e.message);
    if(!opt||reset)return;
    $('root').value=g.hosts.indexOf(opt.root)+1;
    $('target').value=g.hosts.indexOf(opt.target)+1;
    if(read('target')===read('root')||!read('target'))$('target').value=read('root')===1?2:1;
    return trace(false);
  }
  if(comparison&&(opt?.root!==next.root||opt?.target!==next.target||opt?.policy!==next.policy))comparison=null;
  opt=next;
  if(!target||target===root){opt.target=g.hosts[root===g.hosts[0]?1:0];$('target').value=g.hosts.indexOf(opt.target)+1;}
  $('probeRoot').value=read('root');$('probeTarget').value=read('target');
  const r=result, one=mode==='unicast', label=one?'1-to-1 route':mode==='broadcast'?'Broadcast tree':'Gather tree';
  html('routeTitle',label+' <span class="'+(r.reason?r.reached?'warn':'bad':'good')+'">'+(r.reason||'Connected')+'</span>');
  $('replay').disabled=!r.reached;
  if(one&&r.reached){
    html('path','<div class="pathline">'+r.steps.map((v,i)=>{
      const a=g.nodes[v];
      return (i?'<button class="link" title="Inspect link" data-inspect="e'+r.paths[i-1].e+'">'+icon('arrow')+'</button>':'')+
        '<button data-inspect="v'+v+'" class="'+(a.kind==='compute'?'end':'')+'"><i class="mark '+a.kind+'"></i>'+a.id+'</button>';
    }).join('')+'</div>');
  }else{
    html('path','<p>'+(one?g.nodes[root].id+' → '+g.nodes[target].id+' · '+failureHint():g.nodes[root].id+' · '+fmt(r.reached)+' of '+fmt(r.goal)+' other nodes reachable. '+(r.missing.length?'See Details for unreachable nodes.':''))+'</p>');
  }
  html('routeStats',r.reached?kv(one?'hops':'rounds',r.max)+kv('links used',fmt(r.paths.length))+kv(one?'path success':r.missing.length?'partial tree success':'tree success',pct(r.success))+kv('',policyNames[opt.policy]):'');
  estimateNow=Lab.performanceModel(g,r,opt);
  updateCost();if(page==='performance')renderPerformance();
  redraw(reset);if(play&&page==='topology')animate(false);
}
function failureHint(){
  if(result.reason==='Limits infeasible')return 'A working route exists, but none meets the rate and delay targets.';
  for(const v of [opt.root,opt.target]){
    if(!isFinite(st.nv[v]))return g.nodes[v].id+' is offline.';
    if(g.adj[v].length>1){
      if(g.adj[v].every(i=>!Number.isFinite(st.ne[i]+st.nv[Lab.other(g.edges[i],v)])))return g.nodes[v].id+' lost both access paths.';
      continue;
    }
    const e=g.adj[v][0], w=Lab.other(g.edges[e],v);
    if(!isFinite(st.nv[w]))return 'Critical node '+g.nodes[w].id+' is offline.';
    if(!isFinite(st.ne[e]))return 'Access link '+g.edges[e].id+' is down.';
  }
  return 'The endpoints are in separate components.';
}
$('system').onchange=()=>build(Lab.presets[$('system').value][scale==='custom'?'demo':scale],scale);
$('preset').onchange=()=>{const s=$('preset').value;if(s==='custom')$('scale').querySelector('[value=custom]').click();else build(Lab.presets[g.c.type][s],s);};
$('scale').onclick=e=>{
  const s=e.target.value;if(!s)return;
  if(s==='custom'){$('preset').value=s;$('settings').hidden=false;fields(g.c);buttons('scale',s);return;}
  build(Lab.presets[g.c.type][s],s);
};
$('apply').onclick=()=>{try{build(custom(),'custom');}catch(e){notify(e.message);}};
$('mode').onclick=e=>{if(e.target.value){mode=e.target.value;setMode();trace(true);}};
$('trace').onclick=()=>{trace(true);if(innerWidth<=900){mobileControls(false);window.scrollTo(0,0);}};
for(const id of ['root','target'])$(id).onkeydown=e=>{if(e.key==='Enter')$('trace').click();};
$('policy').onchange=()=>trace(true);
$('swap').onclick=()=>{const a=read('root');$('root').value=read('target');$('target').value=a;trace(true);};
$('replay').onclick=()=>animate(true);
$('clear').onclick=()=>{faults={};drawn=null;refresh();};
function switchPage(p){
  if(!pages.has(p))return;
  if(typeof worker!=='undefined'&&worker&&!['topology','reliability'].includes(p)){notify('Finish or cancel the live study first.');return;}
  if(comparing&&p!=='upgrades'){notify('Finish or cancel the design study first.');return;}
  stopPlayer();page=p;mobileControls(false);
  const synth=p==='synthesis';
  document.querySelector('aside section').hidden=synth;
  document.querySelector('article>.title').hidden=synth;
  $('stats').hidden=synth;$('synthControls').hidden=!synth;
  if(synth){studio.open();depthUI.sync();}else $('depthControls').hidden=true;
  if(p==='reliability'&&!worker)useProfile();
  document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.page===p);$(b.dataset.page).hidden=b.dataset.page!==p;});
  const live=!!worker;
  if(p!=='topology'&&!live)document.querySelector('.map').classList.remove('large');
  $('routePanel').hidden=live||!['topology','performance'].includes(p);
  $('experimentPanel').hidden=p!=='reliability'&&!live;
  $('failurePanel').hidden=live||!['topology','structure'].includes(p);
  if(!reportMode)$('params').hidden=p!=='performance';
  $('compareInputs').hidden=p!=='upgrades';
  if(live){$('topology').hidden=false;$('reliability').hidden=true;}
  if(p==='performance')renderPerformance();
  if(p==='upgrades')renderDesigns();
  $('openRecoverySweep').disabled=$('compareProtection').disabled=live;
  if(!$('topology').hidden)redraw();
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>switchPage(b.dataset.page));
