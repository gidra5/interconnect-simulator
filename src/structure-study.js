'use strict';
// Aggregate structurally identical host leaves. Each switch represents itself
// and its attached endpoints, with one additional hop per endpoint.
function topologyStudy(L,g){
  const fabric=g.fabric,n=fabric.length,idx=new Int32Array(g.nodes.length).fill(-1);
  fabric.forEach((v,i)=>idx[v]=i);
  const base=new Map(),healthy=L.state(g),work=new Int32Array(n);
  const swEdges=[],ports=[];
  g.edges.forEach(({a,b},e)=>{
    const u=idx[a],v=idx[b];
    if(u<0||v<0)ports.push([u<0?a:b,Math.max(u,v),e]);
    else swEdges.push([u,v,e]);
  });
  // BFS from up to 32 switches at once. Each bit is a separate source.
  const seen=new Int32Array(n),front=new Int32Array(n),next=new Int32Array(n);
  function distances(adj,live,visit){
    for(let k=0;k<n;k+=32){
      seen.fill(0);front.fill(0);
      for(let i=k;i<Math.min(n,k+32);i++)if(live[i])seen[i]=front[i]=1<<(i-k);
      for(let depth=1;;depth++){
        let any=0;
        for(let i=0;i<n;i++)if(front[i]){
          const row=adj[i],bits=front[i];
          for(let j=0;j<row.length;j++)next[row[j]]|=bits;
        }
        for(let i=0;i<n;i++){
          let mask=next[i]&~seen[i];
          front[i]=mask;seen[i]|=mask;next[i]=0;any|=mask;
          if(i<=k)continue;
          if(i<k+32)mask&=(1<<(i-k))-1;
          while(mask){
            const bit=mask&-mask;
            visit(k+31-Math.clz32(bit),i,depth);
            mask^=bit;
          }
        }
        if(!any)break;
      }
    }
  }
  const orig=Array.from({length:n},()=>[]);
  for(const [a,b] of swEdges){orig[a].push(b);orig[b].push(a);}
  function healthyDist(a,b){
    if(a===b)return 0;
    if(!base.has(a)){
      const d=new Int32Array(n).fill(-1);
      d[a]=0;work[0]=a;let end=1;
      for(let i=0;i<end;i++){
        const v=work[i];
        for(const w of orig[v])if(d[w]<0){d[w]=d[v]+1;work[end++]=w;}
      }
      base.set(a,d);
    }
    return base.get(a)[b];
  }
  function summarize(st){
    const active=new Uint8Array(n),counts=new Int32Array(n),adj=Array.from({length:n},()=>[]);
    let N=0,R=0,S=0,attached=0,alive=0;
    for(let i=0;i<n;i++)N+=active[i]=+(st.nv[fabric[i]]!==Infinity);
    for(const [a,b,e] of swEdges)if(active[a]&&active[b]&&st.ne[e]!==Infinity){
      adj[a].push(b);adj[b].push(a);R++;
    }
    for(const [v,a,e] of ports)if(st.nv[v]!==Infinity){
      alive++;
      if(active[a]&&st.ne[e]!==Infinity){attached++;counts[a]++;R++;}
    }
    N+=alive;
    const isolated=alive-attached,cuts=L.cuts(adj,active),components=cuts.components+isolated;
    const critical=new Set(cuts.cut),label=new Int32Array(n).fill(-1);
    let main=-1,size=isolated?1:0,degree=0,links=0,multi=0;
    for(let a=0;a<n;a++)if(active[a]&&label[a]===-1){
      work[0]=a;label[a]=a;
      let end=1,vertices=0,peak=0,edges=0;
      for(let i=0;i<end;i++){
        const u=work[i],d=adj[u].length+counts[u];
        if(counts[u]&&d>=2)critical.add(u);
        peak=Math.max(peak,d);vertices+=1+counts[u];edges+=d+counts[u];
        for(const w of adj[u])if(label[w]===-1){label[w]=a;work[end++]=w;}
      }
      S=Math.max(S,peak);
      if(vertices>=2)multi++;
      if(vertices>size){size=vertices;main=a;degree=peak;links=edges/2;}
    }
    let sum=0,D=0,hops=0,diam=0,pairs=0,original=0;
    for(let i=0;i<n;i++){
      const c=counts[i];
      if(label[i]===main&&active[i]){sum+=c*c;D=Math.max(D,Math.min(c,2));}
      if(c>1){pairs+=c*(c-1)/2;hops+=c*(c-1);original+=c*(c-1);diam=2;}
    }
    distances(adj,active,(u,v,d)=>{
      const a=counts[u],b=counts[v],ab=a*b;
      if(label[u]===main){
        sum+=d*(a+1)*(b+1)+a+b+2*ab;
        D=Math.max(D,d+(a>0)+(b>0));
      }
      if(ab){
        pairs+=ab;hops+=ab*(d+2);diam=Math.max(diam,d+2);
        original+=ab*(healthyDist(u,v)+2);
      }
    });
    return finish({N,R,S,components,multi,isolated,critical:critical.size,bridges:cuts.bridges.length+attached,
      fabricCritical:cuts.cut.length,fabricBridges:cuts.bridges.length},size,links,degree,D,size>=2?2*sum/(size*(size-1)):null,pairs,hops,diam,original);
  }
  function finish(values,size,links,degree,D,mean,pairs,hops,diam,original){
    const {N,R,S,components}=values,ok=size>=2;
    return {...values,outside:Math.max(0,components-1),singletons:components-values.multi,isolatedSwitches:components-values.multi-values.isolated,inflation:original?(hops-original)/original:null,
      avgDegree:N?2*R/N:null,cycles:R-N+components,C:N*S,connected:+(N>=2&&components===1),
      largest:size,mainR:links,mainS:degree,D:ok?D:null,mean,Q:ok?2*mean/degree:null,
      load:ok?size*mean/links:null,CD:ok?size*degree*D:null,SD:ok?degree*D:null,
      hostMean:pairs?hops/pairs:null,hostD:pairs?diam:null,detour:pairs?(hops-original)/pairs:null};
  }
  // With dual attachment a host can bridge two switches in the physical graph,
  // but never forwards traffic in a route. Use the general graph routines.
  function dual(st){
    const m=L.metrics(g,st),live=new Uint8Array(g.nodes.length),adj=g.nodes.map(()=>[]);
    g.edges.forEach(({a,b},e)=>{
      if(st.nv[a]!==Infinity&&st.nv[b]!==Infinity&&st.ne[e]!==Infinity){adj[a].push(b);adj[b].push(a);}
    });
    let main=[],multi=0;
    for(let i=0;i<live.length;i++)if(!live[i]&&st.nv[i]!==Infinity){
      const q=[i];live[i]=1;
      for(const u of q)for(const v of adj[u])if(!live[v]){live[v]=1;q.push(v);}
      if(q.length>main.length)main=q;
      if(q.length>=2)multi++;
    }
    live.fill(0);for(const v of main)live[v]=1;
    const a=m.full.components===1?m.lecture:L.lecture(adj,live);
    let original=0;
    const groups=new Map();
    for(const v of g.hosts)if(adj[v].length){
      const id=g.adj[v].map(e=>L.other(g.edges[e],v)).join(',')+'|'+adj[v].join(',');
      if(!groups.has(id))groups.set(id,{v,n:0});
      groups.get(id).n++;
    }
    const classes=[...groups.values()];
    classes.forEach(({v,n},i)=>{
      const d=L.search(g,st,v).hops,b=L.search(g,healthy,v).hops;
      original+=n*(n-1);
      for(let j=i+1;j<classes.length;j++)if(d[classes[j].v]>=0)original+=n*classes[j].n*b[classes[j].v];
    });
    return finish({N:m.active,R:m.links,S:m.lecture.S,components:m.full.components,multi,isolated:m.isolated,
      critical:m.full.cut.length,bridges:m.full.bridges.length,fabricCritical:m.fabric.cut.length,fabricBridges:m.fabric.bridges.length},
      a.N,a.R,a.S,a.D,a.Ds,m.hosts.pairs,m.hosts.sum,m.hosts.diameter,original);
  }
  const measure=g.c.dual?dual:summarize;
  let clean;
  function point(mode,p,settings){
    const {seed,manual={},structureTrials:trials}=settings;
    if(!Number.isInteger(trials)||trials<1||trials>10000)throw Error('Choose 1–10,000 topology trials.');
    const rand=L.rng(mode==='profile'?seed:(seed+Math.imul(L.scenarios.indexOf(mode),0x9e3779b9))>>>0);
    const sum={},count={};
    for(let i=0;i<trials;i++){
      const st=mode==='profile'?L.recovery.sample(g,manual,settings,rand):L.snapshot(g,manual,mode,p,rand);
      const row=st.nv.includes(Infinity)||st.ne.includes(Infinity)?measure(st):(clean??=measure(healthy));
      for(const [k,v] of Object.entries(row))if(v!==null){
        sum[k]=(sum[k]||0)+v;count[k]=(count[k]||0)+1;
      }
    }
    const result={};
    for(const k of Object.keys(clean??=measure(healthy)))result[k]=count[k]?sum[k]/count[k]:null;
    result.hostTrials=count.hostMean||0;result.mainTrials=count.mean||0;
    return result;
  }
  return {measure,point};
}
if(typeof module!=='undefined')module.exports=topologyStudy;
