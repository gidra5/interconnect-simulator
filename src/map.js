// Canvas map. World coordinates are CSS pixels at fit-to-view zoom.
const canvas=$('canvas'), ctx=canvas.getContext('2d'), view=$('viewport');
const colors={compute:'#90aaca',leaf:'#079e93',spine:'#3273c7',core:'#233d67',route:'#5743ea',down:'#e23c59',risk:'#ec9413'};
let W,H,zoom=1,panX=0,panY=0,points=[],lines=[],labels=[],areas=[],aggregate=false,drag=null,frame,step=Infinity;
let transition=null;
let playing=false,cursor=0,focusOnly=false,autoFollow=false,activeStep=0,phase=0;
function domainIndex(v){const a=g.nodes[v].group;return a<0?g.groups.length-1-a:a;}
function inside(i){
  stopPlayer();$('tip').hidden=true;changeView(String(i),()=>redraw(true));
}
function syncScope(){
  const all=$('scope').value==='all';
  $('back').hidden=all;$('scopeFault').hidden=all||!!worker;
  $('scopeFault').textContent=all?'':mapTitle().replace('Core group ','Core ');
  $('heat').hidden=!!worker;
}
function localHosts(v){
  return g.adj[v].filter(e=>g.edges[e].kind==='access'&&g.adj[g.edges[e].a][0]===e).map(e=>g.edges[e].a);
}
function layout(){
  points=[];lines=[];labels=[];areas=[];
  const choice=$('scope').value, J=g.c.type==='J', count=g.groups.length, upper=56;
  aggregate=choice==='all'&&(g.groups[0].layers.length>0||g.nodes.length>270||count>9||g.c.leaves>5||g.c.spines>5||g.c.hosts>6||(!J&&g.c.width>6));
  const height=H-upper-10, center=upper+height/2;
  const put=(i,x,y,r)=>{points[i]={x,y,r,key:'v'+i,kind:g.nodes[i].kind,id:g.nodes[i].id};};
  const label=(x,y,text,key)=>labels.push({x,y,text,key});
  function row(nodes,y,left,width,r){
    const gap=width/nodes.length;
    nodes.forEach((v,j)=>put(v,left+(j+.5)*gap,y,Math.min(r,gap*.34)));
  }
  if(choice!=='all'){
    const i=+choice, group=g.groups[i], top=upper+height*.14;
    if(!group){
      const arr=g.cores[i-count];
      const links=new Set(arr.flatMap(v=>g.adj[v].map(e=>Lab.other(g.edges[e],v))));
      row(arr,upper+height*.17,30,W-60,10);
      label(W/2,upper+height*.17-32,'Core group '+(i-count+1),'g'+i);
      const gap=(W-20)/count;
      g.groups.forEach((group,j)=>{
        const spines=group.spines.filter(v=>links.has(v));
        const cols=Math.max(1,Math.ceil(Math.sqrt(spines.length*gap/(height*.32))));
        const pitch=Math.min(24,.83*gap/cols,.33*height/Math.ceil(spines.length/cols));
        const x=10+(j+.5)*gap;
        spines.forEach((v,k)=>put(v,x+(k%cols-(cols-1)/2)*pitch,upper+height*.57+Math.floor(k/cols)*pitch,Math.min(6,pitch*.32)));
        label(x,upper+height*.94,group.id,'g'+j);
      });
    }else{
      const gap=(W-48)/group.leaves.length, cols=Math.min(g.c.hosts,Math.ceil(Math.sqrt(g.c.hosts*gap/(height*.3))));
      const rows=Math.ceil(g.c.hosts/cols);
      const layers=[group.spines,...group.layers.slice().reverse(),group.leaves];
      const pitch=height*(group.layers.length ? .44 : .36)/(layers.length-1);
      layers.forEach((vs,k)=>{
        const y=top+pitch*k;
        row(vs,y,24,W-48,Math.min(8,pitch*.32));
        if(group.layers.length)label(13,y,''+(layers.length-k),'g'+i);
      });
      group.leaves.forEach((v,j)=>{
        const hosts=localHosts(v);
        const pitch=Math.min(24,.8*gap/cols,.29*height/rows);
        hosts.forEach((u,k)=>put(u,points[v].x+(k%cols-(cols-1)/2)*pitch,upper+height*.71+Math.floor(k/cols)*pitch,Math.min(6,pitch*.36)));
      });
      label(W/2,top-28,group.id+'  ·  Spines'+(group.layers.length?'  ·  '+group.layers.length+' added tiers':''),'g'+i);
      if(!group.aux)label(W/2,H-18,group.hosts.length+' compute nodes','g'+i);
    }
  }else if(J){
    const n=count;
    const radius=Math.min(94,(W-60)/(n>6?6:5),height/(n>6?5:4.45));
    const ry=n===1?0:aggregate?height/2-30:(height*.5-radius-3)/(n===6?.866:1);
    const rx=n===1?0:aggregate?W*.41:Math.min((W/2-radius-32),Math.max(ry*2.18,W*.31));
    for(let i=0;i<n;i++){
      const group=g.groups[i],a=Math.PI+i*2*Math.PI/n;
      const x=W/2+rx*Math.cos(a),y=center+ry*Math.sin(a);
      if(aggregate){
        const r=n===1?26:Math.max(4,Math.min(24,Math.PI*Math.min(ry,rx)*.81/n));
        points[g.nodes.length+i]={x,y,r,key:'g'+i,kind:'group',id:group.id==='Cluster'?'CL':group.id==='Admin'?'AD':group.id};
        continue;
      }
      const rad=radius, factor=Math.min(1.25,rad/68);
      areas.push({x,y,r:rad*.98,key:'g'+i});
      function orbit(nodes,offset,spread,r){
        nodes.forEach((v,j)=>{
          const b=a+((j+.5)/nodes.length-.5)*spread;
          put(v,x+rad*offset*Math.cos(b),y+rad*offset*Math.sin(b),r*factor);
        });
      }
      orbit(group.spines,-.54,2.45,6);
      orbit(group.leaves,.37,3.24,6.5);
      orbit(group.hosts,.84,3.1,Math.min(4.5,72/group.hosts.length));
      label(x,y,group.id,'g'+i);
    }
  }else{
    const gap=(W-28)/count,coreGap=(W-48)/g.cores.length;
    const cy=upper+height*.13;
    g.cores.forEach((a,i)=>{
      const x=24+(i+.5)*coreGap;
      if(aggregate)points[g.nodes.length+count+i]={x,y:cy,r:Math.min(20,coreGap*.34),kind:'group',id:'C'+(i+1),key:'g'+(i+count)};
      else{
        row(a,cy,x-coreGap*.33,coreGap*.66,8);
        label(x,cy-26,'Core '+(i+1),'g'+(count+i));
      }
    });
    g.groups.forEach((group,i)=>{
      const left=14+i*gap,x=left+gap/2;
      if(aggregate){
        points[g.nodes.length+i]={x,y:upper+height*.8,r:Math.min(22,gap*.39),kind:'group',id:group.id,key:'g'+i};
        return;
      }
      areas.push({x:left+3,y:upper+height*.42,w:gap-6,h:height*.56,key:'g'+i});
      row(group.spines,upper+height*.49,left+8,gap-16,6);
      row(group.leaves,upper+height*.69,left+8,gap-16,6);
      group.leaves.forEach((v,j)=>{
        const nodes=localHosts(v);
        const cols=Math.ceil(nodes.length/2), pitch=Math.min(13,(gap-16)/group.leaves.length/(cols+.2));
        nodes.forEach((u,k)=>put(u,points[v].x+(k%cols-(cols-1)/2)*pitch,upper+height*.82+Math.floor(k/cols)*pitch,Math.min(4,pitch*.36)));
      });
      label(x,upper+height*.95,group.id,'g'+i);
    });
  }
  syncScope();
  const domain=v=>{const i=g.nodes[v].group;return g.nodes.length+(i<0?count-1-i:i);};
  const mapped=v=>aggregate?domain(v):v;
  const pairs=new Map();
  const removed=new Set(st.excluded||[]),covered=new Set(st.covered||[]);
  const pathByEdge=new Map(result.paths.map(a=>[a.e,a]));
  for(let e=0;e<g.edges.length;e++){
    const {a,b,kind}=g.edges[e], u=mapped(a),v=mapped(b),p=points[u],q=points[v];
    if(!p||!q)continue;
    if(u===v){
      if(st.ne[e]+st.nv[a]+st.nv[b]===Infinity)p.internalDead=(p.internalDead||0)+1;
      if(st.ne[e])p.internalLoss=true;
      if(settings.overrides[e])p.loaded=true;
      continue;
    }
    const pair=Math.min(u,v)+':'+Math.max(u,v);
    let l=aggregate&&pairs.get(pair);
    if(!l){
      l={p,q,kind,key:'e'+e,ids:[],paths:[],dead:0,risk:0};
      pairs.set(pair,l);lines.push(l);
    }
    l.ids.push(e);
    if(covered.has('e'+e))l.covered=true;
    const t=pathByEdge.get(e);
    if(t)l.paths.push({from:mapped(t.from)===u,step:t.step});
    if(!isFinite(st.ne[e]+st.nv[a]+st.nv[b]))l.dead++;
    else if(st.ne[e])l.risk++;
    if(settings.overrides[e])l.loaded=true;
  }
  points.forEach((p,i)=>{
    const vertices=aggregate?members(i-g.nodes.length):[i];
    p.dead=vertices.filter(v=>!isFinite(st.nv[v])).length;
    p.removed=vertices.some(v=>removed.has(v));p.covered=vertices.some(v=>covered.has('v'+v));
    p.risk=p.internalLoss||vertices.some(v=>st.nv[v]>0&&isFinite(st.nv[v]));
    p.all=p.dead===vertices.length;
    p.root=vertices.includes(opt.root);
    p.dest=opt.mode==='unicast'&&vertices.includes(opt.target);
    p.used=Infinity;
  });
  for(const t of result.paths){
    for(const v of [t.from,t.to]){
      const p=points[mapped(v)];if(p)p.used=Math.min(p.used,t.step);
    }
  }
  $('legend').innerHTML=(aggregate?[['core','Group / island']]:[['compute','Compute'],['leaf','Leaf'],['spine','Spine'],...(!J?[['core','Core']]:[])])
    .concat([['route','Route'],['down','Failed'],['risk',aggregate?'Risk / partial':'Unreliable']])
    .concat(removed.size?[['removed','Excluded']]:[],covered.size?[['covered','Covered']]:[])
    .concat(Object.keys(settings.overrides).length?[['load','Traffic override']]:[])
    .map(([k,n])=>'<span><i class="mark '+k+'"></i>'+n+'</span>').join('');
  $('legend').classList.remove('heated');
  markTraffic();
}
function rect(x,y,w,h,r,fill,stroke){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function dot(x,y,r,fill,stroke,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function draw(){
  ctx.save();ctx.clearRect(0,0,W,H);
  ctx.translate(panX,panY);ctx.scale(zoom,zoom);
  const inv=1/Math.pow(zoom,.55);
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const a of areas){
    if(a.r)dot(a.x,a.y,a.r,'#f1f6fded','#dae5f3');
    else rect(a.x,a.y,a.w,a.h,13,'#f2f6fcea','#dbe6f2');
  }
  function stroke(l,color,w,dash=false){
    ctx.beginPath();ctx.moveTo(l.p.x,l.p.y);ctx.lineTo(l.q.x,l.q.y);
    ctx.lineWidth=w*inv;ctx.strokeStyle=color;
    if(dash)ctx.setLineDash([4*inv,3*inv]);
    ctx.stroke();if(dash)ctx.setLineDash([]);
  }
  for(const l of lines){
    if(focusOnly&&!l.paths.length)continue;
    const dense=lines.length>180;
    const global=['global','uplink'].includes(l.kind);
    if(l.tint&&!l.dead){
      ctx.globalAlpha=(dense?.105:.31)+l.heat**2*(dense?.33:.43);
      stroke(l,l.tint,1+1.15*l.heat);ctx.globalAlpha=1;
    }else stroke(l,global?(dense?'#91aaca50':'#99afcb92'):(dense?'#91abc271':'#9cb5d3b5'),global?1.25:1.15);
  }
  for(const l of lines){
    if(focusOnly&&!l.paths.length)continue;
    if(l.dead||l.risk)stroke(l,l.dead===l.ids.length?colors.down:colors.risk,1.9,true);
    else if(l.covered)stroke(l,'#008465',3);
    else if(l.loaded)stroke(l,'#c057b1',2.6,true);
  }
  for(const l of lines){
    const t=l.paths.find(x=>x.step<=step);
    if(!t)continue;
    const w=opt.mode==='unicast'?3.6:2.3;
    stroke(l,'#ffffffd9',w+3.2);if(l.tint)stroke(l,l.tint,w+2.3);stroke(l,colors.route,w);
    if(l.risk||l.dead)stroke(l,colors.risk,1.7,true);
    else if(l.loaded)stroke(l,'#dd61b5',1.9,true);
    const a=t.from?l.p:l.q,b=t.from?l.q:l.p;
    const len=Math.hypot(b.y-a.y,b.x-a.x);
    if(len>42*inv+a.r+b.r){
      ctx.save();ctx.translate(a.x*.45+b.x*.55,a.y*.45+b.y*.55);
      ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x));ctx.scale(inv,inv);
      ctx.beginPath();ctx.moveTo(6,0);ctx.lineTo(-5,-6);ctx.lineTo(-5,6);ctx.closePath();
      ctx.fillStyle=colors.route;ctx.fill();ctx.restore();
    }
  }
  for(const l of lines)if(l.bridges&&(!focusOnly||l.paths.length)){
    const x=(l.p.x+l.q.x)/2,y=(l.p.y+l.q.y)/2;
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);const h=(lines.length>200?1.65:2.5)*inv;
    rect(-h,-h,2*h,2*h,.5,'#243953','white');ctx.restore();
  }
  for(const a of labels){
    if((zoom>1.4&&$('scope').value!=='all')||focusOnly)continue;
    ctx.font='600 11px Segoe UI, Arial';
    const width=ctx.measureText(a.text).width+10;
    rect(a.x-width/2,a.y-9,width,18,5,'#f9fbffed');
    ctx.fillStyle='#425b7b';ctx.fillText(a.text,a.x,a.y);
  }
  points.forEach(p=>{
    const {x,y,kind}=p,on=p.used<=step&&isFinite(p.used),end=p.root||p.dest;
    if(focusOnly&&!isFinite(p.used)&&!end)return;
    const r=p.r+(end&&kind!=='group'?2:0);
    const fill=p.all?(p.removed?'#97a5bb':colors.down):p.covered?'#008465':on||end?colors.route:p.tint||colors[kind]||colors.core;
    if(on||end)dot(x,y,r+(end?6:3)*inv,'#7362f538',end?colors.route:null,1.4*inv);
    if(kind==='group'||kind==='compute')dot(x,y,r,fill,'white',1.2*inv);
    else{
      ctx.save();ctx.translate(x,y);
      if(kind==='spine')ctx.rotate(Math.PI/4);
      rect(-r,-r,r*2,r*2,Math.min(2,r),fill,'white');ctx.restore();
    }
    if(p.tint&&(on||end)&&!p.all)dot(x,y,r+1.35*inv,null,p.tint,2*inv);
    if(p.cuts)dot(x,y,r+3*inv,null,'#243953',1.4*inv);
    if(p.loaded)dot(x,y,r+5*inv,null,'#be48aa',2*inv);
    if(!p.all&&(p.risk||p.dead))dot(x,y,r+2*inv,null,colors.risk,2*inv);
    if(kind!=='group'&&((zoom>=2.4&&(kind!=='compute'||zoom>=6)&&!(autoFollow&&activeStep))||$('scope').value!=='all'&&(end||on)&&opt.mode==='unicast')){
      const size=10*inv;
      ctx.font='600 '+size+'px Consolas,monospace';
      const width=ctx.measureText(p.id).width+5*inv;
      const yy=y-r-10*inv;
      rect(x-width/2,yy-size*.69,width,size*1.38,3*inv,'#142541f2');
      ctx.fillStyle='white';ctx.fillText(p.id,x,yy);
    }
    if(kind==='group'){
      ctx.font='600 '+Math.min(12,r*.81)+'px Segoe UI, Arial';ctx.fillStyle='white';
      ctx.fillText(p.id,x,y,1.85*r);
    }else if(p.all){
      ctx.strokeStyle='white';ctx.lineWidth=1.3*inv;ctx.beginPath();
      for(const d of [-1,1]){ctx.moveTo(x-r*.5,y+r*.5*d);ctx.lineTo(x+r*.5,y-r*.5*d);}ctx.stroke();
    }
  });
  if(activeStep>0){
    for(const l of lines){
      const t=l.paths.find(a=>a.step===activeStep);if(!t)continue;
      const a=t.from?l.p:l.q,b=t.from?l.q:l.p;
      const x=a.x+(b.x-a.x)*phase,y=a.y+(b.y-a.y)*phase;
      dot(x,y,8*inv,'#15a89742');dot(x,y,4.7*inv,'#08b59e','white',1.7*inv);
    }
  }
  ctx.restore();
}
function redraw(reset=false){
  stopPlayer();transition=null;step=Infinity;cursor=result.max;activeStep=0;
  $('scrub').max=result.max;$('scrub').value=result.max;
  for(const id of ['scrub','playPause','prevHop','nextHop'])$(id).disabled=!result.max;
  txt('stepText',result.max?result.max+(opt.mode==='unicast'?' hops':' rounds'):'No route');
  $('follow').disabled=opt.mode!=='unicast';
  if(reset){zoom=1;panX=panY=0;}
  W=view.clientWidth;H=view.clientHeight;
  if(!W||!H)return;
  const px=Math.min(devicePixelRatio||1,2);
  canvas.width=W*px;canvas.height=H*px;ctx.setTransform(px,0,0,px,0,0);
  layout();draw();
}
function stopPlayer(){
  cancelAnimationFrame(frame);playing=false;
  html('playPause',icon('play'));
  document.querySelectorAll('#path .now').forEach(b=>b.classList.remove('now'));
}
function seek(position){
  const r=result;
  if(!r.max)return;
  cursor=Math.min(r.max,Math.max(0,position));
  step=Math.ceil(cursor);phase=cursor-Math.max(0,step-1);
  const i=Math.max(step-1,0),t=r.paths[i];
  const changed=step!==activeStep||cursor===0;
  activeStep=step;
  if(changed){
    $('scrub').value=step;
    const one=opt.mode==='unicast';
    const label=one?(step?g.nodes[t.from].id+' → '+g.nodes[t.to].id:g.nodes[opt.root].id):
      (step?r.paths.filter(a=>a.step===step).length+' transfers':'Ready');
    txt('stepText',step+' / '+r.max+'  ·  '+label);
    document.querySelectorAll('#path button').forEach((b,j)=>b.classList.toggle('now',j===step*2));
    if(autoFollow&&$('follow').checked&&one){
      const u=domainIndex(t.from),v=domainIndex(t.to);
      let choice=u===v?String(u):'all';
      if(g.nodes[t.from].kind==='core'||g.nodes[t.to].kind==='core')choice=String(Math.max(u,v));
      const flipped=$('scope').value!==choice;
      if(flipped)changeView(choice,()=>{zoom=1;panX=panY=0;layout();});
      const a=points[aggregate?g.nodes.length+u:t.from],b=points[aggregate?g.nodes.length+v:t.to];
      if(a&&b){
        const z=Math.max(.35,Math.min(2.3,(W-130)/(Math.abs(a.x-b.x)+45),(H-120)/(Math.abs(a.y-b.y)+36)));
        const x=W*.5-(a.x+b.x)*z/2,y=H*.54-(a.y+b.y)*z/2;
        if(flipped){zoom=1;panX=panY=0;}
        transition={x,y,z,fromX:panX,fromY:panY,fromZ:zoom};
      }
    }
  }
  if(transition&&autoFollow&&$('follow').checked){
    const a=transition;
    const f=playing&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(1,phase*3):1;
    const eased=f*f*(3-2*f);
    zoom=a.fromZ+(a.z-a.fromZ)*eased;
    panX=a.fromX+(a.x-a.fromX)*eased;
    panY=a.fromY+(a.y-a.fromY)*eased;
    if(f===1)transition=null;
  }
  draw();
}
function animate(follow=true,resume=false){
  stopPlayer();if(!result.max||worker)return;
  autoFollow=follow;playing=true;html('playPause',icon('pause'));
  if(!resume||cursor>=result.max)seek(0);
  let last=performance.now();
  function play(t){
    if(!playing)return;
    const dt=Math.min(100,Math.max(0,t-last));last=t;
    seek(cursor+dt*Number($('speed').value)/(follow?980:370));
    if(cursor<result.max)frame=requestAnimationFrame(play);
    else{
      stopPlayer();activeStep=0;
      if(autoFollow&&$('follow').checked&&opt.mode==='unicast'){
        changeView('all',()=>{panX=panY=0;zoom=1;layout();});
      }
      step=Infinity;draw();txt('stepText','Complete · '+result.max+(opt.mode==='unicast'?' hops':' rounds'));
    }
  }
  frame=requestAnimationFrame(play);
}
function jog(n){stopPlayer();autoFollow=true;activeStep=-1;seek(n);}
$('prevHop').onclick=()=>jog(Math.ceil(cursor)-1);
$('nextHop').onclick=()=>jog(Math.ceil(cursor)+1);
$('scrub').oninput=()=>jog(read('scrub'));
$('playPause').onclick=()=>playing?stopPlayer():animate(true,true);
$('focus').onclick=()=>{
  focusOnly=!focusOnly;
  $('focus').setAttribute('aria-pressed',focusOnly);
  $('focus').title=focusOnly?'Show whole network':'Show only the route';draw();
};
$('back').onclick=()=>inside('all');
$('scopeFault').onclick=()=>inspect('g'+$('scope').value);
function zoomAt(f,x=W/2,y=H/2){
  const next=Math.min(12,Math.max(.45,zoom*f));
  panX=x-(x-panX)*next/zoom;panY=y-(y-panY)*next/zoom;
  zoom=next;draw();
}
function hit(px,py){
  const x=(px-panX)/zoom,y=(py-panY)/zoom;
  const dist=p=>Math.hypot(p.x-x,p.y-y);
  let best=null,score=Infinity;
  points.forEach(p=>{
    const d=dist(p);
    if(focusOnly&&!isFinite(p.used)&&!p.root&&!p.dest)return;
    if(d<=p.r+4/zoom&&d<score){score=d;best=p;}
  });
  if(best)return best;
  if(!focusOnly&&!(zoom>1.4&&$('scope').value!=='all'))for(const a of labels)if(Math.abs(x-a.x)<22&&Math.abs(y-a.y)<9)return {key:a.key,id:a.text};
  score=5/zoom;
  for(const l of lines){
    if(focusOnly&&!l.paths.length)continue;
    const {p,q}=l,dx=q.x-p.x,dy=q.y-p.y;
    const t=((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy);
    if(t<=0||t>=1)continue;
    const d=dist({x:p.x+dx*t,y:p.y+dy*t});
    if(d<score){score=d;best=l;}
  }
  return best;
}
function zoomHere(ratio,x,y){
  autoFollow=false;
  if(ratio<1&&zoom*ratio<.7&&$('scope').value!=='all'){inside('all');return;}
  if(ratio>1&&zoom*ratio>1.8&&$('scope').value==='all'){
    const el=hit(x,y);
    const a=areas.find(b=>b.r?Math.hypot(b.x-(x-panX)/zoom,b.y-(y-panY)/zoom)<b.r:
      (x-panX)/zoom>b.x&&(x-panX)/zoom<b.x+b.w&&(y-panY)/zoom>b.y&&(y-panY)/zoom<b.y+b.h);
    const id=el?.key[0]==='g'?el.key:a?.key;
    if(id){inside(+id.slice(1));return;}
  }
  zoomAt(ratio,x,y);
}
canvas.onwheel=e=>{
  e.preventDefault();
  if(zoomMotion){
    if(($('scope').value==='all')===(e.deltaY>0))return;
    finishMotion();
  }
  zoomHere(e.deltaY<0?1.2:1/1.2,e.offsetX,e.offsetY);
};
canvas.onpointerdown=e=>{
  finishMotion();canvas.setPointerCapture(e.pointerId);drag={x:e.offsetX,y:e.offsetY,ox:panX,oy:panY};
  $('tip').hidden=true;
};
canvas.onpointermove=e=>{
  const x=e.offsetX,y=e.offsetY,tip=$('tip');
  if(drag){
    autoFollow=false;panX=drag.ox+x-drag.x;panY=drag.oy+y-drag.y;draw();return;
  }
  const a=hit(x,y);
  canvas.style.cursor=a?'pointer':'grab';
  tip.hidden=!a;
  if(a){
    tip.textContent=a.ids?.length>1?a.ids.length+' logical links · '+a.dead+' down':describe(a.key)+(a.key.startsWith('g')&&$('scope').value==='all'?' · Click to enter':'');
    if(a.kind==='group'){
      const group=g.groups[+a.key.slice(1)];
      tip.textContent=nameOf(a.key)+' · '+(group?group.hosts.length+' hosts · '+group.leaves.length+' leaves · '+group.spines.length+' spines':members(+a.key.slice(1)).length+' core switches')+
        '\n'+a.dead+' failed vertices · '+(a.internalDead||0)+' internal links unavailable\nClick to explore';
    }
    if(worker&&a.key[0]!=='g')tip.textContent=nameOf(a.key)+(a.dead||a.all?' · down':' · available');
    tip.textContent+=heatInfo(a);
    tip.style.left=Math.max(0,Math.min(x+14,W-tip.offsetWidth-5))+'px';
    tip.style.top=Math.max(0,Math.min(y+14,H-tip.offsetHeight-5))+'px';
  }
};
canvas.onpointerup=e=>{
  if(drag&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.y)<4){
    const a=hit(e.offsetX,e.offsetY);
    if(a?.key[0]==='g'&&$('scope').value==='all')inside(+a.key.slice(1));
    else if(worker){if(a)notify('Pause, then select Inspect sample to edit components.');}
    else if(a?.ids?.length>1)chooseFault(a.ids.map(i=>'e'+i));
    else if(a)inspect(a.key);
  }
  drag=null;
};
canvas.onpointercancel=()=>{drag=null;};
canvas.onpointerleave=()=>{$('tip').hidden=true;};
$('minus').onclick=()=>zoomHere(.8,W/2,H/2);$('plus').onclick=()=>zoomHere(1.25,W/2,H/2);
$('fit').onclick=()=>redraw(true);
$('expand').onclick=()=>{document.querySelector('.map').classList.toggle('large');redraw(true);};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('dialog').open&&document.querySelector('.large'))$('expand').click();
});
new ResizeObserver(()=>{if(g&&result&&view.clientWidth&&(W!==view.clientWidth||H!==view.clientHeight))redraw(true);}).observe(view);
