// Logical service after fail-stop faults. Each bit represents one hardware copy.
function makeRecovery(L){
  const labels={coarse:'Coarse · reduce',fine:'Fine · reroute',active:'Active · 1 + 1',passive:'Passive · 2 of 3',hybrid:'Hybrid · 3 + spare'};
  const copies={coarse:1,fine:1,active:2,passive:3,hybrid:4};
  const rules=Object.keys(labels);
  const failed=Object.fromEntries(rules.map(k=>[k,Uint8Array.from({length:16},(_,mask)=>{
    let up=0;
    for(let i=0;i<copies[k];i++)if(!(mask&(1<<i)))up++;
    return +(up<(copies[k]>=3?2:1));
  })]));
  function config(o={}){
    const {rule='fine',scope='both',hit=1}=o;
    if(!rules.includes(rule)||!['vertices','links','both'].includes(scope)||!Number.isInteger(hit)||hit<1||hit>4)
      throw Error('Check the recovery policy, protected components and failed copy count.');
    return {rule,scope,hit};
  }
  function provision(costs,o){
    const {scope,rule}=config(o),count=copies[rule]-1;
    const vertex=scope==='links'?0:count,link=scope==='vertices'?0:count;
    const extra=vertex*costs.vertices+link*costs.links;
    return {extra,total:costs.vertices+costs.links+extra,vertex,link};
  }
  function parts(b){return {vertices:b.items.compute+b.switches,links:b.connections};}
  function isCube(g){
    const n=g.nodes.length;
    return g.c.base==='cube'&&g.added===0&&(n&(n-1))===0;
  }
  function domain(g,v){
    const node=g.nodes[v];
    return g.c.type?(node.group<0?g.groups.length-1-node.group:node.group):node.level;
  }
  function reduce(g,nv){
    // Fix the lowest unfixed bit to retain the half with fewer faults.
    // In a tie keep zero. A single failure on Qd removes exactly one face.
    if(isCube(g)){
      let mask=0,value=0;
      for(let bit=1;bit<nv.length;bit*=2){
        let zero=0,one=0;
        for(let v=0;v<nv.length;v++)if((v&mask)===value&&nv[v]===Infinity){
          if(v&bit)one++;else zero++;
        }
        if(!zero&&!one)break;
        mask|=bit;if(zero>one)value|=bit;
      }
      for(let v=0;v<nv.length;v++)if((v&mask)!==value)nv[v]=Infinity;
    }else{
      const lost=new Set();
      for(let i=0;i<nv.length;i++)if(nv[i]===Infinity)lost.add(domain(g,i));
      if(lost.size)for(let i=0;i<nv.length;i++)if(lost.has(domain(g,i)))nv[i]=Infinity;
    }
  }
  function thresholds(o){
    return [failed[o.scope==='links'?'fine':o.rule],failed[o.scope==='vertices'?'fine':o.rule]];
  }
  function live(g,manual={},settings={}){
    const o=config(settings),st=L.state(g,manual),[vn,en]=thresholds(o),mask=(1<<o.hit)-1;
    const excluded=[],covered=[],common=new Set();
    for(const k in manual)if(k[0]==='g'){
      const i=+k.slice(1);
      for(const v of g.groups[i]?.members||g.cores[i-g.groups.length])common.add(v);
    }
    for(const [k,p] of Object.entries(manual)){
      if(!p||k[0]==='g')continue;
      const i=+k.slice(1),vertex=k[0]==='v';
      if(vertex&&common.has(i))continue;
      if(!(vertex?vn:en)[mask]){
        (vertex?st.nv:st.ne)[i]=0;
        covered.push(k);
      }
    }
    if(o.rule==='coarse'){
      const before=st.nv.slice();
      reduce(g,st.nv);
      for(let i=0;i<before.length;i++)if(before[i]!==Infinity&&st.nv[i]===Infinity)excluded.push(i);
    }
    return {...st,excluded,covered};
  }
  function observe(g,st,root,target){
    if(g.c.type)return L.observe(g,st,root,target);
    const n=g.nodes.length,seen=new Uint8Array(n),q=new Int32Array(n);
    let alive=0,pairs=0,reach=0,probe=0;
    for(let i=-1;i<n;i++){
      const u=i===-1?root:i;
      if(seen[u]||st.nv[u]===Infinity)continue;
      let end=1;seen[u]=1;q[0]=u;
      for(let j=0;j<end;j++){
        const v=q[j];
        for(const e of g.adj[v]){
          const w=L.other(g.edges[e],v);
          if(seen[w]||st.ne[e]===Infinity||st.nv[w]===Infinity)continue;
          seen[w]=1;q[end++]=w;
        }
      }
      if(i===-1){reach=end-1;probe=seen[target];}
      alive+=end;pairs+=end*(end-1);
    }
    return {alive,pair:pairs/(n*(n-1)),reach:reach/(n-1),complete:+(reach===n-1),probe};
  }
  const kinds={outage:'Outage · fail-stop',intermittent:'Intermittent · one retry',wrong:'Incorrect response',latent:'Latent defect → error',mixed:'Outage or wrong answer',partition:'Network partition',drop:'Message loss',delay:'Delay / overload'};
  // Low nibble marks silent components, high nibble marks bad responses.
  // 0 = correct, 1 = unavailable, 2 = wrong (or delayed / lost after routing).
  function response(rule,mask,slow=false){
    const read=i=>mask&(1<<i)?1:mask&(16<<i)?2:0;
    if(rule==='fine'||rule==='coarse')return read(0);
    if(rule==='active')return read(0)===1?read(1):read(0);
    const votes=[read(0),read(1),read(2)];
    const gap=votes.indexOf(1);
    if(rule==='hybrid'&&gap>=0)votes[gap]=read(3);
    const good=votes.filter(x=>x===0).length,bad=votes.filter(x=>x===2).length;
    return good>=2?0:bad>=2||(slow&&good+bad>=2)?2:1;
  }
  // Each draw represents four physical copies, with shared outages applied last.
  function profile(values={}){
    const out={};
    for(const k of ['compute','switch','local','global','domain']){
      const v=values[k]??0;
      if(!Number.isFinite(v)||v<0||v>1)throw Error('Enter probabilities between 0 and 100%.');
      out[k]=v;
    }
    return out;
  }
  function drawProfile(g,rates,vm,em,rand,event){
    const bits=p=>p===0?0:event(p)|(event(p)<<1)|(event(p)<<2)|(event(p)<<3);
    for(let i=0;i<vm.length;i++)vm[i]=bits(g.host[i]?rates.compute:rates.switch);
    for(let i=0;i<em.length;i++){
      const k=g.edges[i].kind;
      em[i]=bits(k==='global'||k==='uplink'?rates.global:rates.local);
    }
    if(rates.domain){
      for(const a of g.groups)if(rand()<rates.domain)for(const v of a.members)vm[v]=15;
      for(const a of g.cores)if(rand()<rates.domain)for(const v of a)vm[v]=15;
    }
  }
  function sample(g,manual,input,rand){
    const o=config(input.recovery),[vn,en]=thresholds(o),rates=profile(input.rates);
    const st=L.state(g,manual),vm=new Uint8Array(g.nodes.length),em=new Uint8Array(g.edges.length);
    const ev=p=>+(rand()<p);
    drawProfile(g,rates,vm,em,rand,ev);
    for(const [key,q] of Object.entries(manual)){
      const i=+key.slice(1);
      if(key[0]==='g'){for(const v of g.groups[i]?.members||g.cores[i-g.groups.length])vm[v]=15;}
      else (key[0]==='v'?vm:em)[i]|=ev(q)*((1<<o.hit)-1);
    }
    const covered=[],excluded=[];
    for(const [arr,bits,failed,key] of [[st.nv,vm,vn,'v'],[st.ne,em,en,'e']]){
      for(let i=0;i<arr.length;i++){
        arr[i]=failed[bits[i]]?Infinity:0;
        if((bits[i]&1)&&!failed[bits[i]])covered.push(key+i);
      }
    }
    if(o.rule==='coarse'){
      reduce(g,st.nv);
      for(let i=0;i<vm.length;i++)if(!vn[vm[i]]&&st.nv[i]===Infinity)excluded.push(i);
    }
    return {...st,covered,excluded,next:rand.cursor()};
  }
  function study(g,manual,input,progress=()=>{}){
    const {mode,p,seed,trials,root,target}=input,o=config(input);
    const average=input.routeScope==='all';
    if(average&&!g.c.type)throw Error('All-route studies require a cluster topology.');
    const work=average?L.routeWork(g,input.sources):null;
    const routeRand=L.rng(seed^0x31fa5bd9),partitionRand=L.rng(seed^0x4dfc1091);
    const {kind='outage',activation=.2,delay=50,deadline=20}=input;
    if(!Object.hasOwn(kinds,kind)||!Number.isFinite(activation)||activation<0||activation>1||
       ![delay,deadline].every(x=>Number.isFinite(x)&&x>=0)||!['profile','manual','vertices','switch','compute','links','mixed','domain','global'].includes(mode)||
      !Number.isInteger(trials)||trials<1||trials>2000||!Number.isInteger(seed)||seed<0||seed>4294967295||
      !Number.isFinite(p)||p<0||p>1||!g.hosts.includes(root)||!g.hosts.includes(target)||root===target)
      throw Error('Check the endpoints, seed, outage probability and trial count (1–2,000).');
    L.state(g,manual);
    const rates=profile(input.rates);
    if(mode==='profile'&&(!g.c.type||kind==='partition'))throw Error('Use a cluster component failure for this profile.');
    const n=g.nodes.length,m=g.edges.length,rand=L.rng(seed),vm=new Uint8Array(n),em=new Uint8Array(m);
    const st={nv:new Float64Array(n),ne:new Float64Array(m)};
    const groups=g.c.type?[...g.groups.map(a=>a.members),...g.cores]:[];
    if(!g.c.type)for(const node of g.hosts)(groups[domain(g,node)]??=[]).push(node);
    const faults=Object.entries(manual).map(([k,value])=>[k[0],+k.slice(1),value]);
    const rows=(input.outageOnly?['coarse','fine','active']:rules).map(rule=>({rule,alive:0,pair:0,probe:0,complete:0,reach:0,pairSE:0,correct:0,wrong:0,blocked:0,dropped:0,late:0,delayUs:0}));
    const lut=Object.fromEntries(rules.map(k=>[k,Uint8Array.from({length:256},(_,mask)=>response(k,mask,kind==='delay'))]));
    const tables=rows.map(({rule})=>[lut[o.scope==='links'?'fine':rule],lut[o.scope==='vertices'?'fine':rule]]);
    const event=q=>{
      if(rand()>=q)return 0;
      if(kind==='intermittent')return +(rand()<q);
      if(kind==='latent')return rand()<activation?16:0;
      if(kind==='mixed')return rand()<.5?1:16;
      return kind==='outage'||kind==='partition'?1:16;
    };
    const draw=()=>event(p)|(event(p)<<1)|(event(p)<<2)|(event(p)<<3);
    const timed=kind==='delay';
    const times=timed?g.edges.map((_,i)=>L.channel(g,i,L.defaults).delay):null;
    const side=RecoverySide(g,root);
    const boundary=kind==='partition'&&!average?g.edges.flatMap(({a,b},i)=>side(a)!==side(b)?[i]:[]):[];
    if(input.outageOnly)for(const r of rows)r.allConnected=0;
    if(average)for(const r of rows)Object.assign(r,{correctSE:0,sampledSources:0,allConnected:0});
    const hit=(1<<o.hit)-1;
    for(let t=0;t<trials;t++){
      vm.fill(0);em.fill(0);
      if(mode==='profile')drawProfile(g,rates,vm,em,rand,event);
      else if(kind==='partition'){
        if(rand()<p){
          if(average){
            const split=RecoverySide(g,g.hosts[Math.floor(partitionRand()*g.hosts.length)]);
            for(let i=0;i<m;i++)if(split(g.edges[i].a)!==split(g.edges[i].b))em[i]=15;
          }else for(const i of boundary)em[i]=15;
        }
      }else{
        if(mode==='vertices'||mode==='mixed')for(let i=0;i<n;i++)vm[i]=draw();
        if(mode==='switch'||mode==='compute')for(const i of mode==='compute'?g.hosts:g.fabric||[])vm[i]=draw();
        if(mode==='links'||mode==='mixed')for(let i=0;i<m;i++)em[i]=draw();
        if(mode==='global')for(const i of g.external)em[i]=draw();
        if(mode==='domain')for(const group of groups)if(rand()<p)for(const i of group)vm[i]=15;
      }
      for(const [key,i,q] of faults){
        if(key==='g'){for(const v of groups[i])vm[v]=15;}
        else (key==='v'?vm:em)[i]|=event(q)*hit;
      }
      const drawSeed=Math.floor(routeRand()*4294967296);
      rows.forEach((r,k)=>{
        const [vn,en]=tables[k];
        let affectedCount=0;
        for(let i=0;i<n;i++){
          const x=vn[vm[i]];st.nv[i]=x===1?Infinity:0;
          if(average)affectedCount+=work.badV[i]=+(x===2);
        }
        for(let i=0;i<m;i++){
          const x=en[em[i]];st.ne[i]=x===1?Infinity:0;
          if(average)affectedCount+=work.badE[i]=+(x===2);
        }
        if(r.rule==='coarse')reduce(g,st.nv);
        const a=average?L.observe(g,st,root,target,work):observe(g,st,root,target);
        for(const key of ['alive','pair','probe','complete','reach'])r[key]+=a[key];
        r.pairSE+=a.pair*a.pair;
        if(input.outageOnly&&!average)r.allConnected+=+(a.pair===1);
        if(average){
          r.allConnected+=+(a.pair===1);
          r.blocked+=1-a.pair;
          let ok=a.pair;
          if(a.pair&&(timed||affectedCount)){
            const stats=L.routeAverage(g,st,work,L.rng(drawSeed),times,delay,deadline);
            r.sampledSources+=stats.sources;
            const loss=a.pair*(timed?stats.late:stats.errors);
            if(timed){r.late+=loss;r.delayUs+=a.pair*stats.elapsed;}
            else if(kind==='drop')r.dropped+=loss;
            else r.wrong+=loss;
            ok-=loss;
          }
          r.correct+=ok;r.correctSE+=ok*ok;
          return;
        }
        if(!a.probe){r.blocked++;return;}
        if(['outage','partition','intermittent'].includes(kind)){r.correct++;return;}
        // Undetected errors travel along the actual shortest route. They
        // are never disclosed to the router when selecting that path.
        const {parent}=L.search(g,st,root);
        let v=target,affected=+(vn[vm[root]]===2),time=0;
        while(v!==root){
          const i=parent[v];
          affected+=+(vn[vm[v]]===2)+ +(en[em[i]]===2);
          if(timed)time+=times[i];
          v=L.other(g.edges[i],v);
        }
        if(timed){
          time+=delay*affected;r.delayUs+=time;
          if(time>deadline){r.late++;return;}
        }else if(affected){
          if(kind==='drop')r.dropped++;else r.wrong++;
          return;
        }
        r.correct++;
      });
      if(t%10===0)progress((t+1)/trials);
    }
    for(const r of rows){
      r.pairSE=trials<2?null:Math.sqrt(Math.max(0,r.pairSE-r.pair*r.pair/trials)/(trials*(trials-1)));
      if(input.outageOnly&&!average)r.allConnected/=trials;
      const connected=average?r.pair:r.probe;
      r.delayUs=timed&&connected?r.delayUs/connected:null;
      if(average){
        r.correctSE=trials<2?null:Math.sqrt(Math.max(0,r.correctSE-r.correct*r.correct/trials)/(trials*(trials-1)));
        r.sampledSources/=trials;r.allConnected/=trials;
      }
      for(const key of ['alive','pair','probe','complete','reach','correct','blocked','dropped','late','wrong'])r[key]/=trials;
      if(average){delete r.probe;delete r.complete;delete r.reach;}
    }
    if(input.outageOnly)return rows.map(({rule,alive,pair,pairSE,probe,allConnected})=>({rule,alive,pair,pairSE,probe,allConnected}));
    return rows;
  }
  function RecoverySide(g,root){
    if(isCube(g))return v=>v&1;
    if(g.c.type&&g.groups.length>1)return v=>domain(g,v)===domain(g,root);
    return v=>v<Math.ceil(g.nodes.length/2);
  }
  return {reduce,profile,sample,labels,rules,kinds,config,failed,live,study,response,observe,isCube,parts,provision};
}
if(typeof module!=='undefined')module.exports=makeRecovery;
