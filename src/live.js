// The worker yields between batches so pause, resume and cancel stay responsive.
const studySource=`
let generator,paused=false,pace,skip,handle,tick=0;
function pump(){
  if(paused)return;
  try{
    const until=performance.now()+42;
    let item;
    do{
      item=generator.next();
      if(item.done){postMessage({rows:item.value});return;}
      tick++;
    }while(performance.now()<until&&(pace==='fast'||(pace==='watch'&&tick%skip&&item.value.number!==1)));
    postMessage({sample:item.value});
    handle=setTimeout(pump,pace==='each'?460:pace==='watch'?120:0);
  }catch(e){postMessage({error:e.message});}
}
self.onmessage=({data:d})=>{
  if('pause' in d){
    paused=d.pause;clearTimeout(handle);if(!paused)pump();return;
  }
  pace=d.pace;
  skip=Math.max(1,Math.ceil(Math.ceil(d.opts.trials/Math.max(1,Math.floor(d.opts.trials/80)))*d.opts.modes.length/23));
  generator=Lab.batches(Lab.build(d.config),d.manual,d.opts);pump();
};`;
let liveModel,latest,paused=false,spark=[],studyStart;
function liveControls(){
  if(!$('toolsLive'))return;
  html('toolsLive','<button class="outline" id="inlinePause">'+(paused?'Resume':'Pause')+'</button>'+
    (paused?'<button class="outline" id="capture">Inspect sample</button>':'')+
    '<button class="text" id="inlineStop">Stop</button>');
  $('inlinePause').onclick=()=>$('pauseStudy').click();
  $('inlineStop').onclick=()=>$('run').click();
  if(paused)$('capture').onclick=()=>{
    if(latest.mode==='profile'){const {record,cursor,number}=latest;stopStudy();loadProfile(record,cursor,number);return;}
    const saved={faults:{},root:g.hosts.indexOf(opt.root)+1,target:g.hosts.indexOf(opt.target)+1,mode:'unicast',policy:'short',settings};
    st.nv.forEach((x,i)=>{if(!isFinite(x))saved.faults['v'+i]=1;});
    st.ne.forEach((x,i)=>{if(!isFinite(x))saved.faults['e'+i]=1;});
    const scope=$('scope').value;
    stopStudy();build(g.c,scale,saved);switchPage('topology');inside(scope);
    txt('expStatus','Stopped to inspect a live sample.');notify('Sample opened · original map faults replaced');
  };
}
function freezePanel(on){
  document.querySelector('aside section').inert=on;
  $(on?'liveCancel':'trialActions').append($('run'));
  $('experimentPanel').querySelectorAll('select,input').forEach(el=>el.disabled=on);
  $('pauseStudy').hidden=!on;$('export').disabled=on;
  $('detail').hidden=$('player').hidden=on;
  $('liveBox').hidden=!on;$('progress').hidden=!on;
}
function stopStudy(){
  if(!worker)return;
  worker.terminate();worker=null;
  st=liveModel.st;opt=liveModel.opt;result=liveModel.result;
  $('scope').value=liveModel.scope;
  focusOnly=liveModel.focus;$('focus').setAttribute('aria-pressed',focusOnly);
  $('stats').hidden=false;freezePanel(false);
  html('run',icon('play')+'Run connectivity test');
  switchPage('reliability');
}
function renderLive(record,a){
  if(!worker)return;
  if(latest?.mode!==a.mode)spark=[];
  latest={...a,record};
  const params=record.opts;
  $('progress').value=a.fraction;
  const total=params.trials*params.modes.length;
  const elapsed=(performance.now()-studyStart)/1000;
  txt('expStatus',fmt(a.done)+' / '+fmt(total)+' trials · '+pct(a.fraction)+' · '+fmt(elapsed)+' s elapsed');
  st=trialState(g,record,a.mode,a.cursor);
  opt={root:params.root,target:params.target,mode:'unicast',safe:false,policy:'short',settings};
  result=Lab.route(g,st,opt);
  const loss=st.nv.reduce((n,v)=>n+(v===Infinity),0),broken=st.ne.reduce((n,v)=>n+(v===Infinity),0);
  spark.push(a.trial.pair);if(spark.length>70)spark.shift();
  const lo=Math.max(0,Math.min(...spark)-.002),hi=Math.min(1,Math.max(...spark)+.002);
  const dots=spark.map((v,i)=>[i*300/Math.max(1,spark.length-1),3+30*(hi-v)/(hi-lo)].join(',')).join(' ');
  html('liveBox','<div class="row"><h3><span class="liveDot"></span>'+scenarioTitle(a,record)+' · trial '+fmt(a.number)+' / '+fmt(params.trials)+'</h3>'+
    '<span class="'+(a.trial.probe?'good':'bad')+'">'+(params.routeScope==='all'?'Map example · ':'')+record.root+' → '+record.target+' · '+(a.trial.probe?a.trial.probeHops+' hops':'Disconnected')+'</span><div id="toolsLive" class="actions"></div></div>'+
    '<div class="liveItems">'+tile('Failed vertices',fmt(loss),fmt(broken)+' failed links')+
    tile('Pairs now',pct(a.trial.pair),params.routeScope==='all'?fmt(a.trial.routeHops)+' mean hops':pct(a.trial.reach)+' root reach')+
    tile('Mean pairs',pct(a.pair),params.routeScope==='all'?'All routes':pct(a.complete)+' complete')+
    '<div><span class="sparkInfo">Pairs · '+pct(lo)+' – '+pct(hi)+'</span><svg viewBox="0 0 300 36" preserveAspectRatio="none"><path d="M0 34H300" stroke="#dbe4f0"/><polyline fill="none" stroke="#079e93" stroke-width="3" points="'+dots+'"/></svg></div></div>'+
    '<div class="track"><span style="width:'+a.fraction*100+'%"></span></div>');
  liveControls();redraw();
}
$('pauseStudy').onclick=()=>{
  if(!worker)return;
  paused=!paused;worker.postMessage({pause:paused});txt('pauseStudy',paused?'Resume':'Pause');
  $('liveBox').classList.toggle('paused',paused);liveControls();
};
$('run').onclick=()=>{
  if(worker){stopStudy();txt('expStatus','Stopped. Original network restored.');return;}
  const pace=$('pace').value;
  const opts={p:read('prob')/100,trials:read('trials'),seed:read('seed'),...routeSelection(),modes:$('scenario').value==='all'?Lab.connectivityScenarios:$('scenario').value==='paired'?Lab.pairedScenarios:[$('scenario').value],every:pace==='each'};
  if(opts.modes[0]==='profile')Object.assign(opts,{rates:{...rates},recovery:recoveryUI.cluster.value(),p:0});
  const manual=$('include').checked?{...faults}:{};
  if(opts.modes.length===1&&opts.modes[0]==='baseline')opts.p=0;
  if(opts.root===undefined||opts.target===undefined||opts.root===opts.target)return notify('Choose two different hosts for the test route.');
  if(!Number.isInteger(opts.trials)||opts.trials<1||opts.trials>10000)return notify('Enter 1 to 10,000 trials per scenario.');
  if(!Number.isInteger(opts.seed)||opts.seed<0||opts.seed>4294967295)return notify('Enter a seed from 0 to 4294967295.');
  if(!(opts.p>=0&&opts.p<=1))return notify('Enter a probability from 0 to 100%.');
  const record={config:{...g.c},scale,opts,manual,root:g.nodes[opts.root]?.id,target:g.nodes[opts.target]?.id,size:g.hosts.length};
  liveModel={st,opt,result,scope:$('scope').value,focus:focusOnly};
  latest=null;paused=false;studyStart=performance.now();
  worker=runWorker(studySource);
  $('scope').value='all';focusOnly=false;$('focus').setAttribute('aria-pressed','false');
  freezePanel(true);$('stats').hidden=true;$('liveBox').classList.remove('paused');html('liveBox','Preparing snapshots…');
  txt('pauseStudy','Pause');$('progress').value=0;txt('run','Cancel experiment');
  txt('expStatus','Sampling '+title(g.c.type)+' · '+fmt(g.hosts.length)+' nodes…');
  switchPage('reliability');redraw(true);window.scrollTo(0,0);
  worker.onmessage=({data})=>{
    if(data.sample){if(!paused||!latest)renderLive(record,data.sample);return;}
    stopStudy();
    if(data.error){txt('expStatus',data.error);notify(data.error);return;}
    runs.unshift({...record,rows:data.rows});active=0;report();
    $('testResults').scrollIntoView({block:'start'});
    txt('expStatus','Finished '+fmt(opts.trials*opts.modes.length)+' trials in '+fmt((performance.now()-studyStart)/1000)+' s including playback.');
  };
  worker.onerror=e=>{stopStudy();txt('expStatus','Experiment error. '+e.message);};
  worker.postMessage({...record,pace});
};
