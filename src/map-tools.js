// The overview, group view and fault picker share one map and hit test.
let heatOn=true,trafficCache,returnMap,zoomMotion;
function mapTitle(){return $('scope').value==='all'?(aggregate?'Group overview':'Full network'):nameOf('g'+$('scope').value);}
function heatColor(f){
  const stops=[[100,152,203],[57,134,175],[13,134,137],[226,150,42],[200,72,41]];
  const t=Math.max(0,Math.min(1,f))*4,i=Math.min(3,Math.floor(t));
  return 'rgb('+stops[i].map((x,k)=>Math.round(x+(stops[i+1][k]-x)*(t-i))).join(',')+')';
}
function markTraffic(){
  if(!heatOn||worker)return;
  if(trafficCache?.state!==st){
    const cut=new Set(metrics.full.cut),bridges=new Set();
    for(const [v,w] of metrics.full.bridges)bridges.add(g.adj[v].find(i=>Lab.other(g.edges[i],v)===w));
    trafficCache={state:st,cut,bridges,...pathTraffic(g,st)};
  }
  const t=trafficCache;
  const scaleFor=values=>{
    const active=values.filter(v=>v>0).sort((a,b)=>a-b);
    return active.length?Math.max(active.at(-1),2*active[Math.floor(active.length/2)]):1;
  };
  points.forEach((p,i)=>{
    const vs=aggregate?members(i-g.nodes.length):[i];
    p.cuts=vs.reduce((s,v)=>s+Number(t.cut.has(v)),0);
    p.load=vs.reduce((s,v)=>Math.max(s,t.nodes[v]),0);
  });
  for(const l of lines){
    l.bridges=l.ids.reduce((s,i)=>s+Number(t.bridges.has(i)),0);
    l.load=l.ids.reduce((s,i)=>s+t.edges[i],0);
  }
  const vmax=scaleFor(points.map(p=>p.load)),emax=scaleFor(lines.map(l=>l.load));
  points.forEach(p=>{p.heat=p.load/vmax;p.tint=heatColor(p.heat);});
  for(const l of lines){l.heat=l.load/emax;l.tint=heatColor(l.heat);}
  $('legend').classList.add('heated');
  if(points.some(p=>p.cuts))$('legend').insertAdjacentHTML('beforeend','<span><i class="cutSymbol"></i>'+(aggregate?'Contains critical nodes':'Critical node')+'</span>');
  if(lines.some(l=>l.bridges))$('legend').insertAdjacentHTML('beforeend','<span><i class="bridgeSymbol"></i>Bridge</span>');
  $('legend').insertAdjacentHTML('beforeend','<span class="thermal">Low <i></i> High<button type="button" class="hint" aria-label="About criticality" aria-description="Relative shortest-path use for reachable compute pairs. Equal paths split traffic. Groups show the busiest member and bundles sum their links. Nodes and links use separate scales. Dark rings mark critical nodes or groups that contain them. Removing a critical node splits a connected component. Diamonds mark bridges.'+(t.sampled?' Estimated from 512 attachment classes.':'')+'"></button></span>');
}
function heatInfo(a){
  if(!heatOn||worker||a.load==null)return '';
  const t=trafficCache, group=a.kind==='group';
  return '\n'+(group?'Busiest member · ':'')+(t.sampled?'≈ ':'')+pct(a.load/(t.pairs||1))+' of shortest-path traffic'+
    (a.cuts?(group?' · '+a.cuts+' critical node'+(a.cuts===1?'':'s'):' · Critical node'):'')+
    (a.bridges?(a.ids.length>1?' · '+a.bridges+' bridges':' · Bridge'):'');
}
$('heat').onclick=()=>{
  heatOn=!heatOn;$('heat').setAttribute('aria-pressed',String(heatOn));layout();draw();
};
function finishMotion(){
  if(!zoomMotion)return;
  const m=zoomMotion;zoomMotion=null;m.incoming.cancel();m.outgoing.cancel();m.layer.remove();
}
function changeView(choice,update){
  const previous=$('scope').value;
  finishMotion();
  const simple=previous===choice||!W||!H||!view.clientWidth||!canvas.animate||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anchor=key=>{
    const p=points[g.nodes.length+Number(key)]||labels.find(a=>a.key==='g'+key);
    return p?[(p.x*zoom+panX-W/2),(p.y*zoom+panY-H/2)]:[0,0];
  };
  const enter=previous==='all',exit=choice==='all';
  const origin=enter?anchor(choice):[0,0];
  const layer=document.createElement('canvas');
  if(!simple){
    layer.width=canvas.width;layer.height=canvas.height;
    layer.className='mapGhost';layer.setAttribute('aria-hidden','true');
    layer.getContext('2d').drawImage(canvas,0,0);view.append(layer);
  }
  $('scope').value=choice;update();
  if(simple)return;
  const [x,y]=exit?anchor(previous):origin;
  const small='translate('+x+'px,'+y+'px) scale(.18)';
  const large='translate('+(-x*1.65)+'px,'+(-y*1.65)+'px) scale(2.65)';
  const opts={duration:playing?Math.min(310,600/Number($('speed').value)):390,easing:'cubic-bezier(.22,.68,.26,1)'};
  const incoming=canvas.animate([{opacity:0,transform:enter?small:large},{opacity:1,transform:'none'}],opts);
  const outgoing=layer.animate([{opacity:1,transform:'none'},{opacity:0,transform:enter?large:small}],{...opts,fill:'forwards'});
  zoomMotion={incoming,outgoing,layer};
  incoming.onfinish=()=>{if(zoomMotion?.layer===layer)finishMotion();};
}
function mountPicker(){
  const map=view.parentElement,placeholder=document.createElement('div'),wasLarge=map.classList.contains('large');
  placeholder.style.height=map.offsetHeight+'px';
  const saved={scope:$('scope').value,focusOnly,zoom,panX,panY};
  stopPlayer();finishMotion();map.replaceWith(placeholder);map.classList.remove('large');
  $('faultGraph').append(map);
  focusOnly=false;$('scope').value='all';$('tip').hidden=true;redraw(true);
  returnMap=()=>{
    returnMap=null;finishMotion();placeholder.replaceWith(map);map.classList.toggle('large',wasLarge);
    $('scope').value=saved.scope;focusOnly=saved.focusOnly;zoom=saved.zoom;panX=saved.panX;panY=saved.panY;
    $('tip').hidden=true;redraw();
  };
}
$('dialog').addEventListener('close',()=>{if(!$('dialog').open)returnMap?.();});
