/* Interconnect graph engine. No DOM dependencies. All edge IDs are undirected. */
"use strict";
const Lab = (() => {
  const demo = {groups:6, leaves:3, spines:3, hosts:4, spare:0};
  const presets = {
    J: {
      demo:{...demo, type:'J', width:2, extra:false},
      reference:{type:'J',groups:25,leaves:15,spines:16,hosts:16,width:16,extra:true,spare:116}
    },
    M: {
      demo:{...demo,type:'M',width:3,perCore:2},
      reference:{type:'M',groups:7,leaves:10,spines:8,hosts:16,width:5,perCore:9,spare:0}
    }
  };
  for(const [type,p] of Object.entries(presets)){
    const J=type==='J';
    p.small={...p.demo,groups:3,leaves:2,spines:2,hosts:3,width:1};
    p.campus={...p.demo,groups:8,leaves:8,spines:8,hosts:16,width:4,...(J?{}:{perCore:4})};
    p.large={...p.campus,groups:32,leaves:16,spines:16,width:J?12:6};
    p.protected={...p.demo,dual:true};
    p.efficient={...p.reference,dual:true,...(J?{width:8}:{width:2,ratio:4})};
    p.fullDual={...p.reference,dual:true,...(J?{width:4,trunk:4}:{perCore:4})};
    p.sparse={...p.demo,width:1,...(J?{}:{perCore:1,ratio:4})};
  }
  function check(ok,msg){ if(!ok) throw new Error(msg); }
  function integer(n,lo,hi,label){
    check(Number.isInteger(n)&&n>=lo&&n<=hi,label+' must be an integer from '+lo+' to '+hi+'.');
  }
  const baseDepth=c=>c.type==='J'?2:3;
  const tiers=c=>c.depth??baseDepth(c);
  const maxDepth=c=>baseDepth(c)+Math.min(4,Math.max(1,Math.ceil(Math.log2(c.leaves))));
  const edgeLoad=a=>a.R&&a.Ds!=null?a.N*a.Ds/a.R:null;
  function validate(c){
    check(c && ['J','M'].includes(c.type),'Unknown topology.');
    integer(c.groups,1,48,'Group count');
    integer(c.leaves,1,24,'Leaves');
    integer(c.spines,1,24,'Spines');
    integer(c.hosts,1,32,'Hosts per leaf');
    integer(tiers(c),baseDepth(c),maxDepth(c),'Switch tiers');
    integer(c.bank??4,1,8,'Switches per bank');
    if(c.depth!==undefined||c.radix!==undefined)integer(c.radix,1,4096,'Physical ports per switch');
    integer(c.width,1,c.type==='J'?c.spines:12,c.type==='J'?'Links per group pair':'Core groups');
    if(c.type==='M') integer(c.perCore,1,12,'Switches per core group');
    else check(typeof c.extra==='boolean','Invalid auxiliary group setting.');
    check(c.dual===undefined||typeof c.dual==='boolean','Invalid access setting.');
    if(c.dual)check(c.leaves>=2,'Dual attachment needs at least two leaves.');
    if(c.ratio!==undefined)check([1,2,4].includes(c.ratio),'Invalid island contention.');
    if(c.trunk!==undefined)check([1,2,4].includes(c.trunk),'Invalid global bandwidth.');
    const capacity=c.groups*c.leaves*c.hosts;
    if(c.synthesis)Synth.validate({...c.synthesis,n:c.groups});
    integer(c.spare,0,Math.max(0,capacity-2),'Vacant positions');
    integer(capacity-c.spare,2,20000,'Compute count');
  }
  function build(c){
    validate(c);
    const J=c.type==='J', nodes=[], edges=[], adj=[], groups=[], cores=[], lookup=new Map(), hosts=[];
    function node(id,kind,group){
      const v=nodes.length;
      nodes.push({id,kind,group}); adj.push([]); lookup.set(id,v);
      return v;
    }
    function link(a,b,kind,gbps){
      const i=edges.length;
      edges.push({a,b,kind,gbps,id:nodes[a].id+'–'+nodes[b].id});
      adj[a].push(i); adj[b].push(i);
    }
    // Distribute vacancies. Hosts never act as forwarding switches.
    const slots=c.leaves*c.groups, base=c.hosts-Math.floor(c.spare/slots);
    const num=(i,n=2)=>String(i+1).padStart(n,'0');
    for(let i=0;i<c.groups+(J&&c.extra?2:0);i++){
      const aux=i>=c.groups;
      const id=aux?(i===c.groups?'Cluster':'Admin'):(J?'G':'I')+num(i);
      const g={id,aux,spines:[],leaves:[],hosts:[],members:[]};
      groups.push(g);
      for(let s=0;s<c.spines;s++) g.spines.push(node(id+'.S'+num(s),'spine',i));
      for(let l=0;l<c.leaves;l++){
        const v=node(id+'.L'+num(l),'leaf',i);
        g.leaves.push(v);
        if(tiers(c)===baseDepth(c))for(const w of g.spines) link(v,w,'local',c.hosts*800/c.spines);
        if(aux)continue;
        const count=base-Number(l*c.groups+i<c.spare%slots);
        for(let h=0;h<count;h++){
          const u=node('N'+num(hosts.length,4),'compute',i);
          hosts.push(u); g.hosts.push(u); link(u,v,'access',c.dual?400:800);
        }
      }
      if(c.dual)for(const u of g.hosts){
        const primary=edges[adj[u][0]].b;
        link(u,g.leaves[(g.leaves.indexOf(primary)+1)%c.leaves],'access',400);
      }
      // Local Clos stages. Two adjacent banks feed one bank at the next tier.
      g.layers=[];
      let below=g.leaves.map(v=>[v]);
      for(let k=0;k<tiers(c)-baseDepth(c);k++){
        const banks=Array.from({length:Math.ceil(below.length/2)},(_,b)=>
          Array.from({length:c.bank??4},(_,r)=>node(id+'.A'+(k+1)+'.'+num(b)+'.'+num(r),'spine',i)));
        below.forEach((children,b)=>{for(const v of children)for(const w of banks[b>>1])link(v,w,'local',400);});
        g.layers.push(banks.flat());below=banks;
      }
      if(g.layers.length)for(const v of g.layers.at(-1))for(const w of g.spines)link(v,w,'local',400);
      g.members=[...g.spines,...g.layers.flat(),...g.leaves,...g.hosts];
    }
    if(J){
      // One link per selected rail and pair, with a symmetric rotating offset.
      for(let i=0;i<groups.length;i++)for(let j=0;j<i;j++)for(let t=0;t<c.width;t++){
        const s=(i+j+t)%c.spines;
        link(groups[i].spines[s],groups[j].spines[s],'global',400*(c.trunk??1));
      }
    }else{
      const fan=Math.min(4,c.perCore);
      for(let k=0;k<c.width;k++){
        const row=[];
        for(let p=0;p<c.perCore;p++)row.push(node('C'+num(k)+'.K'+num(p),'core',-1-k));
        cores.push(row);
        // 2:1 island contention. Identical stripes across islands give 6-hop paths.
        for(const g of groups)g.spines.forEach((v,s)=>{
          for(let t=0;t<fan;t++)link(v,row[(s*fan+t+k)%row.length],'uplink',
            c.leaves*c.hosts*800/((c.ratio??2)*c.spines*c.width*fan));
        });
      }
    }
    // Extend the existing fabric, leaving auxiliary and core groups unchanged.
    if(c.synthesis){
      const pattern=Synth.pattern({...c.synthesis,n:c.groups});
      for(const {a,b,kind} of pattern.edges){
        const u=groups[a].spines[0],v=groups[b].spines[1%c.spines];
        if(adj[u].some(i=>other(edges[i],u)===v))continue;
        link(u,v,'global',400);edges.at(-1).synthesis=kind;
      }
    }
    // A compact second index keeps repeated outage simulations off the object graph.
    const offsets=new Int32Array(nodes.length+1), to=new Int32Array(edges.length*2);
    const ids=new Int32Array(to.length), host=new Uint8Array(nodes.length);
    let pos=0;
    for(let v=0;v<nodes.length;v++){
      offsets[v]=pos;
      host[v]=+(nodes[v].kind==='compute');
      for(const i of adj[v]){to[pos]=other(edges[i],v);ids[pos++]=i;}
    }
    offsets[nodes.length]=pos;
    const fabric=nodes.map((_,i)=>i).filter(i=>!host[i]);
    const external=edges.map((_,i)=>i).filter(i=>['global','uplink'].includes(edges[i].kind));
    const net={c:{...c},nodes,edges,adj,groups,cores,hosts,lookup,offsets,to,ids,host,fabric,external};
    if(c.radix!==undefined){
      const peak=inventory(net).maxPorts;
      check(peak<=c.radix,'Needs '+peak+' physical ports on one switch. Limit is '+c.radix+'. Adjust the layout or port limit.');
    }
    return net;
  }
  const other=(e,v)=>e.a===v?e.b:e.a;
  const key=(type,i)=>type+String(i);
  // Probabilities are per component per operation. A group fault is a shared event.
  function state(g,faults={},sample=null){
    const nv=new Float64Array(g.nodes.length), ne=new Float64Array(g.edges.length);
    for(const [id,p] of Object.entries(faults)){
      check(/^[veg](0|[1-9]\d*)$/.test(id)&&Number.isFinite(p)&&p>=0&&p<=1,'Invalid fault.');
      const k=id[0], i=Number(id.slice(1));
      check(i<(k==='v'?nv.length:k==='e'?ne.length:g.groups.length+g.cores.length),'Fault outside graph.');
      if(k==='g')check(p===1,'Use a hard fault for a shared domain.');
      if(p===0|| (sample&&p<1&&sample()>=p))continue;
      const risk=sample||p===1?Infinity:-Math.log1p(-p);
      if(k==='g')for(const v of (g.groups[i]?.members||g.cores[i-g.groups.length]))nv[v]=Infinity;
      else if(k==='v')nv[i]=Math.max(nv[i],risk);
      else ne[i]=risk;
    }
    return {nv,ne};
  }
  function heapPush(q,item){
    let k=q.length; q.push(item);
    while(k){
      const p=(k-1)>>1;
      if(!less(item,q[p]))break;
      q[k]=q[p];k=p;
    }
    q[k]=item;
  }
  const less=(a,b)=>a[0]<b[0]||(a[0]===b[0]&&a[1]<b[1]);
  function heapPop(q){
    const item=q[0], last=q.pop();
    if(q.length){
      let i=0;
      while(i*2+1<q.length){
        let k=i*2+1;
        if(k+1<q.length&&less(q[k+1],q[k]))k++;
        if(!less(q[k],last))break;
        q[i]=q[k];i=k;
      }
      q[i]=last;
    }
    return item;
  }
  const defaults={kib:64,hop:.25,remote:.65,load:0,limit:0,deadline:0,
    work:1,serial:.01,efficiency:60,syncs:1,overrides:{}};
  const policies=['safe','short','delay','wide','bounded'];
  function workload(params={},g){
    const t={...defaults,...params};
    for(const [k,min,max] of [
      ['kib',.001,1e9],['hop',0,1e6],['remote',0,1e6],['load',0,99.99],
      ['limit',0,1e9],['deadline',0,1e15],['work',.000001,1e12],
      ['serial',0,100],['efficiency',.001,100]]){
      check(Number.isFinite(t[k])&&t[k]>=min&&t[k]<=max,k+' must be between '+min+' and '+max+'.');
    }
    integer(t.syncs,0,1000000000,'Communication operations');
    check(t.overrides&&Object.getPrototypeOf(t.overrides)===Object.prototype,'Invalid link constraints.');
    for(const [id,x] of Object.entries(t.overrides)){
      check(/^(0|[1-9]\d*)$/.test(id)&&(!g||g.edges[id])&&x&&
        Number.isFinite(x.load)&&x.load>=0&&x.load<=99.99&&
        Number.isFinite(x.delay)&&x.delay>=0&&x.delay<=1e6,'Invalid link constraints.');
    }
    return t;
  }
  function channel(g,i,t){
    const e=g.edges[i], local=t.overrides[i];
    const rate=e.gbps*(1-t.load/100)*(1-(local?.load||0)/100);
    const base=(e.kind==='global'||e.kind==='uplink'?t.remote:t.hop)+(local?.delay||0);
    const serialization=t.kib*8.192/rate;
    return {rate,base,serialization,delay:base+serialization};
  }
  function search(g,st,root,safe=false,strategy,settings={}){
    const policy=strategy??(safe?'safe':'short'),t=workload(settings,g);
    check(policies.includes(policy),'Unknown routing policy.');
    const {adj,edges}=g,{nv,ne}=st,n=adj.length;
    const parent=new Int32Array(n).fill(-1), hops=new Int32Array(n).fill(-1);
    const risk=new Float64Array(n).fill(Infinity),score=new Float64Array(n).fill(Infinity);
    const weighted=policy!=='short',queue=weighted?[]:new Int32Array(n);
    if(nv[root]!==Infinity){
      risk[root]=nv[root]; hops[root]=0;
      score[root]=policy==='safe'?risk[root]:policy==='wide'?-Infinity:0;
      let start=0,end=0;
      if(weighted)heapPush(queue,[score[root],0,root]);else queue[end++]=root;
      while(weighted?queue.length:start<end){
        let v;
        if(weighted){
          const [r,d,x]=heapPop(queue);
          if(r!==score[x]||d!==hops[x])continue;
          v=x;
        }else v=queue[start++];
        if(v!==root&&g.host[v])continue;
        for(const i of adj[v]){
          if(ne[i]===Infinity)continue;
          const w=other(edges[i],v);
          if(nv[w]===Infinity||(!weighted&&hops[w]!==-1))continue;
          const r=risk[v]+ne[i]+nv[w],d=hops[v]+1;
          let cost=policy==='safe'?r:d;
          if(policy==='wide')cost=Math.max(score[v],-channel(g,i,t).rate);
          if(policy==='delay'||policy==='bounded'){
            const link=channel(g,i,t);
            cost=score[v]+link.delay;
            if(policy==='bounded'&&(link.rate<t.limit||(t.deadline>0&&cost>t.deadline)))continue;
          }
          if(weighted&&(cost>score[w]||(cost===score[w]&&d>=hops[w])))continue;
          score[w]=cost;risk[w]=r;hops[w]=d;parent[w]=i;
          if(weighted)heapPush(queue,[cost,d,w]);else queue[end++]=w;
        }
      }
    }
    return {parent,hops,risk,score};
  }
  function route(g,st,{root,target,mode,safe,policy,settings}){
    check(g.nodes[root]?.kind==='compute'&&['unicast','broadcast','gather'].includes(mode),'Choose a valid source and mode.');
    const one=mode==='unicast', gather=mode==='gather';
    check(one||policy!=='bounded','Rate and delay constrained search is for 1-to-1 routes.');
    if(one)check(g.nodes[target]?.kind==='compute'&&root!==target,'Choose two different compute nodes.');
    const tree=search(g,st,root,safe,policy,settings), {parent,hops}=tree;
    const selected=new Set(), paths=[], steps=[], missing=[];
    let max=0,total=0, cost=st.nv[root];
    for(const v of one?[target]:g.hosts){
      if(v===root)continue;
      if(hops[v]<0){missing.push(v);continue;}
      max=Math.max(max,hops[v]);total+=hops[v];
      let x=v;
      while(x!==root&&!selected.has(parent[x])){
        const e=parent[x], y=other(g.edges[e],x);
        cost+=st.ne[e]+st.nv[x];
        selected.add(e);
        paths.push({e,from:gather?x:y,to:gather?y:x,level:hops[x]});
        x=y;
      }
    }
    for(const a of paths)a.step=gather?max-a.level+1:a.level;
    paths.sort((a,b)=>a.step-b.step);
    if(one&&paths.length)steps.push(root,...paths.map(a=>a.to));
    const goal=one?1:g.hosts.length-1, reached=goal-missing.length;
    let reason='';
    if(st.nv[root]===Infinity)reason='Root is offline';
    else if(one&&st.nv[target]===Infinity)reason='Destination is offline';
    else if(!reached)reason=policy==='bounded'&&search(g,st,root).hops[target]>=0?'Limits infeasible':'No working path';
    else if(missing.length)reason='Partial delivery';
    return {paths,steps,missing,max,mean:reached?total/reached:null,goal,reached,reason,
      success:reached?Math.exp(-cost):0,tree};
  }


  // Dependencies in the tree determine completion time. A gather concatenates each
  // sender's contribution without compression. Independent links can run in parallel.
  function performanceModel(g,r,opt){
    const t=workload(opt.settings,g),gather=opt.mode==='gather',n=g.nodes.length;
    const ready=new Float64Array(n), units=new Uint32Array(n);
    const schedule=[];
    let bottleneck=null,latency=0,rate=Infinity,wire=0,busy=0;
    for(const a of r.paths){
      const c=channel(g,a.e,t);
      const copies=gather?(units[a.from]||1):1;
      const time=c.base+c.serialization*copies;
      const finish=ready[a.from]+time;
      ready[a.to]=Math.max(ready[a.to],finish);
      if(gather)units[a.to]+=copies;
      if(c.rate/copies<rate){rate=c.rate/copies;bottleneck=a.e;}
      latency=Math.max(latency,finish);
      wire+=copies*t.kib; busy+=time;
      schedule.push({...a,...c,copies,time,finish});
    }
    const users=r.reached+1;
    // Scale the per-host peak linearly from the reference figures in the assignment.
    const perHost=g.c.type==='J'?1626.28/5884:313.32/1120;
    const reachable=r.tree.hops[opt.root]<0?0:g.hosts.reduce((sum,v)=>sum+(r.tree.hops[v]>=0?1:0),0);
    const clusterPeak=reachable*perHost;
    if(!r.reached)return {reachable,clusterPeak,schedule,latency:null,rate:null,bottleneck:null,passes:false,users:0};
    const computeSeconds=t.work/(perHost*t.efficiency/100)*(t.serial/100+(1-t.serial/100)/users);
    const networkSeconds=t.syncs*latency/1e6;
    const seconds=computeSeconds+networkSeconds;
    return {schedule,latency,rate,bottleneck,wire,busy,reachable,clusterPeak,users,
      computeSeconds,networkSeconds,seconds,effective:t.work/seconds,
      goodput:t.kib*8.192/latency,passes:!r.missing.length&&rate>=t.limit&&(!t.deadline||latency<=t.deadline)};
  }

  // Iterative Tarjan low links, optionally on the switch fabric alone.
  function cuts(adj,include){
    const n=adj.length, tin=new Int32Array(n), low=new Int32Array(n),
      parent=new Int32Array(n).fill(-1), child=new Int32Array(n),
      pos=new Int32Array(n), cut=new Set(), bridges=[];
    let clock=0,components=0;
    for(let u=0;u<n;u++){
      if(!include[u]||tin[u])continue;
      components++;
      let v=u;
      tin[v]=low[v]=++clock;
      while(v!==-1){
        if(pos[v]<adj[v].length){
          const w=adj[v][pos[v]++];
          if(!include[w]||w===parent[v])continue;
          if(tin[w])low[v]=Math.min(low[v],tin[w]);
          else{
            parent[w]=v;child[v]++;tin[w]=low[w]=++clock;v=w;
          }
        }else{
          const p=parent[v];
          if(p<0){if(child[v]>1)cut.add(v);}
          else{
            if(parent[p]>=0&&low[v]>=tin[p])cut.add(p);
            if(low[v]>tin[p])bridges.push([p,v]);
            low[p]=Math.min(low[p],low[v]);
          }
          v=p;
        }
      }
    }
    return {cut:[...cut],bridges,components};
  }
  // The lecture treats every vertex as a possible intermediate point. Collapse
  // vertices with identical open neighborhoods. Within a nonempty class of
  // twins the distance is 2. Between classes each distance occurs sizeA*sizeB times.
  function lecture(adj,live=null,known=null){
    const vertices=[];
    let S=0,R=0;
    for(let v=0;v<adj.length;v++)if(!live||live[v]){
      vertices.push(v);S=Math.max(S,adj[v].length);R+=adj[v].length;
    }
    R/=2;
    const N=vertices.length,C=N*S;
    function finish(D,Ds){
      const T=Ds===null||!S?null:2*Ds/S;
      return {N,R,S,D,Ds,T,Q:T,C,CD:D===null?null:D*C,SD:D===null?null:S*D};
    }
    if(N<2)return finish(N?0:null,null);
    const pairs=N*(N-1)/2;
    if(known)return known.pairs===pairs?finish(known.diameter,known.mean):finish(null,null);
    const groups=new Map(),index=new Int32Array(adj.length),sizes=[],reps=[];
    for(const v of vertices){
      if(!adj[v].length)return finish(null,null);
      const key=adj[v].slice().sort((a,b)=>a-b).join(',');
      if(!groups.has(key)){groups.set(key,reps.length);reps.push(v);sizes.push(0);}
      index[v]=groups.get(key);sizes[index[v]]++;
    }
    const net=reps.map(v=>[...new Set(adj[v].map(u=>index[u]))]);
    const n=net.length,q=new Int32Array(n),dist=new Int32Array(n);
    let sum=0,D=0;
    for(let i=0;i<n;i++){
      if(sizes[i]>1){sum+=sizes[i]*(sizes[i]-1);D=Math.max(D,2);}
      dist.fill(-1);dist[i]=0;q[0]=i;
      let end=1;
      for(let k=0;k<end;k++){
        const u=q[k];
        for(const v of net[u])if(dist[v]===-1){
          dist[v]=dist[u]+1;q[end++]=v;
          if(v>i){sum+=dist[v]*sizes[i]*sizes[v];D=Math.max(D,dist[v]);}
        }
      }
      if(end!==n)return finish(null,null);
    }
    return finish(D,sum/pairs);
  }
  function metrics(g,st){
    const n=g.nodes.length, adj=Array.from({length:n},()=>[]);
    let active=0, links=0, liveHosts=0, isolated=0;
    const live=new Uint8Array(n),sw=new Uint8Array(n);
    for(let i=0;i<n;i++)if(st.nv[i]!==Infinity){
      active++;live[i]=1;
      if(g.nodes[i].kind==='compute')liveHosts++;else sw[i]=1;
    }
    g.edges.forEach(({a,b},i)=>{
      if(live[a]&&live[b]&&st.ne[i]!==Infinity){adj[a].push(b);adj[b].push(a);links++;}
    });
    const full=cuts(adj,live), fabric=cuts(adj,sw);
    full.singletons=adj.reduce((total,row,i)=>total+Number(live[i]&&!row.length),0);
    full.multi=full.components-full.singletons;
    full.outside=Math.max(0,full.components-1);
    // A class of endpoints with identical working attachments has identical
    // distances to all other classes. A host must never bridge two switches.
    const net=adj.map(row=>row.filter(i=>sw[i])), classes=new Map();
    for(const u of g.hosts)if(live[u]){
      const leaves=adj[u];
      if(!leaves.length){isolated++;continue;}
      const id=leaves.length===1?leaves[0]:n+Math.min(...leaves)*n+Math.max(...leaves);
      if(!classes.has(id))classes.set(id,{leaves,size:0});
      classes.get(id).size++;
    }
    const all={pairs:0,sum:0,diameter:null}, hosts={...all}, hist=[];
    function add(count,d,compute){
      if(!count)return;
      all.pairs+=count;all.sum+=count*d;all.diameter=Math.max(all.diameter,d);
      if(compute){
        hosts.pairs+=count;hosts.sum+=count*d;hosts.diameter=Math.max(hosts.diameter,d);
        hist[d]=(hist[d]||0)+count;
      }
    }
    const dist=new Int32Array(n),q=new Int32Array(n);
    function from(sources,offset){
      dist.fill(-1);
      let end=0;
      for(const u of sources){dist[u]=offset;q[end++]=u;}
      for(let k=0;k<end;k++){
        const v=q[k];
        for(const w of net[v])if(dist[w]===-1){dist[w]=dist[v]+1;q[end++]=w;}
      }
      return end;
    }
    const switches=g.fabric.filter(v=>sw[v]), types=[...classes.values()];
    for(const v of switches){
      const end=from([v],0);
      for(let k=0;k<end;k++)if(q[k]>v)add(1,dist[q[k]],false);
    }
    types.forEach(({leaves,size},i)=>{
      const end=from(leaves,1);
      for(let k=0;k<end;k++)add(size,dist[q[k]],false);
      add(size*(size-1)/2,2,true);
      for(let j=i+1;j<types.length;j++){
        const other=types[j];let best=Infinity;
        for(const v of other.leaves)if(dist[v]>=0)best=Math.min(best,dist[v]+1);
        if(best<Infinity)add(size*other.size,best,true);
      }
    });
    const largest=observe(g,st,g.hosts[0],g.hosts[1]).largest;
    for(const v of [all,hosts])v.mean=v.pairs?v.sum/v.pairs:null;
    return {active,links,liveHosts,isolated,full,fabric,all,hosts,hist,largest,
      lecture:lecture(adj,live,g.c.dual?null:all),
      avgDegree:active?2*links/active:null,cycles:links-active+full.components,
      pairAvailability:2*hosts.pairs/(g.hosts.length*(g.hosts.length-1))};
  }
  function rng(seed){
    if(seed && typeof seed==='object')return fabricStreams(seed);
    let a=seed>>>0;
    const draw=()=>{
      a=(a+0x6D2B79F5)>>>0;
      let t=Math.imul(a^(a>>>15),1|a);
      t^=t+Math.imul(t^(t>>>7),61|t);
      return ((t^(t>>>14))>>>0)/4294967296;
    };
    draw.cursor=()=>a;
    return draw;
  }
  const scenarios=['baseline','compute','switch','link','global','domain','mixed'];
  const connectivityScenarios=[...scenarios,'rack','region'];
  const pairedScenarios=['randomSwitch','busySwitch','randomLink','busyLink'];
  // Keep the outage count, tied ranks and manual faults on separate streams.
  // Recording all three positions lets playback reconstruct any trial directly.
  function fabricStreams(seed,mode){
    const family=mode?.endsWith('Switch')?1:mode==='internal'?3:2;
    const draw=rng(seed.count??(seed^Math.imul(family,0x9e3779b9)));
    draw.order=rng(seed.order??(seed^0x5a5a34ef));
    draw.manual=rng(seed.manual??(seed^0x76f2a9cb));
    const cursor=draw.cursor;
    draw.cursor=()=>({count:cursor(),order:draw.order.cursor(),manual:draw.manual.cursor()});
    return draw;
  }
  const fabricCache=new WeakMap();
  function fabricModel(g){
    if(!fabricCache.has(g)){
      const links=[];
      g.edges.forEach((e,i)=>{if(e.kind!=='access')links.push(i);});
      fabricCache.set(g,{links});
    }
    return fabricCache.get(g);
  }
  function busiestFirst(g,mode,order){
    const model=fabricModel(g),switches=mode==='busySwitch';
    const units=switches?g.fabric:model.links;
    // Sort load classes once, then shuffle only the order within each class.
    if(!model[mode]){
      model.traffic??=(typeof pathTraffic==='function'?pathTraffic:require('./heat'))(g,state(g),Infinity);
      const values=switches?model.traffic.nodes:model.traffic.edges;
      const weight=i=>Math.round(values[i]*1e6);
      const sorted=units.slice().sort((a,b)=>weight(b)-weight(a));
      const start=[],bucket=new Int32Array(values.length);
      sorted.forEach((u,i)=>{
        if(!i||weight(u)!==weight(sorted[i-1]))start.push(i);
        bucket[u]=start.length-1;
      });
      model[mode]={start,bucket};
    }
    const {start,bucket}=model[mode],offset=start.slice(),out=new Int32Array(units.length);
    const perm=units.slice();
    for(let i=perm.length-1;i>0;i--){
      const j=Math.floor(order()*(i+1));
      [perm[i],perm[j]]=[perm[j],perm[i]];
    }
    for(const u of perm)out[offset[bucket[u]]++]=u;
    return out;
  }
  const outageCache=new WeakMap();
  function outageDomains(g){
    if(outageCache.has(g))return outageCache.get(g);
    const rack=[],region=[];
    let i=0;
    for(const group of g.groups)if(!group.aux){
      // A second access link does not move a host to a second physical rack.
      const homes=new Map(group.leaves.map(v=>[v,[v]]));
      for(const v of group.hosts)homes.get(other(g.edges[g.adj[v][0]],v)).push(v);
      for(const members of homes.values())if(members.length>1)rack.push(members);
      if(i++%2===0)region.push([]);
      region.at(-1).push(...group.members);
    }
    const domains={rack,region};
    outageCache.set(g,domains);
    return domains;
  }
  function domainSeed(seed,mode){
    return seed^Math.imul(mode==='rack'?4:5,0x9e3779b9);
  }
  function scratch(g){
    const n=g.nodes.length;
    return {queue:new Int32Array(n),d:new Int32Array(n),labels:new Int32Array(n),
      st:{nv:new Float64Array(n),ne:new Float64Array(g.edges.length)}};
  }
  function snapshot(g,faults,scenario,p,rand,reuse,manual=Object.keys(faults).length>0){
    const st=reuse&&!manual?reuse.st:state(g,faults,rand.manual||rand), {nv,ne}=st;
    if(reuse&&!manual){nv.fill(0);ne.fill(0);}
    if(scenario==='internal'){
      for(const v of g.fabric)if(rand()<p)nv[v]=Infinity;
      for(const e of fabricModel(g).links)if(rand()<p)ne[e]=Infinity;
      return st;
    }
    if(pairedScenarios.includes(scenario)){
      const switches=scenario.endsWith('Switch'),targeted=scenario.startsWith('busy');
      const units=switches?g.fabric:fabricModel(g).links,loss=switches?nv:ne;
      let count=0;
      for(const u of units)if(rand()<p){
        count++;
        if(!targeted)loss[u]=Infinity;
      }
      if(targeted){
        const ranked=busiestFirst(g,scenario,rand.order||rand);
        for(let i=0;i<count;i++)loss[ranked[i]]=Infinity;
      }
      return st;
    }
    if(scenario==='rack'||scenario==='region'){
      for(const members of outageDomains(g)[scenario])if(rand()<p)for(const v of members)nv[v]=Infinity;
    }else if(scenario==='domain'){
      for(const group of g.groups)if(rand()<p)for(const v of group.members)nv[v]=Infinity;
      for(const row of g.cores)if(rand()<p)for(const v of row)nv[v]=Infinity;
    }
    if(scenario==='mixed'){
      for(let v=0;v<nv.length;v++)if(rand()<p)nv[v]=Infinity;
    }else if(scenario==='compute'||scenario==='switch'){
      const eligible=scenario==='compute'?g.hosts:g.fabric;
      for(let i=0;i<eligible.length;i++)if(rand()<p)nv[eligible[i]]=Infinity;
    }
    if(scenario==='link'||scenario==='mixed'){
      for(let i=0;i<ne.length;i++)if(rand()<p)ne[i]=Infinity;
    }else if(scenario==='global'){
      for(let i=0;i<g.external.length;i++)if(rand()<p)ne[g.external[i]]=Infinity;
    }
    return st;
  }
  function observe(g,st,root,target,work=scratch(g)){
    const {nv,ne}=st,{queue,d,labels}=work,{offsets,to,ids,host,hosts}=g,m=hosts.length;
    const peers=work.peers;
    if(peers)peers.fill(0);
    let alive=0,largest=0,pairs=0,reach=0,sum=0,probeHops=-1;
    d.fill(-1);
    function walk(u){
      if(nv[u]===Infinity||d[u]>=0)return;
      queue[0]=u;d[u]=0;
      let end=1,k=0;
      for(let i=0;i<end;i++){
        const v=queue[i];
        if(host[v]){
          k++;
          if(u===root){sum+=d[v];if(v===target)probeHops=d[v];}
          if(v!==u)continue;
        }
        for(let j=offsets[v];j<offsets[v+1];j++){
          const w=to[j];
          if(d[w]!==-1||ne[ids[j]]===Infinity||nv[w]===Infinity)continue;
          d[w]=d[v]+1;queue[end++]=w;
        }
      }
      alive+=k;largest=Math.max(largest,k);pairs+=k*(k-1);
      if(peers&&!g.c.dual)for(let j=0;j<end;j++)if(host[queue[j]])peers[queue[j]]=k-1;
      if(u===root)reach=k-1;
    }
    walk(root);
    if(!g.c.dual){
      for(let h=0;h<m;h++)if(d[hosts[h]]===-1)walk(hosts[h]);
    }else{
      // Components of the switch fabric can share dual-attached endpoints.
      // Count host pairs per component, subtracting pairs counted twice.
      labels.fill(-1);alive=0;largest=0;pairs=0;
      for(const v of g.fabric)if(nv[v]!==Infinity&&labels[v]<0){
        queue[0]=v;labels[v]=v;
        let end=1;
        for(let i=0;i<end;i++){
          const x=queue[i];
          for(let j=offsets[x];j<offsets[x+1];j++){
            const w=to[j];
            if(host[w]||labels[w]>=0||ne[ids[j]]===Infinity||nv[w]===Infinity)continue;
            labels[w]=v;queue[end++]=w;
          }
        }
      }
      const duplicate=new Map();
      d.fill(0);
      for(const u of hosts)if(nv[u]!==Infinity){
        alive++;largest=Math.max(largest,1);
        const j=offsets[u],a=ne[ids[j]]===Infinity?-1:labels[to[j]],b=ne[ids[j+1]]===Infinity?-1:labels[to[j+1]];
        if(a>=0){pairs+=2*d[a];largest=Math.max(largest,++d[a]);}
        if(b>=0&&a!==b){
          pairs+=2*d[b];largest=Math.max(largest,++d[b]);
          if(a>=0){
            const both=Math.min(a,b)*nv.length+Math.max(a,b),prior=duplicate.get(both)||0;
            pairs-=2*prior;duplicate.set(both,prior+1);
          }
        }
      }
      if(peers)for(const u of hosts)if(nv[u]!==Infinity){
        const j=offsets[u],a=ne[ids[j]]===Infinity?-1:labels[to[j]],b=ne[ids[j+1]]===Infinity?-1:labels[to[j+1]];
        // Inclusion-exclusion for hosts present on both fabric components.
        let count=(a>=0?d[a]:0)+(b>=0&&b!==a?d[b]:0);
        if(a>=0&&b>=0&&a!==b)count-=duplicate.get(Math.min(a,b)*nv.length+Math.max(a,b));
        peers[u]=Math.max(0,count-1);
      }
    }
    return {alive,largest,pair:pairs/(m*(m-1)),reach:reach/(m-1),
      complete:Number(reach===m-1),survivors:Number(alive>=2&&pairs===alive*(alive-1)),
      probe:Number(probeHops>=0),probeHops,mean:reach?sum/reach:null};
  }
  // Pair connectivity is counted exactly. For path-dependent quantities sample
  // sources by distance to the fault, then evaluate every reachable destination.
  function routeWork(g,budget=16){
    integer(budget,8,256,'Source budget');
    const n=g.nodes.length;
    return {...scratch(g),budget,peers:new Int32Array(n),near:new Uint8Array(n),
      affected:new Int32Array(n),time:new Float64Array(n),badV:new Uint8Array(n),badE:new Uint8Array(g.edges.length)};
  }
  function routeAverage(g,st,w,rand,times=null,delay=0,deadline=Infinity){
    const {hosts,host,offsets,ids,to,edges}=g,{nv,ne}=st;
    const {peers,d,queue,near,affected,time,badV,badE,budget}=w;
    const exact=hosts.length<=Math.max(96,budget);
    const bins=Array.from({length:5},()=>({list:[],mass:0,take:0}));
    near.fill(exact?0:4);
    if(!exact){
      let end=0;
      const mark=v=>{if(near[v]){near[v]=0;queue[end++]=v;}};
      for(let v=0;v<nv.length;v++)if(nv[v]===Infinity||badV[v])mark(v);
      for(let i=0;i<ne.length;i++)if(ne[i]===Infinity||badE[i]){mark(edges[i].a);mark(edges[i].b);}
      // Distances on the installed graph, including disabled components.
      for(let i=0;i<end;i++){
        const v=queue[i];
        if(near[v]>=3)break;
        for(let j=offsets[v];j<offsets[v+1];j++){
          const u=to[j];
          if(near[u]===4){near[u]=near[v]+1;queue[end++]=u;}
        }
      }
    }
    let total=0;
    for(const u of hosts)if(peers[u]){
      const b=bins[near[u]];
      b.list.push(u);b.mass+=peers[u];total+=peers[u];
    }
    let sources=0,hops=0,errors=0,late=0,elapsed=0;
    if(!total)return {sources,hops:null,errors:0,late:0,elapsed:null};
    const active=bins.filter(b=>b.mass);
    const norm=active.reduce((s,b)=>s+2**(-near[b.list[0]]),0);
    for(const b of active){
      b.take=exact?b.list.length:1;
      b.priority=b.mass/total+2**(-near[b.list[0]])/norm;
    }
    // Guarantee coverage of each nonempty stratum, then split the remaining
    // budget between traffic mass and proximity to the incident.
    if(!exact)for(let i=active.length;i<budget;i++){
      let best=null;
      for(const b of active)if(b.take<b.list.length&&(!best||b.priority/b.take>best.priority/best.take))best=b;
      if(!best)break;
      best.take++;
    }
    function walk(root,weight){
      sources++;d.fill(-1);d[root]=0;queue[0]=root;
      time[root]=0;affected[root]=badV[root];
      let end=1,dist=0,wrong=0,slow=0,us=0;
      for(let t=0;t<end;t++){
        const v=queue[t];
        if(v!==root&&host[v]){
          dist+=d[v];wrong+=+(affected[v]>0);
          if(times){
            const duration=time[v]+delay*affected[v];
            us+=duration;slow+=+(duration>deadline);
          }
          continue;
        }
        for(let j=offsets[v];j<offsets[v+1];j++){
          const u=to[j],e=ids[j];
          if(d[u]>=0||nv[u]===Infinity||ne[e]===Infinity)continue;
          d[u]=d[v]+1;queue[end++]=u;
          affected[u]=affected[v]+badV[u]+badE[e];
          if(times)time[u]=time[v]+times[e];
        }
      }
      hops+=weight*dist;errors+=weight*wrong;late+=weight*slow;elapsed+=weight*us;
    }
    for(const {list,mass,take} of active){
      if(take===list.length){for(const u of list)walk(u,1);continue;}
      // Random-start systematic sampling of reachable ordered pairs. Each
      // source represents a block of peers[u] pairs. Collapse repeated draws.
      const step=mass/take,start=rand()*step;
      let k=0,limit=0;
      for(const u of list){
        limit+=peers[u];
        const before=k;
        while(k<take&&start+k*step<limit)k++;
        if(k>before)walk(u,(k-before)*step/peers[u]);
      }
    }
    const fraction=x=>Math.abs(total-x)<1e-13*total?1:x/total;
    return {sources,hops:hops/total,errors:fraction(errors),late:fraction(late),elapsed:times?elapsed/total:null};
  }
  function wilson(rate,n){
    const z=1.959964, a=1+z*z/n, mid=(rate+z*z/(2*n))/a,
      delta=z*Math.sqrt(rate*(1-rate)/n+z*z/(4*n*n))/a;
    return [Math.max(0,mid-delta),Math.min(1,mid+delta)];
  }
  // Physical connectivity includes every live vertex, even dual-homed hosts.
  function countComponents(g,st,{queue,labels}){
    labels.fill(0);
    let multi=0,isolated=0,isolatedSwitches=0;
    for(let root=0;root<labels.length;root++){
      if(labels[root]||st.nv[root]===Infinity)continue;
      let end=1;
      queue[0]=root;labels[root]=1;
      for(let i=0;i<end;i++){
        const v=queue[i];
        for(let j=g.offsets[v];j<g.offsets[v+1];j++){
          const w=g.to[j];
          if(labels[w]||st.nv[w]===Infinity||st.ne[g.ids[j]]===Infinity)continue;
          labels[w]=1;queue[end++]=w;
        }
      }
      if(end>1)multi++;else if(g.host[root])isolated++;else isolatedSwitches++;
    }
    const singletons=isolated+isolatedSwitches,components=multi+singletons;
    return {components,outside:Math.max(0,components-1),multi,isolated,isolatedSwitches,singletons};
  }
  function* batches(g,faults,opts){
    const average=opts.routeScope==='all',cache=average?routeWork(g,opts.sources):scratch(g),manual=Object.keys(faults).length>0,rows=[];
    const {trials,seed,root,target,modes,p}=opts;
    integer(trials,1,10000,'Trials');integer(seed,0,4294967295,'Seed');
    check(Number.isFinite(p)&&p>=0&&p<=1,'Choose a probability between 0 and 100%.');
    check(g.hosts.includes(root)&&g.hosts.includes(target)&&root!==target,'Select distinct probe endpoints.');
    check(modes.length>0&&modes.every(x=>x==='profile'||connectivityScenarios.includes(x)||pairedScenarios.includes(x)||x==='internal'),'Unknown failure mode.');
    for(const [index,mode] of modes.entries()){
      const fabricMode=pairedScenarios.includes(mode)||mode==='internal';
      const rand=fabricMode?fabricStreams(seed,mode):rng(mode==='rack'||mode==='region'?domainSeed(seed,mode):
        mode==='profile'?seed:(seed+Math.imul(scenarios.indexOf(mode),0x9e3779b9))>>>0);
      const raw=[],cursors=[],routeRand=rng((fabricMode?rand.cursor().count:rand.cursor())^0xa7c582f1);
      let st;
      let sumPair=0,sumProbe=0,sumComplete=0;
      const stable=mode!=='profile'&&(!manual||Object.values(faults).every(p=>p===1))&&(mode==='baseline'||p===0||p===1);
      for(let i=0;i<trials;i++){
        cursors.push(rand.cursor());
        if(!stable||!i)st=mode==='profile'?Recovery.sample(g,faults,opts,rand):snapshot(g,faults,mode,p,rand,cache,manual);
        const trial=stable&&i?{...raw[0]}:observe(g,st,root,target,cache);
        if(opts.componentCounts&&(!stable||!i))Object.assign(trial,countComponents(g,st,cache));
        if(average){
          const a=routeAverage(g,st,cache,routeRand);
          trial.routeHops=a.hops;trial.sampledSources=a.sources;
          trial.allConnected=Number(trial.pair===1);
        }
        raw.push(trial);
        sumPair+=trial.pair;sumProbe+=trial.probe;sumComplete+=trial.complete;
        if(opts.every||i%Math.max(1,Math.floor(trials/80))===0||i===trials-1){
          yield {fraction:(index+(i+1)/trials)/modes.length,mode,number:i+1,done:index*trials+i+1,
            cursor:cursors[i],trial,pair:sumPair/(i+1),probe:sumProbe/(i+1),complete:sumComplete/(i+1)};
        }
      }
      const mean={};
      for(const k of Object.keys(raw[0])){
        const vals=raw.map(x=>x[k]).filter(x=>x!==null&&x>=0);
        mean[k]=vals.length?vals.reduce((s,v)=>s+v,0)/vals.length:null;
      }
      const se=trials>1?Math.sqrt(raw.reduce((a,x)=>a+(x.pair-mean.pair)**2,0)/(trials*(trials-1))):null;
      if(average){
        // Pool by the number of connected pairs, not by the trial count.
        mean.routeHops=sumPair?raw.reduce((s,x)=>s+x.pair*(x.routeHops??0),0)/sumPair:null;
        mean.hopSE=sumPair&&trials>1?Math.sqrt(raw.reduce((s,x)=>s+(x.pair*((x.routeHops??0)-mean.routeHops))**2,0)*trials/(trials-1))/sumPair:null;
      }
      rows.push({mode,mean,se,ci:wilson(mean.probe,trials),completeCI:wilson(mean.complete,trials),raw,cursors});
    }
    return rows;
  }
  function experiment(g,faults,opts,progress=()=>{}){
    const sequences=batches(g,faults,opts);
    for(let next=sequences.next();;next=sequences.next()){
      if(next.done)return next.value;
      progress(next.value.fraction,next.value);
    }
  }
  // USD are illustrative capital resource weights. Each 400 Gb/s unit has two
  // funded ends, even if either endpoint or the installed link is down.
  const prices=Object.freeze({compute:100,leaf:18,spine:24,core:36,port:.5,run:.25,access:.25,local:.5,global:2});
  // Colfax MFP7E10 assemblies include both terminations, optics billed separately.
  const fibre=Object.freeze({3:70,10:83,30:116,50:156});
  const lengths=Object.freeze({access:3,local:10,global:30});
  // Hold compute cost constant so a unit buys the same hardware on either network.
  const nodeEstimates=Object.freeze({J:4*40150,M:276500/2});
  const referencePrice=(nodeEstimates.J+nodeEstimates.M)/2;
  function market(type){
    check(type==='J'||type==='M','Unknown system for host estimate.');
    return {compute:referencePrice,leaf:34555,spine:34555,core:34555,
      port:0,run:0,hostOptic:1535,twinOptic:2125,access:fibre[3],local:fibre[10],global:fibre[30],lengths:{...lengths}};
  }
  function priceList(custom={}){
    check(custom&&typeof custom==='object','Invalid price list.');
    const result={};
    const listed=Object.hasOwn(custom,'hostOptic')||Object.hasOwn(custom,'twinOptic');
    for(const k of [...Object.keys(prices),...(listed?['hostOptic','twinOptic']:[])]){
      const v=Object.hasOwn(custom,k)?custom[k]:prices[k];
      check(Number.isFinite(v)&&v>=0&&v<=1e6&&Math.abs(Math.round(v*100)-v*100)<1e-6,
        'Enter a nonnegative cost up to 1,000,000 USD with at most two decimals for '+k+'.');
      result[k]=v;
    }
    if(custom.lengths!==undefined){
      result.lengths={};
      for(const k of Object.keys(lengths)){
        const m=custom.lengths?.[k];
        check(Number.isInteger(m)&&Object.hasOwn(fibre,m),'Choose an available cable length.');
        result.lengths[k]=m;
      }
    }
    return result;
  }
  function inventory(g){
    const quantities=Object.fromEntries(Object.keys(prices).map(k=>[k,0]));
    const used=new Int32Array(g.nodes.length);
    for(const n of g.nodes)quantities[n.kind]++;
    for(const e of g.edges){
      const units=Math.ceil(e.gbps/400);
      quantities.run++;
      quantities[e.kind==='uplink'?'global':e.kind]+=units;
      quantities.port+=2*units;
      used[e.a]+=units;used[e.b]+=units;
    }
    const peak={leaf:0,spine:0,core:0};
    let twinOptics=0;
    for(const v of g.fabric){
      twinOptics+=Math.ceil(used[v]/2);
      const kind=g.nodes[v].kind;
      peak[kind]=Math.max(peak[kind],used[v]);
    }
    return {quantities,peak,twinOptics,maxPorts:Math.max(...Object.values(peak))};
  }
  function bill(stock,custom){
    const unit=priceList(custom),q={...stock.quantities},items={},metres={};
    if('hostOptic' in unit){q.hostOptic=q.access;q.twinOptic=stock.twinOptics;}
    for(const k of Object.keys(lengths))metres[k]=q[k]*(unit.lengths??lengths)[k];
    const cableMetres=metres.access+metres.local+metres.global;
    let cents=0;
    for(const k of Object.keys(q)){
      const line=q[k]*Math.round(100*unit[k]);
      items[k]=line/100;cents+=line;
    }
    const switches=items.leaf+items.spine+items.core;
    const total=cents/100,network=(cents-Math.round(items.compute*100))/100;
    return {items,quantities:q,metres,cableMetres,total,network,perHost:total/q.compute,switches:Math.round(switches*100)/100,
      connections:Math.round((network-switches)*100)/100};
  }
  const targets=Object.freeze({scope:'network',objective:'min',budget:0,availability:95,rate:0,delay:0,ports:64,capacity:50});
  function criteria(values={}){
    const t={...targets,...values};
    check(['network','total'].includes(t.scope)&&['min','value','lecture'].includes(t.objective),'Invalid cost objective.');
    for(const k of ['budget','availability','rate','delay','ports','capacity']){
      check(Number.isFinite(t[k])&&t[k]>=0&&t[k]<=(k==='availability'?100:1e15),'Invalid target for '+k+'.');
    }
    check(Number.isInteger(t.ports),'The switch port limit must be a whole number.');
    return Object.fromEntries(Object.keys(targets).map(k=>[k,t[k]]));
  }
  function rank(rows,unit,values){
    check(rows.length>0,'No candidates to compare.');
    const t=criteria(values),n=rows[0].inventory.quantities.compute;
    const results=rows.map((row,i)=>{
      check(row.inventory.quantities.compute===n,'Candidate host counts must match.');
      const costs=bill(row.inventory,unit),cost=costs[t.scope],fail=[];
      const expected=row.pair*n*(n-1)/2;
      if(t.objective==='lecture'&&(row.lecture?.SD==null||row.lecture.T==null))fail.push('undefined distance');
      if(t.budget&&cost>t.budget)fail.push('budget');
      if(row.pair*100+1e-10<t.availability)fail.push('availability');
      if(!row.rate||row.rate<t.rate)fail.push('rate');
      if(t.delay&&(row.latency===null||row.latency>t.delay))fail.push('delay');
      if(t.ports&&row.inventory.maxPorts>t.ports)fail.push('ports');
      if(row.capacity+1e-8<rows[0].capacity*t.capacity/100)fail.push('global capacity');
      return {...row,index:i,costs,cost,fail,expected,value:cost?1000*expected/cost:null};
    });
    const feasible=results.filter(a=>!a.fail.length);
    // Zero cost with positive service outranks any finite benefit/cost ratio.
    const value=a=>a.value??(a.expected>0?Infinity:0);
    const score=(a,b)=>t.objective==='lecture'?
      (a.lecture.SD-b.lecture.SD||Math.abs(a.lecture.T-1)-Math.abs(b.lecture.T-1)):
      t.objective==='value'?value(b)-value(a):0;
    feasible.sort((a,b)=>score(a,b)||a.cost-b.cost||b.pair-a.pair||
      b.rate-a.rate||a.latency-b.latency||a.index-b.index);
    for(const a of feasible)a.frontier=!feasible.some(b=>b.cost<=a.cost&&b.pair>=a.pair&&(b.cost<a.cost||b.pair>a.pair));
    return {results,winner:feasible[0]||null,eligible:feasible.length};
  }
  function designs(c,economy=false){
    const J=c.type==='J';
    const rows=[{label:'Current design',config:{...c}}];
    const variant=(label,delta)=>rows.push({label,config:{...c,...delta}});
    if(c.leaves>1)variant(c.dual?'Single attachment':'Dual attachment',{dual:!c.dual});
    if(J){
      if((c.trunk??1)<4)variant('Double trunk rate',{trunk:(c.trunk??1)*2});
      else variant('Standard trunks',{trunk:1});
      if(c.width<24){
        const width=Math.min(24,c.width+Math.max(1,Math.ceil(c.width/2)));
        variant('More global links',{width,spines:Math.max(c.spines,width)});
      }else variant('Half the rails',{width:12});
    }else{
      variant(c.ratio===1?'2:1 uplinks':'1:1 uplinks',{ratio:c.ratio===1?2:1});
      variant(c.width===12?'Fewer core groups':'Extra core groups',{width:c.width===12?6:Math.min(12,c.width+Math.ceil(c.width/2))});
    }
    if(c.leaves>1)variant('Access + fabric',{...rows.at(-1).config,dual:!c.dual});
    if(economy){
      const signature=x=>[x.spines,x.width,!!x.dual,J?x.trunk??1:x.ratio??2,J?0:x.perCore].join('-');
      const add=(label,change)=>{
        const config={...c,...change};
        if(!rows.some(a=>signature(a.config)===signature(config)))rows.push({label,config});
      };
      const width=Math.max(1,Math.floor(c.width/2));
      const spines=Math.max(1,Math.floor(c.spines/2));
      const configs=[
        ['Reduced backbone',J?{width:Math.ceil(c.width*.75)}:{width:Math.ceil(c.width/2),ratio:4}],
        ['Narrow fabric',J?{width}:{width,ratio:4}],
        ['Fewer spines',{spines,width:J?Math.min(c.width,spines):c.width}],
        ['Compact',J?{width:Math.min(width,spines),spines,trunk:1}:{width,spines,ratio:4}],
        ['Minimal backbone',J?{width:1,trunk:1}:{width:1,ratio:4}]
      ];
      if(J){
        // Trade more capacity per bundle for fewer installations.
        const total=c.width*(c.trunk??1);
        if(total>=4&&Math.ceil(total/4)<=c.spines)configs.push(['Bundled trunks',{width:Math.ceil(total/4),trunk:4}]);
      }else if(c.perCore>4){
        // Preserve all four connections per spine while sharing fewer core chassis.
        configs.push(['Shared cores',{perCore:4}]);
        configs.push(['Shared narrow core',{perCore:4,width:Math.ceil(c.width/2),ratio:4}]);
      }
      for(const [name,change] of configs){
        add(name,{...change,dual:false});
        if(c.leaves>1)add(name+' + dual',{...change,dual:true});
      }
    }
    return c.radix===undefined?rows:rows.filter(({config})=>{try{build(config);return true;}catch(e){if(e.message.includes('physical ports'))return false;throw e;}});
  }

  function depthExample(type){
    return {...presets[type].campus,groups:4,leaves:16,spines:16,width:type==='J'?8:4,
      ...(type==='M'?{perCore:8}:{}),dual:true};
  }
  // Aggregate link bandwidth at each local boundary of one regular group (Gb/s).
  function localCuts(net){
    const g=net.groups[0],layers=[g.leaves,...g.layers,g.spines];
    return layers.slice(1).map((layer,k)=>{
      const above=new Set(layer);let total=0;
      for(const v of layers[k])for(const e of net.adj[v])
        if(above.has(other(net.edges[e],v)))total+=net.edges[e].gbps;
      return total;
    });
  }
  function depthStudy(config,o,progress=()=>{}){
    const {radix,bank,availability,delay,minLocal=0,trials,seed,p,mode='mixed'}=o;
    integer(radix,1,4096,'Physical ports per switch');integer(bank,1,8,'Switches per bank');
    check([availability,delay,minLocal].every(x=>Number.isFinite(x)&&x>=0)&&availability<=100&&delay>0,'Set valid limits and a positive delay.');
    const pricesUsed=priceList(o.prices),plans=[];
    for(let depth=baseDepth(config);depth<=maxDepth(config);depth++){
      for(const dual of o.both&&config.leaves>1?[false,true]:[!!config.dual]){
        const c={...config,depth,bank,dual,radix:4096};
        plans.push({config:c,label:depth+' tiers · '+(dual?'dual':'single')});
      }
    }
    const hosts=config.groups*config.leaves*config.hosts-config.spare;
    const results=compare(config,{mode,trials,seed,p,root:1,target:hosts,policy:'short',pricesUsed},progress,plans);
    const rows=results.map(a=>{
      const {peakPorts,localGbps}=a,fail=[];
      if(peakPorts>radix)fail.push('ports');
      if(a.latency===null||a.latency>delay)fail.push('delay');
      if(a.pair*100+1e-10<availability)fail.push('pairs');
      if(localGbps+1e-8<minLocal*1000)fail.push('local capacity');
      return {...a,config:{...a.config,radix},fail};
    });
    const winner=rows.filter(a=>!a.fail.length).sort((a,b)=>a.network-b.network||b.pair-a.pair||a.latency-b.latency)[0];
    return {hosts,rows,winner:rows.indexOf(winner)};
  }
  // Common random numbers by stable component name pair each alternative to
  // the same baseline outages. Additional links get independent draws.
  function compare(config,opts,progress=()=>{},candidates=null){
    const {mode,trials,p,seed,root,target}=opts;
    integer(trials,1,10000,'Trials');integer(seed,0,4294967295,'Seed');
    check(p>=0&&p<=1&&Number.isFinite(p)&&scenarios.includes(mode),'Invalid failure conditions.');
    const keys=new Map();
    const index=k=>{if(!keys.has(k))keys.set(k,keys.size);return keys.get(k);};
    const plans=(candidates??designs(config,opts.economy)).map(row=>{
      const g=build(row.config),u=g.hosts[root-1],v=g.hosts[target-1];
      check(u!==undefined&&v!==undefined&&u!==v,'Select two different host IDs.');
      const cache=scratch(g),state=cache.st;
      const vertices=[],links=[],domains=[];
      g.nodes.forEach((n,i)=>{
        if(mode==='mixed'||mode===(n.kind==='compute'?'compute':'switch'))vertices.push(i,index(n.id));
      });
      g.edges.forEach((e,i)=>{
        if(mode==='mixed'||mode==='link'||(mode==='global'&&['global','uplink'].includes(e.kind)))links.push(i,index('e'+e.id));
      });
      if(mode==='domain'){
        for(const a of g.groups)domains.push([a.members,index('g'+a.id)]);
        g.cores.forEach((c,i)=>domains.push([c,index('c'+i)]));
      }
      const params={mode:'unicast',root:u,target:v,policy:opts.policy||'short',settings:{...opts.settings,overrides:{}}};
      const r=route(g,state,params),perf=performanceModel(g,r,params);
      const summary={...row,switches:g.fabric.length,links:g.edges.length,external:g.external.length,
        capacity:g.external.reduce((a,i)=>a+g.edges[i].gbps,0),rate:perf.rate,latency:perf.latency,hops:r.max};
      if(opts.withCosts||opts.economy){
        summary.inventory=inventory(g);
        summary.lecture=lecture(g.adj.map((row,v)=>row.map(i=>other(g.edges[i],v))));
      }
      if(candidates){
        const stock=inventory(g),cost=bill(stock,opts.pricesUsed);
        Object.assign(summary,{peakPorts:stock.maxPorts,localGbps:Math.min(...localCuts(g)),network:cost.network,total:cost.total,cableMetres:cost.cableMetres});
      }
      return {g,u,v,cache,state,vertices,links,domains,summary,sum:0,sumSq:0,probe:0,complete:0,delta:0,deltaSq:0};
    });
    const rand=rng(seed),fail=new Uint8Array(keys.size);
    for(let i=0;i<trials;i++){
      for(let j=0;j<fail.length;j++)fail[j]=+(rand()<p);
      let baseline;
      for(const t of plans){
        const {vertices,links,domains,state:{nv,ne}}=t;
        nv.fill(0);ne.fill(0);
        for(let j=0;j<vertices.length;j+=2)if(fail[vertices[j+1]])nv[vertices[j]]=Infinity;
        for(let j=0;j<links.length;j+=2)if(fail[links[j+1]])ne[links[j]]=Infinity;
        for(const [members,k] of domains)if(fail[k])for(const u of members)nv[u]=Infinity;
        const x=observe(t.g,t.state,t.u,t.v,t.cache);
        if(baseline===undefined)baseline=x.pair;
        const delta=x.pair-baseline;
        t.sum+=x.pair;t.sumSq+=x.pair*x.pair;t.probe+=x.probe;t.complete+=x.complete;
        t.delta+=delta;t.deltaSq+=delta*delta;
      }
      if(i%Math.ceil(trials/100)===0||i===trials-1)progress((i+1)/trials);
    }
    const se=(sum,sq)=>trials<2?null:Math.sqrt(Math.max(0,sq-sum*sum/trials)/(trials*(trials-1)));
    return plans.map(t=>({...t.summary,pair:t.sum/trials,probe:t.probe/trials,complete:t.complete/trials,
      delta:t.delta/trials,se:se(t.sum,t.sumSq),deltaSE:se(t.delta,t.deltaSq)}));
  }
  return {scratch,countComponents,routeWork,routeAverage,nodeEstimates,referencePrice,market,lengths,fibre,baseDepth,maxDepth,tiers,edgeLoad,depthStudy,depthExample,localCuts,prices,targets,criteria,priceList,inventory,bill,rank,compare,designs,presets,build,validate,state,search,route,metrics,lecture,cuts,experiment,batches,observe,scenarios,pairedScenarios,fabricStreams,fabricModel,busiestFirst,connectivityScenarios,outageDomains,domainSeed,other,rng,snapshot,performanceModel,workload,channel,policies,defaults};
})();
const Synth=(typeof makeSynthesis==='function'?makeSynthesis:require('./synthesis'))(Lab);
Lab.synthesis=Synth;
const Recovery=(typeof makeRecovery==='function'?makeRecovery:require('./recovery'))(Lab);
Lab.recovery=Recovery;
if(typeof module!=='undefined')module.exports=Lab;

