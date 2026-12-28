const recoveryUI=(()=>{
  const rules=reportMode?Outages.rules:Recovery.rules;
  const label=k=>Recovery.labels[k];
  const hints={
    outage:'A component stops responding for the trial. Its outage is detected before rerouting.',
    intermittent:'An unavailable copy gets one independent retry before routing. At 20% per attempt, 4% fail both attempts.',
    wrong:'A component responds with an incorrect value. A standby cannot detect it. Voting can mask one incorrect value. Incorrect copies are assumed to agree.',
    latent:'A defect produces a wrong response only if activated. Set the defect probability and the conditional activation rate separately.',
    mixed:'Each affected copy is equally likely to stop responding or send a wrong response. A vote without a majority is unavailable.',
    partition:'One event cuts all links leaving a group, including backups. All routes uses a random host’s group. One route uses the source group.',
    drop:'A route exists, but a message is lost if a component on the path drops it.',
    delay:'Every affected component adds the chosen delay. Transfers use 64 KiB, default link timing and shortest routes. Arrival after the deadline is late.'
  };
  if(!reportMode){
    $('recoverySetup').insertAdjacentHTML('beforeend','<label>Failure kind<select id="quickKind"></select></label><p id="kindSummary"></p><details><summary>Failure kinds</summary><div id="kindGlossary"></div></details>');
    html('quickKind',Object.entries(Recovery.kinds).map(([k,v])=>option(k,v)).join(''));
    $('quickKind').onchange=()=>txt('kindSummary',hints[$('quickKind').value]);
    $('quickKind').onchange();
    html('kindGlossary',table(['Failure kind','What happens in a trial'],Object.entries(Recovery.kinds).map(([k,v])=>[v,hints[k]])));
  }
  function connect(prefix,context,refreshView){
    let settings=Recovery.config();
    const id=k=>prefix+k,direct=prefix==='direct';
    html(id('Recovery'),'<label>Recovery policy<select id="'+id('Rule')+'">'+rules.map(k=>option(k,label(k))).join('')+'</select></label>'+
      '<div id="'+id('Info')+'" class="recoveryNote"></div><button class="outline wide" id="'+id('Compare')+'">Compare recovery</button>');
    function reset(value){
      settings=Recovery.config(value);
      $(id('Rule')).value=settings.rule;
    }
    function change(patch){
      reset({...settings,...patch});refreshView();
    }
    function cost(){return Recovery.provision(context().costs,settings);}
    function summary(st){
      const r=settings.rule;
      
      const desc=r==='coarse'?fmt(st.excluded.length)+' healthy vertices excluded':
        r==='fine'?'':
        settings.scope+' · '+settings.hit+' failed copies per fault · '+st.covered.length+' faults covered · +'+(direct?unitText(cost().extra)+' units':money(cost().extra));
      txt(id('Info'),desc);
    }
    function show(initialKind='outage'){
      const {net,manual,opts:routeOpts,costs}=context(),n=net.nodes.length;
      const opts=page==='reliability'?{mode:'unicast',policy:'short',...routeSelection()}:routeOpts;
      const average=opts.routeScope==='all';
      if(opts.mode==='unicast'&&(!net.hosts.includes(opts.root)||!net.hosts.includes(opts.target)||opts.root===opts.target)){
        notify('Choose two different hosts for the test route.');return;
      }
      const {root}=opts,target=net.hosts.includes(opts.target)&&opts.target!==root?opts.target:net.hosts.find(i=>i!==root);
      const scope=Recovery.isCube(net)?'one face of the remaining hypercube per reduction':direct?'the entire affected breadth-first level':'the affected group, island or core group';
      const select=(k,title,items,v)=>'<label>'+title+'<select id="'+k+'">'+Object.entries(items).map(([key,text])=>option(key,text)).join('')+'</select></label>';
      const fields=select('protectWhat','Protect',{both:'Vertices + links',vertices:'Vertices only',links:'Links only'})+
        select('protectHit','Copies lost per manual fault',reportMode?{1:'Primary only',2:'Both copies'}:{1:'1 · primary',2:'2 · first two',3:'3 · first three',4:'4 · all copies'})+
        '<label>Current map<select id="protectMap">'+rules.map(k=>option(k,label(k))).join('')+'</select></label><button id="usePolicy" class="primary">Apply to map</button>';
      popup('Fault tolerance','<div id="protectionLab"><p>'+fmt(n)+' vertices · '+fmt(net.edges.length)+' edges · '+Object.keys(manual).length+(Object.keys(manual).length===1?' manual fault · ':' manual faults · ')+(average?'All routes · '+fmt(net.hosts.length*(net.hosts.length-1))+' directed pairs':net.nodes[root].id+' → '+net.nodes[target].id)+'</p>'+
        '<div class="synGrid">'+fields+'</div><div id="protectionNow"></div>'+
        '<details><summary>Redundancy and sampling</summary><p>'+(reportMode?'Active switches to one available spare when the primary goes down.':'Active switches to a spare if the primary stops responding. Passive requires two matching responses from three copies. Hybrid replaces a failed voter input with a fourth copy and needs two working responses. Here a working copy always answers correctly. Detection, voting and switching are ideal.')+'</p>'+
        '<p>All policies share the same primary faults. Extra copies fail independently at the same rate. Manual faults affect the selected number of copies together. Rack, group and region outages disable all local copies. Probabilistic faults remain in the graph until sampled. Installed cost in units includes all copies of the protected resources. Links include cable and port costs in the cluster model. Logical capacities stay unchanged.</p></details>'+
        '<h3 id="studyHeading">Matched failure study · '+net.nodes[root].id+' → '+net.nodes[target].id+'<button type="button" class="hint" id="faultHint" aria-label="About outages" aria-description="Failure type"></button></h3><div class="synGrid faultFields">'+(reportMode?'<input type="hidden" id="faultKind" value="outage">':select('faultKind','Failure kind',Recovery.kinds))+
        select('protectMode','Affected components',{...(reportMode?Outages.scenarios:{}),mixed:'Vertices + links',vertices:'All vertices',...(!direct?{profile:'Failure profile',compute:'Hosts only',switch:'Switches only',global:'Global links'}:{}),links:'Links only',domain:direct?'Whole levels':'Whole groups',manual:'Manual only'})+
        field('protectP','Probability (%)',2)+field('protectN','Trials',200)+field('protectSeed','Seed',42)+field('activation','Activation (%)',20)+field('extraDelay','Added delay (µs)',50)+field('latencyBudget','Deadline (µs)',20)+'</div>'+
        '<div class="row"><label><input type="checkbox" checked id="protectInc"> Include manual faults</label><div class="actions"><button class="outline" id="protectCSV" hidden>Study CSV</button><button id="protectRun" class="primary">Run study</button></div></div>'+
        '<div id="protectionTrials"></div></div>');
      if(reportMode){$('protectMode').querySelector('[value=link]').remove();$('protectMode').value='mixed';}
      $('faultKind').value=initialKind;
      if(page==='reliability'){
        $('protectP').value=read('prob');$('protectN').value=read('trials');$('protectSeed').value=read('seed');
        $('protectInc').checked=$('include').checked;
        $('protectMode').value=({all:'mixed',paired:'busySwitch',link:'links',baseline:'manual'})[$('scenario').value]||$('scenario').value;
        if(!$('protectMode').value)$('protectMode').value='mixed';
      }
      if(!direct&&$('scenario').value==='profile'){
        $('protectMode').value='profile';$('protectSeed').value=read('seed');$('protectInc').checked=$('include').checked;
      }
      const reliability=page==='reliability';
      if(reliability){
        txt('dialogTitle','Compare recovery policies');
        const main=$('protectionLab');
        const mapSettings=document.createElement('details');
        mapSettings.hidden=average;
        mapSettings.innerHTML='<summary>Current map and recovery settings</summary><div class="synGrid"></div>';
        mapSettings.querySelector('.synGrid').append($('protectMap').parentElement,$('usePolicy'));
        mapSettings.append($('protectionNow'));
        const rulesHelp=main.querySelector('details');
        main.append(mapSettings,rulesHelp);
        $('studyHeading').firstChild.textContent=reportMode?'Compare three recovery policies':'Test all five policies';
        $('protectN').previousSibling.textContent='Trials (1–2,000)';
        $('protectRun').title='Use the same simulated failures for each recovery policy.';
      }
      $('studyHeading').insertAdjacentHTML('afterend','<p id="kindDetail" aria-live="polite"></p>');
      $('protectMode').parentElement.insertAdjacentHTML('afterend','<p id="matchedRates" hidden></p>');
      let priorScope=$('protectMode').value;
      function showFields(){
        const k=$('faultKind').value;
        $('activation').parentNode.hidden=k!=='latent';
        for(const id of ['extraDelay','latencyBudget'])$(id).parentNode.hidden=k!=='delay';
        $('protectMode').parentNode.hidden=k==='partition';
        $('protectMode').querySelector('[value=domain]').disabled=k!=='outage';
        if(k!=='outage'&&$('protectMode').value==='domain')$('protectMode').value='mixed';
        const prof=$('protectMode').value==='profile'&&k!=='partition';
        $('matchedRates').hidden=!prof;txt('matchedRates',riskText(rates));
        $('protectP').parentNode.hidden=prof||($('protectMode').value==='manual'&&k!=='partition');
        const effect=k==='partition'&&average?'One event isolates a randomly chosen host’s group, including backup connections. All policies face the same split.':k==='partition'&&direct?'One event cuts every link between the two network halves, including backups.':hints[k];
        $('faultHint').setAttribute('aria-description',effect);
        const notes=[];
        if(k==='partition'&&!direct&&net.groups.length===1)notes.push('With one group, the split follows the midpoint of the vertex list.');
        if(average)notes.push(['outage','intermittent','partition'].includes(k)?'All pairs counted exactly.':routeMethod(net.hosts.length,opts.sources)+'.');
        if(reliability&&$('scenario').value==='all'&&$('protectMode').value==='mixed'&&k!=='partition')notes.push('This comparison tests nodes and links together.');
        if(k!=='outage'&&priorScope==='domain'&&k!=='partition')notes.push('Whole groups support outages only. Check the affected components below.');
        if(prof&&rates.domain&&k!=='outage')notes.push('Group failures still disable the entire group.');
        if(k==='partition')notes.push('Set the split probability below.');
        if(Object.keys(manual).length&&$('protectInc').checked&&k!=='outage')notes.push('The selected kind also applies to manual node and link faults. Whole groups always go offline.');
        txt('kindDetail',reportMode?'':[effect,...notes].join(' '));
        $('kindDetail').hidden=reportMode;
        const manualOnly=$('protectMode').value==='manual'&&k!=='partition';
        if(manualOnly)$('protectInc').checked=true;
        $('protectInc').parentElement.hidden=manualOnly||!Object.keys(manual).length;
        $('protectHit').parentElement.hidden=!Object.keys(manual).length||!$('protectInc').checked;
        txt('protectRun',manualOnly&&!Object.keys(manual).length?'Run healthy baseline':'Run study');
      }
      showFields();
      $('protectMap').value=settings.rule;$('protectWhat').value=settings.scope;$('protectHit').value=settings.hit;
      const choice=()=>Recovery.config({scope:$('protectWhat').value,hit:readHit(),rule:$('protectMap').value});
      const readHit=()=>Number($('protectHit').value);
      const price=rule=>Recovery.provision(costs,{...choice(),rule});
      const normalized=rule=>price(rule).total/(direct?1:unitCosts.compute);
      const now=()=>{
        const data=rules.map(rule=>{
          const st=(direct?Recovery.live:profileMap)(net,manual,{...choice(),rule});
          const a=Recovery.observe(net,st,root,target),r=Lab.route(net,st,opts);
          const kept=st.nv.reduce((s,x)=>s+Number(isFinite(x)),0);
          return [rule===choice().rule?'<b class="good">✓ '+label(rule)+'</b>':label(rule),fmt(kept),st.excluded.length,st.covered.length,pct(a.pair),
            r.reached?r.reached+'/'+r.goal+' · '+r.max+(opts.mode==='unicast'?' hops':' rounds'):'Blocked',pct(r.success),unitText(normalized(rule))];
        });
        html('protectionNow','<h3>Current '+(opts.mode==='unicast'?'1-to-1 route':opts.mode)+'<button type="button" class="hint" aria-label="About recovery policies" aria-description="A vertex outage removes '+scope+' under coarse reduction. Fine rerouting removes only failed parts. Excluded counts healthy vertices removed by policy. Covered counts masked faults."></button></h3>'+
          table(['Policy','Live vertices','Excluded','Covered','Pairs','Delivery','Success','Units'],data));
      };
      let w=null;
      function clear(){
        w?.terminate();w=null;txt('protectRun','Run study');$('protectCSV').hidden=true;
        html('protectionTrials','');
      }
      $('dialog').addEventListener('close',()=>w?.terminate(),{once:true});
      $('protectionLab').oninput=e=>{
        if(e.target.id==='protectMode')priorScope=$('protectMode').value;
        if(!average&&['protectHit','protectWhat','protectMap'].includes(e.target.id))now();
        if(e.target.id!=='protectMap'){clear();showFields();}
      };
      $('usePolicy').onclick=()=>{
        const o=choice();closeDialog();
        if(page==='reliability'){
          $('root').value=read('probeRoot');$('target').value=read('probeTarget');
          mode='unicast';$('policy').value='short';setMode();
        }
        change(o);if(page==='reliability')switchPage('topology');
      };
      $('protectRun').onclick=()=>{
        if(w){clear();return;}
        clear();
        const kind=$('faultKind').value;
        const o={...choice(),root,target,kind,routeScope:average?'all':'single',sources:opts.sources,mode:kind==='partition'?'links':$('protectMode').value,p:read('protectP')/100,trials:read('protectN'),seed:read('protectSeed'),
          activation:kind==='latent'?read('activation')/100:.2,delay:kind==='delay'?read('extraDelay'):50,deadline:kind==='delay'?read('latencyBudget'):20};
        if(o.mode==='profile'){o.rates={...rates};o.p=0;}
        if(o.mode==='manual')o.p=0;
        if(!Number.isInteger(o.trials)||o.trials<1||o.trials>2000)return notify('Compare recovery supports 1 to 2,000 trials. Adjust Trials in this window.');
        const f=$('protectInc').checked?manual:{};
        const local=reportMode?runWorker('self.onmessage=({data:d})=>{try{postMessage({rows:Outages.compare(Lab,d.c,d.f,d.o,progress=>postMessage({progress}))})}catch(e){postMessage({error:e.message})}}'):runWorker('self.onmessage=({data:d})=>{try{const g=d.direct?Synth.direct(d.c):Lab.build(d.c);postMessage({rows:Recovery.study(g,d.f,d.o,progress=>postMessage({progress}))})}catch(e){postMessage({error:e.message})}}');
        w=local;txt('protectRun','Cancel');
        local.onerror=e=>{clear();notify(e.message);};
        local.onmessage=({data})=>{
          if(local!==w)return;
          if(data.progress){txt('protectionTrials','Sampling · '+pct(data.progress));return;}
          clear();
          if(data.error){txt('protectionTrials',data.error);return;}
          const rows=data.rows;
          if(reportMode){delete o.rule;delete o.activation;delete o.delay;delete o.deadline;delete o.kind;delete o.sources;}
          if(reportMode){
            const key=average?'pair':'probe';
            html('protectionTrials','<h3>'+(average?'Reachable host pairs':'Selected route connected')+' · '+fmt(o.trials)+' trials</h3>'+
              rows.map(a=>'<div class="outcomeRow"><span>'+label(a.rule)+'</span><div class="outcomeTrack"><i class="correct" style="background:'+({fine:'#5045c5',active:'#007f74',coarse:'#b45110'})[a.rule]+';width:'+a[key]*100+'%"></i></div><b>'+pct(a[key])+'</b></div>').join('')+
              table(['Policy','Live hosts','Reachable pairs','Pair SE','All connected',...(average?[]:['Selected route']),'Cluster units'],
                rows.map(a=>[label(a.rule),fmt(a.alive),pct(a.pair),a.pairSE==null?'—':pct(a.pairSE),pct(a.allConnected),...(average?[]:[pct(a.probe)]),unitText(normalized(a.rule))])));
          }else html('protectionTrials','<h3>'+(average?'All-route outcomes':'Single-route outcomes')+' · '+Recovery.kinds[o.kind]+' · '+o.trials+' trials<button type="button" class="hint" aria-label="About probe outcomes" aria-description="Blocked counts unreachable pairs. Mean delay includes connected routes only. Correct SE measures uncertainty in correct delivery across trials. Only faults on the chosen shortest paths can corrupt, delay or drop a message."></button></h3>'+
            rows.map(r=>'<div class="outcomeRow"><span>'+label(r.rule)+'</span><div class="outcomeTrack">'+
              ['correct','wrong','blocked','dropped','late'].map(k=>'<i class="'+k+'" title="'+k+' '+pct(r[k])+'" style="width:'+r[k]*100+'%"></i>').join('')+
              '</div><b>'+pct(r.correct)+'</b></div>').join('')+
            '<div class="outcomeKey"><span>Correct</span><span>Wrong</span><span>Blocked</span><span>Lost</span><span>Late</span></div>'+
            table(['Policy','Correct','Wrong','Blocked','Lost','Late','Mean µs'],rows.map(a=>[label(a.rule),pct(a.correct),pct(a.wrong),pct(a.blocked),pct(a.dropped),pct(a.late),fmt(a.delayUs)]))+
            (average?table(['Policy','Mean alive','Reachable pairs','Pair SE','Correct SE','All connected','Units'],
              rows.map(a=>[label(a.rule),fmt(a.alive),pct(a.pair),pct(a.pairSE),pct(a.correctSE),pct(a.allConnected),unitText(normalized(a.rule))])):
            table(['Policy','Mean alive','Pairs','Pair SE','Probe','Root reach','All reached','Units'],
            rows.map(a=>[label(a.rule),fmt(a.alive),pct(a.pair),pct(a.pairSE),pct(a.probe),pct(a.reach),pct(a.complete),unitText(normalized(a.rule))]))));
          $('protectCSV').hidden=false;
          $('protectCSV').onclick=()=>{
            const exportRows=rows.map(a=>({...net.c,synthesis:net.c.synthesis?net.c.synthesis.base+'+'+net.c.synthesis.overlay:'',...o,...(o.rates?{rates:JSON.stringify(o.rates),...Object.fromEntries(Object.entries(o.rates).map(([k,v])=>['p_'+k,v]))}:{}),root:average?'':net.nodes[root].id,target:average?'':net.nodes[target].id,
              faults:Object.entries(f).map(([k,v])=>k+'='+v).join(' '),...a,totalUnits:normalized(a.rule),...price(a.rule)}));
            const keys=Object.keys(exportRows[0]);
            const cell=x=>'"'+String(x??'').replaceAll('"','""')+'"';
            download('recovery.csv',[keys.join(','),...exportRows.map(r=>keys.map(k=>cell(r[k])).join(','))].join('\r\n'),'text/csv');
          };
          $('protectionTrials').scrollIntoView({block:'nearest'});
        };
        local.postMessage({c:net.c,direct,o,f});
      };
      if(!average)now();
      if(reliability)$('dialog').scrollTop=0;
    }
    $(id('Rule')).onchange=()=>change({rule:$(id('Rule')).value});
    $(id('Compare')).onclick=()=>show();
    return {reset,show,summary,cost,value:()=>({...settings})};
  }
  const cluster=connect('cluster',()=>({net:g,manual:faults,opts:opt,costs:Recovery.parts(Lab.bill(stock,unitCosts))}),()=>refresh());
  $('compareProtection').onclick=()=>cluster.show(reportMode?'outage':$('quickKind').value);
  return {connect,cluster};
})();
