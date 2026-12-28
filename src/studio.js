const studio=(()=>{
  let net,base,healthy,manual={},live,state,route,params,study,job;
  const name=k=>Synth.names[k],choices=keys=>keys.map(k=>option(k,name(k))).join('');
  html('synBase',choices(Synth.bases));html('synOverlay',choices(Object.keys(Synth.names)));
  const defaultConfig={n:15,base:'tree',overlay:'levels'};
  const checked=fn=>(...args)=>{try{return fn(...args);}catch(e){notify(e.message);}};
  const values=()=>({n:read('synN'),base:$('synBase').value,overlay:$('synOverlay').value});
  const rates=()=>[read('synUnit'),read('synWire')];
  const cost=m=>Synth.resources(m.N,m.R,...rates());
  const recovery=recoveryUI.connect('direct',()=>({net,manual,opts:params,
    costs:{vertices:net.c.n*rates()[0],links:net.edges.length*rates()[1]}}),()=>{reflect();update(true);});
  function resetStudy(){
    job?.terminate();job=null;study=null;
    txt('synCompare','Compare');html('synResults','');$('synStudyCSV').hidden=true;
  }
  function setup(c,f={},p=null,keep=false,protection={}){
    const graph=Synth.direct(c),st=Lab.state(graph,f);
    const r=p||{root:c.n>7?Math.floor((c.n-1)/2):0,target:c.n-1,mode:'unicast',policy:'safe'};
    if(!Number.isInteger(r.root)||!Number.isInteger(r.target)||r.root<0||r.root>=c.n||r.target<0||r.target>=c.n||
      !['short','safe'].includes(r.policy)||!['unicast','broadcast','gather'].includes(r.mode))throw Error('Invalid route.');
    Lab.route(graph,st,r);
    recovery.reset(protection);
    if(!keep)resetStudy();
    net=graph;manual=f;
    const plain=Synth.direct({...c,overlay:'none'});
    base=Synth.analyze(plain,Lab.state(plain));
    healthy=graph.added?Synth.analyze(net,Lab.state(net)):base;
    for(const [key,val] of Object.entries({Base:c.base,Overlay:c.overlay,N:c.n,Root:r.root,Target:r.target,Mode:r.mode,Policy:r.policy}))$('syn'+key).value=val;
    txt('synTitle',name(c.base)+(c.overlay==='none'?'':' + '+name(c.overlay)));
    txt('synHint',fmt(net.original)+' base edges + '+fmt(net.added)+' new edges. '+fmt(net.shared)+' shared. Rebuilding clears faults.');
    const views=[option('tree',c.n<=63?'All vertices':'First 6 levels'),option('route','Route only')];
    if(c.n>63)for(let i=63;i<c.n;i+=32)views.push(option(i,'Vertices '+i+'–'+Math.min(i+31,c.n-1)+' + parents'));
    html('synView',views.join(''));
    update(true);cluster();
  }
  function update(changed=false){
    const mode=$('synMode').value,root=read('synRoot'),target=mode==='unicast'?read('synTarget'):0;
    if(!Number.isInteger(root)||!Number.isInteger(target)||root<0||target<0)throw Error('Use integer vertex IDs starting at 0.');
    const opts={root,target,mode,policy:$('synPolicy').value};
    const st=Recovery.live(net,manual,recovery.value()),r=Lab.route(net,st,opts);
    state=st;params=opts;route=r;
    if(changed)live=Object.keys(manual).length?Synth.analyze(net,state):healthy;
    $('synTo').hidden=mode!=='unicast';txt('synFrom',mode==='gather'?'Gather at':'Source');
    if(mode==='unicast'&&net.c.n>63&&$('synView').value==='tree'&&r.steps.some(v=>v>=63))$('synView').value='route';
    const status=r.reason||'Connected';
    html('synStatus','<b class="'+(r.reason?'warn':'good')+'">'+status+'</b><span>'+r.reached+' / '+r.goal+' reached</span><span>'+r.max+(mode==='unicast'?' hops':' rounds')+'</span><span>'+pct(r.success)+(r.missing.length?' reachable part':' route success')+'</span>');
    const path=mode==='unicast'?r.steps.join(' → '):'Root '+root+' · '+(mode==='broadcast'?'outward':'inward')+' · '+r.paths.length+' transmissions';
    html('synPath','<span>'+path+'</span> <button class="text" id="synDetails">Route details</button>');
    $('synDetails').onclick=()=>popup('Route on the union','<p>Missing vertices · '+(r.missing.join(', ')||'None')+'</p>'+
      table(['Round','From','To','Edge'],r.paths.map(a=>[a.step,a.from,a.to,'<button class="text" data-fault="e'+a.e+'">'+net.edges[a.e].id+'</button>'])));
    $('synBreak').disabled=!r.paths.length;$('synClear').disabled=!Object.keys(manual).length;
    html('synFaults',Object.entries(manual).map(([k,v])=>'<button class="text" data-fault="'+k+'">'+(k[0]==='v'?'Vertex '+k.slice(1):'Edge '+net.edges[+k.slice(1)].id)+' · '+pct(v)+' ×</button>').join(''));
    diagram();metricsView();
  }
  function fault(k,p=read('synLoss')/100){
    if(!manual[k]&&(!(p>0)||p>1))throw Error('Enter an outage probability above 0 and up to 100%.');
    if(manual[k])delete manual[k];else manual[k]=p;
    update(true);
  }
  function reflect(){
    const r=params;
    if(!r)return;
    for(const [key,val] of Object.entries({Mode:r.mode,Root:r.root,Target:r.mode==='unicast'?r.target:(r.root===net.c.n-1?0:net.c.n-1),Policy:r.policy}))$('syn'+key).value=val;
  }
  function graphicalFault(e){
    const k=e.target.closest('[data-fault]')?.dataset.fault;
    if(k){if($('dialog').open)closeDialog();reflect();checked(fault)(k);}
  }
  $('synthesis').addEventListener('click',graphicalFault);
  $('synFaults').onclick=graphicalFault;
  $('body').addEventListener('click',graphicalFault);
  const entries=()=>[['Base',base,cost(base)],['Union',healthy,cost(healthy)],['Live union',live,recovery.cost().total]];
  const columns=['N','R','S','D','Ds','T','C','CD','SD'];
  function metricsView(){
    const sum=cost(healthy),protectedCost=recovery.cost();
    recovery.summary(state);
    html('synStats',[['Vertices',live.N],['Edges',live.R],['Degree S',live.S],['Diameter',live.D],['Traffic Q',live.T],['Build units',protectedCost.total]].map(([k,v])=>'<div class="stat"><span>'+k+'</span><b>'+fmt(v)+'</b></div>').join(''));
    html('synMetrics',table(['Graph','N','R','S','D','D̄','Q','C','Cᴅ','S × D','N D̄ / R','Critical nodes','Bridges','Units'],
      entries().map(([label,a,c])=>[label,...columns.map(k=>lectureNumber(a[k])),lectureNumber(Lab.edgeLoad(a)),a.cut.length,a.bridges.length,fmt(c)]))+
      '<p>Live network · '+live.components+' components. '+(live.D===null?'The graph is disconnected. ':'')+
      fmt(net.added)+' added links · '+unitText(sum-cost(base))+' units'+'</p>'+
      '<details><summary>Graph rules and formulas</summary><p>IDs start at 0 in breadth-first order. Level ℓ begins at 2ᶫ − 1. A tree links each child i to floor((i − 1) / 2). Within level ℓ, each cube connects binary addresses differing by one bit. The final level may be incomplete. A global cube uses the vertex ID itself. A ring closes a path. Overlapping edges count once.</p>'+
      '<p>S is maximum degree. D and D̄ use shortest paths between distinct active vertices. Q = 2D̄ / S, C = NS and Cᴅ = DNS. Removing a critical node splits a connected component. Risk below 100% leaves the graph intact. Reported route success assumes independent component outages.</p></details>');
  }
  function diagram(){
    const view=$('synView').value,{root,target,mode}=params;
    const edges=new Map(route.paths.map(a=>[a.e,a])),pos=new Map();
    const visible=new Set(),n=net.c.n;
    let height=400,note='',radius=15;
    const put=(v,x,y)=>{visible.add(v);pos.set(v,{x,y});};
    const cube=view==='tree'&&n===8&&Recovery.isCube(net);
    $('cubeBar').hidden=!cube;
    buttons('cubeChoices',recovery.value().rule);
    if(cube){
      height=400;radius=20;
      for(let v=0;v<8;v++)put(v,165+302*((v>>1)&1)+138*(v&1),138+194*((v>>2)&1)-94*(v&1));
      note='';
    }else if(view==='route'&&mode==='unicast'){
      const ids=route.steps.length?route.steps:[root,target];
      height=115*Math.ceil(ids.length/9)+40;
      ids.forEach((v,i)=>{
        const line=Math.floor(i/9),k=i%9;
        put(v,58+98*(line%2?8-k:k),70+115*line);
      });
      note='';
    }else{
      let start=0,end=Math.min(63,n);
      if(view==='tree'||view==='route'){
        if(view==='route'){
          for(const t of route.paths){visible.add(t.from);visible.add(t.to);}
          visible.add(root);end=n;
        }
        if(end>63&&visible.size>127){
          note='Showing the first 127 reached vertices.';
          const first=[root,...route.paths.flatMap(t=>[t.from,t.to])];
          visible.clear();for(const v of first){visible.add(v);if(visible.size===127)break;}
        }else if(n>63&&view==='tree')note='Showing the first 63 vertices.';
        if(view==='tree')for(let i=start;i<end;i++)visible.add(i);
      }else{
        start=+view;end=Math.min(n,start+32);
        for(let v=start;v<end;v++){visible.add(v);visible.add((v-1)>>1);}
        note='Selected range and parents.';
      }
      const levels=new Map();
      for(const v of [...visible].sort((a,b)=>a-b)){
        const l=net.nodes[v].level;
        if(!levels.has(l))levels.set(l,[]);
        levels.get(l).push(v);
      }
      const widest=Math.max(...[...levels.values()].map(a=>a.length));
      radius=Math.min(17,350/widest);
      const gap=levels.size>4?91:109;
      height=gap*(levels.size-1)+125;
      let j=0;
      for(const [l,ids] of levels){
        const width=view==='tree'?2**l:ids.length;
        ids.forEach((v,i)=>put(v,20+(i+.5)*846/width,52+j*gap));j++;
      }
    }
    let under='',over='',vertices='';
    const color={base:'#879cb8',overlay:'#079888',shared:'#b17b13',route:'#5541d9',dead:'#ce354d',risk:'#db8110'};
    const dark='#1c304b';
    const excluded=new Set(state.excluded),covered=new Set(state.covered);
    color.excluded='#97a5bb';color.covered='#008465';
    if(cube){
      const details=[Recovery.labels[recovery.value().rule],live.N+' / 8 vertices live',live.R+' / 12 links live',excluded.size+' healthy excluded',covered.size+' covered faults'];
      over+='<g text-anchor="start">'+details.map((line,i)=>'<text x="682" y="'+(116+32*i)+'" fill="'+(i?'#546780':dark)+'" font-size="16" font-weight="'+(i?400:650)+'">'+line+'</text>').join('')+'</g>';
    }
    net.edges.forEach((e,i)=>{
      if(!visible.has(e.a)||!visible.has(e.b)||(view==='route'&&!edges.has(i)))return;
      const t=edges.get(i),a=pos.get(t?.from??e.a),b=pos.get(t?.to??e.b);
      const down=!isFinite(state.ne[i]+state.nv[e.a]+state.nv[e.b]),loss=state.ne[i]>0;
      const ink=color[down?(excluded.has(e.a)||excluded.has(e.b)?'excluded':'dead'):t?'route':covered.has('e'+i)?'covered':loss?'risk':e.kind];
      let bend=0,d='M'+a.x+' '+a.y;
      const span=Math.abs(a.x-b.x);
      if(!cube&&a.y===b.y&&(view!=='route'||mode!=='unicast')&&e.b-e.a>1){
        bend=(e.b-e.a>2?1:-1)*Math.min(96,36+span*.105);
        d+=' Q'+((a.x+b.x)/2)+' '+(a.y+bend)+' '+b.x+' '+b.y;
      }else d+=' L'+b.x+' '+b.y;
      const piece='<g data-fault="e'+i+'"><title>'+e.id+' · '+e.kind+(t?' · round '+t.step:'')+'</title><path d="'+d+'" stroke="transparent" stroke-width="10"/><path d="'+d+'" stroke="'+ink+'" stroke-width="'+(t?3.6:1.75)+'"'+(down||loss?' stroke-dasharray="5 4"':'')+'/>'+(t?'<path fill="'+ink+'" transform="translate('+((a.x+b.x)/2)+' '+((a.y+b.y+bend)/2)+') rotate('+(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI)+')" d="M-5 -5 L6 0 L-5 5Z"/>':'')+'</g>';
      if(t)over+=piece;else under+=piece;
    });
    for(const [v,{x,y}] of pos){
      const dead=!isFinite(state.nv[v]),risk=state.nv[v]>0,selected=root===v||(mode==='unicast'&&target===v);
      const fill=excluded.has(v)?color.excluded:dead?color.dead:covered.has('v'+v)?color.covered:risk?color.risk:selected?color.route:'#fff';
      vertices+='<g data-fault="v'+v+'"><title>Vertex '+v+' · '+net.nodes[v].address+' · degree '+net.adj[v].length+'</title><circle cx="'+x+'" cy="'+y+'" r="'+radius+'" stroke="'+(selected?color.route:dead?color.dead:dark)+'" stroke-width="1.6" fill="'+fill+'"/>'+
        (radius>=7?'<text x="'+x+'" y="'+(y+4)+'" fill="'+(fill==='#fff'?dark:'white')+'" font-size="'+Math.min(14,radius*1.55/String(v).length)+'" font-weight="600">'+v+'</text>':'')+
        (n<=15&&view==='tree'?'<text x="'+x+'" y="'+(y+34)+'" font-size="11" fill="#566d88" stroke="#fff" stroke-width="3" paint-order="stroke">'+(cube?v.toString(2).padStart(3,'0'):net.nodes[v].address)+'</text>':'')+'</g>';
    }
    html('synKey',Object.entries({base:'Base',...(net.added?{overlay:'Overlay'}:{}),...(net.shared?{shared:'Shared'}:{}),route:'Route',dead:'Down',risk:'Risk',...(excluded.size?{excluded:'Excluded'}:{}),...(covered.size?{covered:'Covered'}:{})}).map(([k,v])=>'<span style="--dot:'+color[k]+'">'+v+'</span>').join(''));
    html('synMap','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 886 '+height+'" font-family="Segoe UI, sans-serif" text-anchor="middle" fill="none"><rect width="100%" height="100%" fill="white"/>'+under+over+vertices+'</svg>'+(note?'<p>'+note+'</p>':''));
  }
  function cluster(){
    const {base,overlay}=net.c,count=g.c.groups;
    const label=title(g.c.type)+' · '+count+(g.c.type==='J'?' groups':' islands');
    if(count<2){html('synCluster','<p>'+label+' · Choose at least two groups on the Topology tab.</p>');return;}
    const c={...g.c,synthesis:{base,overlay}};
    let preview;
    try{preview=Lab.build(c);}catch(error){txt('synCluster',error.message);return;}
    const inv=Lab.inventory(preview),added=preview.edges.filter(e=>e.synthesis).length;
    const delta=Lab.bill(inv,unitCosts).network-Lab.bill(stock,unitCosts).network;
    html('synCluster','<h3>'+label+'</h3>'+
      '<div class="measures">'+tile('Pattern edges',added,'Additional global links')+tile('Peak ports',inv.maxPorts,'400 Gb/s units per switch')+tile('Network cost',money(Lab.bill(inv,unitCosts).network),'Switches + connections')+tile('Change',money(delta),'vs current network')+'</div>'+
      (costTargets.ports&&inv.maxPorts>costTargets.ports?'<p class="warn">This exceeds the current limit of '+costTargets.ports+' ports per switch.</p>':'')+
      '<p>Building clears faults, link overrides and comparison results.</p>'+
      '<button class="outline" id="synApply" '+(!added?'disabled':'')+'>Build custom cluster</button>');
    $('synApply').onclick=checked(()=>{build(c,'custom');switchPage('topology');window.scrollTo(0,0);});
  }
  function options(){
    return {n:net.c.n,base:net.c.base,nodeCost:rates()[0],linkCost:rates()[1],limit:read('synDegree'),budget:read('synBudget'),minPairs:read('synMin')/100,
      nodeP:read('synVP')/100,linkP:read('synEP')/100,seed:read('synSeed'),trials:read('synTrials'),goal:$('synGoal').value};
  }
  function compare(){
    if(job){resetStudy();return;}
    resetStudy();
    const o=options();
    const w=runWorker('self.onmessage=({data})=>{try{const rows=Synth.compare(data,x=>postMessage({x}));postMessage({rows})}catch(e){postMessage({error:e.message})}}');
    job=w;txt('synCompare','Cancel');txt('synResults','Computing shortest paths…');
    w.onerror=e=>{resetStudy();notify(e.message);};
    w.onmessage=({data})=>{
      if(job!==w)return;
      if(data.x){txt('synResults','Sampling outages · '+pct(data.x));return;}
      resetStudy();
      if(data.error){notify(data.error);return;}
      study={options:o,rows:data.rows};
      const rows=study.rows,winner=rows[0].fail?null:rows[0];
      $('synStudyCSV').hidden=false;
      html('synResults','<h3>'+(winner?'Best qualifying overlay · '+name(winner.overlay):'No overlay meets the limits')+'</h3>'+
        '<p>'+name(o.base)+' · '+o.n+' vertices · '+o.trials+' trials · seed '+o.seed+'. Select an overlay to build it and reset manual faults.</p>'+
        table(['Overlay','New edges','S','D','S × D','Q','Units','Pairs','All up','Limits'],rows.map(a=>[
          '<button class="text" data-overlay="'+a.overlay+'">'+name(a.overlay)+'</button>',a.added,a.S,a.D,a.SD,lectureNumber(a.T),fmt(a.cost),pct(a.pairs),pct(a.complete),a.fail||(winner===a?'Picked':'Pass')])));
      $('synResults').querySelectorAll('[data-overlay]').forEach(b=>b.onclick=()=>{setup({n:o.n,base:o.base,overlay:b.dataset.overlay},{},null,true);window.scrollTo(0,0);});
    };
    w.postMessage(o);
  }
  function csvFile(file,rows){
    const keys=Object.keys(rows[0]);
    download(file,[keys.join(','),...rows.map(r=>keys.map(k=>r[k]??'').join(','))].join('\r\n'),'text/csv');
  }
  $('synCSV').onclick=checked(()=>csvFile('synthesis.csv',entries().map(([scope,m,units])=>({scope,...net.c,...Object.fromEntries(columns.map(k=>[k,m[k]])),Q:m.T,bridges:m.bridges.length,criticalNodes:m.cut.length,components:m.components,units,policy:scope==='Live union'?recovery.value().rule:'baseline'}))));
  $('synStudyCSV').onclick=()=>csvFile('synthesis-study.csv',study.rows.map((a,i)=>({...study.options,goal:study.options.goal==='lecture'?'min_SD':study.options.goal,...a,picked:!a.fail&&!i})));
  $('synSVG').onclick=()=>download('synthesis.svg',$('synMap').querySelector('svg').outerHTML,'image/svg+xml');
  $('synBuild').onclick=checked(()=>{setup(values());mobileControls(false);});
  $('synSetFault').onclick=checked(()=>{
    const a=read('synA'),b=read('synB');
    if(!Number.isInteger(a)||!net.nodes[a])throw Error('Enter a vertex ID from 0 to '+(net.c.n-1)+'.');
    reflect();
    if(!$('synB').value&&!$('synB').validity.badInput)return fault('v'+a);
    const e=net.adj[a].find(i=>Lab.other(net.edges[i],a)===b);
    if(e===undefined)throw Error('These vertices do not share an edge.');
    fault('e'+e);
  });
  for(const id of ['synN','synBase','synOverlay'])$(id).oninput=()=>{
    txt('synHint','Pending changes · Build union to apply.');
  };
  $('synSlide').onclick=()=>setup(defaultConfig);
  $('cubeDemo').onclick=()=>setup({n:8,base:'cube',overlay:'none'},{v7:1},{mode:'unicast',root:0,target:6,policy:'short'},false,{rule:'coarse'});
  $('cubeChoices').onclick=e=>{if(e.target.value){$('directRule').value=e.target.value;$('directRule').onchange();}};
  $('cubeStudy').onclick=()=>recovery.show();
  $('synLarge').onclick=()=>setup({...values(),n:1023});
  $('synTrace').onclick=checked(()=>{update();mobileControls(false);});
  $('synMode').onchange=()=>{
    if($('synMode').value==='unicast'&&read('synRoot')===read('synTarget'))$('synTarget').value=read('synRoot')?0:net.c.n-1;
    checked(update)();
  };
  $('synPolicy').onchange=checked(()=>update());
  $('synBreak').onclick=checked(()=>{reflect();const k='e'+route.paths[0].e;manual[k]=1;update(true);});
  $('synClear').onclick=()=>{reflect();manual={};update(true);};
  $('synView').onchange=diagram;
  $('synCompare').onclick=checked(compare);
  for(const id of ['Unit','Wire','Degree','Budget','VP','EP','Trials','Seed','Goal','Min']){
    $('syn'+id).oninput=()=>{resetStudy();if(id==='Unit'||id==='Wire')checked(metricsView)();};
  }
  function save(){
    popup('Synthesis project','<p>JSON restores the graph and controls. Study results stay in the file.</p>'+
      '<button id="synJSON" class="primary wide">Download synthesis JSON</button><h3>Open a synthesis project</h3><input type="file" id="synLoad" accept=".json">');
    $('synJSON').onclick=checked(()=>{
      const {tree,...r}=route;
      const data={kind:'topology-synthesis',version:1,config:net.c,manual,params,options:options(),nodes:net.nodes,edges:net.edges,base:exportMetrics(base),healthy:exportMetrics(healthy),live:exportMetrics(live),installedUnits:recovery.cost().total,recovery:recovery.value(),protection:recovery.cost(),excluded:state.excluded,covered:state.covered,route:r,study};
      download('synthesis.json',JSON.stringify(data),'application/json');
    });
    $('synLoad').onchange=async e=>{try{load(JSON.parse(await e.target.files[0].text()));}catch(error){notify(error.message);}};
  }
  function load(d){
    if(!['topology-synthesis','ClusterLab synthesis'].includes(d.kind)||d.version!==1||!d.manual||Object.getPrototypeOf(d.manual)!==Object.prototype)throw Error('Invalid synthesis project.');
    const o=d.options;
    Synth.resources(2,1,o.nodeCost,o.linkCost);
    if(!o.nodeCost)throw Error('A positive vertex cost is required for node units.');
    setup(d.config,d.manual,d.params,false,d.recovery);
    for(const [k,v] of Object.entries({Unit:1,Wire:o.linkCost/o.nodeCost,Degree:o.limit,Budget:o.budget/o.nodeCost,VP:o.nodeP*100,EP:o.linkP*100,Trials:o.trials,Seed:o.seed,Goal:o.goal,Min:o.minPairs*100}))$('syn'+k).value=v;
    metricsView();closeDialog();switchPage('synthesis');
  }
  function open(){if(!net)setup(defaultConfig);else cluster();}
  return {open,save,load};
})();
