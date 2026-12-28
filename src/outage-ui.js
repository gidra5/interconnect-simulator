(()=>{
  const reference=/* OUTAGE_DATA */;
  let last;
  $('openRecoverySweep').onclick=()=>{
    const c={...g.c},policy=recoveryUI.cluster.value(),route=routeSelection();
    const cfg={root:route.root,target:route.target,prices:unitCosts};
    const inputs=[['Start (%)','Start',0],['End (%)','End',100],['Step (%)','Step',5],['Trials per point','Trials',Math.min(128,read('trials'))],['Seed','Seed',read('seed')]];
    popup('Recovery sweep','<div id="sweepLab"><div class="sweepHeader"><label>Results<select id="sweepView">'+
      option('J','JUPITER Booster · reference')+option('M','MareNostrum 5 ACC · reference')+option('last','Last custom sweep')+'</select></label>'+
      '<div id="standbyCost"></div><button class="primary" id="sweepConfigure">Set up a sweep</button></div>'+
      '<div id="sweepControls" hidden><strong>'+title(c.type)+' · '+fmt(g.hosts.length)+' hosts · '+(route.routeScope==='all'?'All routes':(g.nodes[cfg.root]?.id||'?')+' → '+(g.nodes[cfg.target]?.id||'?'))+'</strong>'+
      '<div class="sweepFields">'+inputs.map(([l,k,v])=>field('sw'+k,l,v)).join('')+
      '<label>Protect<select id="swScope">'+option('both','Nodes + links')+option('vertices','Nodes only')+option('links','Links only')+'</select></label>'+
      '<button id="sweepRun" class="primary">Run all scenarios</button></div>'+
      (Object.keys(faults).length?'<div class="sweepFields"><label><input type="checkbox" id="swManual"> Include manual faults ('+Object.keys(faults).length+')</label><label>Copies lost per manual fault<select id="swHit">'+option('1','Primary only')+option('2','Both copies')+'</select></label></div>':'')+
      '<div id="swProgress" role="status"></div></div><div id="sweepFigures"></div></div>');
    const view=$('sweepView'),panel=$('sweepControls'),run=$('sweepRun'),toggle=$('sweepConfigure');
    let task,dispose;
    $('swScope').value=policy.scope;
    if($('swManual')){$('swManual').checked=$('include').checked;$('swHit').value=Math.min(2,policy.hit);}
    view.value=c.type;view.options[2].disabled=!last;
    function show(){
      const data=view.value==='last'?last:reference.filter(s=>s.config.type===view.value);
      const metric=$('sweepMetric')?.value||(view.value==='last'&&route.routeScope==='single'?'probe':'pair');
      dispose?.();
      txt('standbyCost','Network units · Coarse / Fine '+unitText(data[0].units)+' · Active '+unitText(data[2].units));
      dispose=SweepPlot.mount($('sweepFigures'),data,Outages.csv,download,metric);
    }
    view.onchange=show;show();
    toggle.onclick=()=>{panel.hidden=!panel.hidden;toggle.textContent=panel.hidden?'Set up a sweep':'Hide setup';};
    const stop=()=>{
      task?.terminate();task=null;run.textContent='Run all scenarios';
      panel.querySelectorAll('input,select').forEach(e=>e.disabled=false);
      view.disabled=toggle.disabled=false;
    };
    run.onclick=()=>{
      if(task){stop();txt('swProgress','Sweep stopped.');return;}
      const options={...cfg,start:read('swStart'),end:read('swEnd'),step:read('swStep'),trials:read('swTrials'),seed:read('swSeed'),
        scope:$('swScope').value,manual:$('swManual')?.checked?faults:{},hit:Number($('swHit')?.value||1)};
      if(!g.hosts.includes(cfg.root)||!g.hosts.includes(cfg.target)||cfg.root===cfg.target){txt('swProgress','Choose two different hosts in Reliability.');return;}
      const job=task=runWorker('onmessage=({data})=>{try{postMessage({result:Outages.series(Lab,data.c,data.options,p=>postMessage(p))})}catch(e){postMessage({error:e.message})}}');
      run.textContent='Cancel sweep';txt('swProgress','Preparing trials…');
      panel.querySelectorAll('input,select').forEach(e=>e.disabled=true);
      view.disabled=toggle.disabled=true;
      job.onerror=e=>{if(job===task){stop();txt('swProgress',e.message);}};
      job.onmessage=({data})=>{
        if(job!==task)return;
        if(data.error){stop();txt('swProgress',data.error);return;}
        if(!data.result){txt('swProgress',Outages.scenarios[data.mode]+' · '+data.done+' / '+data.total+' points');return;}
        stop();last=data.result;view.options[2].disabled=false;view.value='last';
        txt('swProgress','Completed · '+last[0].levels.length+' levels · '+last[0].trials+' trials per point');
        show();
        if(route.routeScope==='single'){$('sweepMetric').value='probe';$('sweepMetric').onchange();}
      };
      job.postMessage({c,options});
    };
    $('dialog').addEventListener('close',()=>{stop();dispose?.();},{once:true});
  };
})();
