(()=>{
  const saved=[/* SWEEP_DATA */,/* STRESS_DATA */];
  const custom=[null,null];
  for(const stress of [false,true]){
  const references=saved[+stress];
  $(stress?'openStress':'openSweep').onclick=()=>{
    let previous=custom[+stress];
    const single=!stress&&$('routeScope').value==='single',sel=routeSelection();
    const manual=$('include').checked?{...faults}:{};
    const cfg={...g.c},settings={trials:read('trials'),seed:read('seed'),manual,rates:{...rates},recovery:recoveryUI.cluster.value(),single,root:sel.root,target:sel.target};
    const target=single?(g.nodes[sel.root]?.id||'?')+' → '+(g.nodes[sel.target]?.id||'?'):'All routes';
    popup(stress?'Network stress tests':'Failure probability sweep','<div id="sweepLab"><div class="sweepHeader">'+
      '<label>Results<select id="sweepView"><option value="refs">Both reference systems</option><option value="last">Last custom sweep</option></select></label>'+
      '<button class="primary" id="sweepConfigure">Set up a sweep</button></div>'+
      '<div id="sweepControls" hidden><strong>'+title(cfg.type)+' · '+fmt(g.hosts.length)+' hosts · '+target+' · '+Object.keys(manual).length+' manual faults</strong>'+
      '<div class="sweepFields">'+[['Start (%)','Start',0],['End (%)','End',100],['Step (%)','Step',5],['Trials per point','Trials',stress?Math.min(settings.trials,g.c.dual?3:g.hosts.length>1000?8:32):settings.trials],['Seed','Seed',settings.seed]].map(([label,k,value])=>'<label>'+label+'<input id="sw'+k+'" type="number" step="any" value="'+value+'"></label>').join('')+
      (stress?'<label>Retained rate (%)<input type="number" min="0.01" max="100" id="swRetained" value="10" title="Speed retained by affected local + global links in the degradation test."></label>':'<label>Topology trials<input type="number" min="0" id="swStructure" value="'+Math.min(settings.trials,g.c.dual?3:g.hosts.length>1000?8:32)+'" title="Use the first N trials for exact graph metrics. Set to 0 for connectivity and component counts only."></label>')+
      '<button class="primary" id="sweepRun">Run all scenarios</button></div>'+
      '<div id="swProgress" role="status"></div></div><div id="sweepFigures"></div></div>');
    const view=$('sweepView'),panel=$('sweepControls'),status=$('swProgress'),button=$('sweepRun');
    let task=null,dispose=null;
    function show(){
      const metric=$('sweepMetric')?.value;
      const initial=Object.hasOwn(componentMetrics,metric)?metric:stress?'overview-internal':undefined;
      if(dispose)dispose();
      dispose=SweepPlot.mount($('sweepFigures'),view.value==='last'?[previous]:references,stress?stressCsv:sweepCsv,download,initial);
    }
    view.options[1].disabled=!previous;
    view.onchange=show;show();
    $('sweepConfigure').onclick=()=>{
      panel.hidden=!panel.hidden;
      txt('sweepConfigure',panel.hidden?'Set up a sweep':'Hide setup');
    };
    function stop(){
      task?.terminate();task=null;
      button.textContent='Run all scenarios';
      panel.querySelectorAll('input').forEach(el=>el.disabled=false);
      $('sweepConfigure').disabled=false;
    }
    button.onclick=()=>{
      if(task){stop();status.textContent='Sweep stopped.';return;}
      const options={...settings,start:read('swStart'),end:read('swEnd'),step:read('swStep'),trials:read('swTrials'),seed:read('swSeed')};
      const count=stress?0:read('swStructure');
      if(!Number.isInteger(count)||count<0){status.textContent='Enter a nonnegative number of topology trials.';return;}
      options.structureTrials=Math.min(count,options.trials);
      if(stress)options.retained=read('swRetained');
      else if(Number.isInteger(options.structureTrials))$('swStructure').value=options.structureTrials;
      task=runWorker('self.onmessage=({data})=>{try{const result='+(stress?'stressSweep':'probabilitySweep')+'(Lab,data.cfg,data.options,p=>postMessage(p));postMessage({result});}catch(e){postMessage({error:e.message});}}');
      button.textContent='Cancel sweep';status.textContent='Preparing trials…';
      panel.querySelectorAll('input').forEach(el=>el.disabled=true);
      $('sweepConfigure').disabled=true;
      task.onerror=e=>{stop();status.textContent=e.message;};
      task.onmessage=({data})=>{
        if(data.error){stop();status.textContent=data.error;return;}
        if(data.result){
          stop();previous=custom[+stress]=data.result;view.options[1].disabled=false;view.value='last';
          status.textContent='Completed · '+fmt(previous.levels.length)+' levels · '+fmt(previous.trials)+' trials per point';
          show();return;
        }
        status.textContent=(stress?stressNames:modes)[data.mode]+' · '+data.done+' / '+data.total+(stress?' trial sweeps · ':' points · ')+pct(data.done/data.total);
      };
      task.postMessage({cfg,options});
    };
    $('dialog').addEventListener('close',()=>{task?.terminate();dispose?.();},{once:true});
  };
  }
})();
