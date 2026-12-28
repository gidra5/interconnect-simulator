// Generators and experiments shared by the offline UI and its worker.
function makeSynthesis(L){
  const names={none:'No overlay',levels:'Hypercube per level',rings:'Ring per level',cube:'Hypercube',ring:'Ring',tree:'Binary tree',path:'Path'};
  const bases=['tree','path','ring','cube'];
  function validate({n,base,overlay}){
    if(!Number.isInteger(n)||n<2||n>4095)throw Error('Choose 2 to 4,095 vertices.');
    if(!bases.includes(base)||!Object.hasOwn(names,overlay)||typeof overlay!=='string')throw Error('Unknown synthesis pattern.');
  }
  function pattern(config){
    validate(config);
    const {n,base,overlay}=config,edges=[],seen=new Map();
    let layer='base',shared=0;
    function add(a,b){
      if(a===b)return;
      if(a>b)[a,b]=[b,a];
      const id=a+'–'+b;
      const old=seen.get(id);
      if(old){
        if(old.kind==='base'&&layer==='overlay'){old.kind='shared';shared++;}
        return;
      }
      const e={a,b,kind:layer,id,gbps:400};
      seen.set(id,e);edges.push(e);
    }
    function generate(type,offset=0,size=n){
      if(type==='none'||size<2)return;
      if(type==='rings'||type==='levels'){
        for(let width=2;width<=n;width*=2)generate(type==='rings'?'ring':'cube',width-1,Math.min(n-width+1,width));
        return;
      }
      for(let i=1;i<size;i++){
        if(type==='cube'){
          for(let bit=1;bit<=i;bit*=2)if(i&bit)add(offset+(i^bit),offset+i);
        }else add(offset+(type==='tree'?(i-1)>>1:i-1),offset+i);
      }
      if(type==='ring'&&size>2)add(offset,offset+size-1);
    }
    generate(base);
    const original=edges.length;
    layer='overlay';generate(overlay);
    return {edges,original,shared,added:edges.length-original};
  }
  function direct(config){
    const {n,base,overlay}=config,net=pattern(config);
    const hosts=Array.from({length:n},(_,i)=>i);
    const nodes=hosts.map(i=>{
      const level=Math.floor(Math.log2(i+1));
      const address=level?level+'.'+(i+1-2**level).toString(2).padStart(level,'0'):'0';
      return {id:String(i),level,address,kind:'compute'};
    });
    const adj=hosts.map(()=>[]);
    net.edges.forEach(({a,b},e)=>{adj[a].push(e);adj[b].push(e);});
    // hosts lists destinations. The host mask marks non-forwarding endpoints only.
    return {...net,c:{n,base,overlay},nodes,hosts,adj,host:new Uint8Array(n),groups:[],cores:[]};
  }
  function analyze(graph,st){
    const adj=graph.nodes.map(()=>[]),live=st.nv.map(x=>Number.isFinite(x)?1:0);
    graph.edges.forEach(({a,b},i)=>{
      if(live[a]&&live[b]&&isFinite(st.ne[i])){adj[a].push(b);adj[b].push(a);}
    });
    return {...L.lecture(adj,live),...L.cuts(adj,live)};
  }
  function resources(n,r,nodeCost,linkCost){
    if([nodeCost,linkCost].some(x=>!Number.isFinite(x)||x<0||x>1e6))throw Error('Costs must be between 0 and 1,000,000 units.');
    return n*nodeCost+r*linkCost;
  }
  // Common draws for equal vertex IDs and undirected vertex pairs across designs.
  function compare(o,progress=()=>{}){
    const {n,base,seed,trials,nodeP,linkP,limit,budget,minPairs,nodeCost,linkCost,goal}=o;
    validate({n,base,overlay:'none'});
    resources(n,0,nodeCost,linkCost);
    if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(trials)||trials<1||trials>2000||
      ![nodeP,linkP,minPairs].every(p=>Number.isFinite(p)&&p>=0&&p<=1)||
      !Number.isInteger(limit)||limit<0||!Number.isFinite(budget)||budget<0||!['lecture','cost','pairs'].includes(goal))throw Error('Check probabilities, limits, seed and trials (1–2,000).');
    const keys=new Map(),plans=Object.keys(names).filter(x=>x!==base).map(overlay=>{
      const g=direct({n,base,overlay});
      const {bridges,cut,components,...m}=analyze(g,L.state(g));
      const edges=g.edges.map(({a,b,id})=>{
        if(!keys.has(id))keys.set(id,keys.size);
        return {a,b,i:keys.get(id)};
      });
      const cost=resources(n,m.R,nodeCost,linkCost);
      return {edges,row:{overlay,...m,added:g.added,bridges:bridges.length,criticalNodes:cut.length,cost,pairs:0,complete:0}};
    });
    const rand=L.rng(seed),ok=new Uint8Array(keys.size),parent=new Int32Array(n),size=new Int32Array(n);
    function find(i){
      while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}
      return i;
    }
    for(let trial=0;trial<trials;trial++){
      for(let i=0;i<n;i++)size[i]=rand()>=nodeP?1:0;
      const initial=size.slice();
      for(let i=0;i<ok.length;i++)ok[i]=+(rand()>=linkP);
      for(const {edges,row} of plans){
        size.set(initial);
        for(let i=0;i<n;i++)parent[i]=i;
        let pairs=0;
        for(const {a,b,i} of edges){
          if(!ok[i]||!initial[a]||!initial[b])continue;
          let u=find(a),v=find(b);
          if(u===v)continue;
          if(size[u]<size[v])[u,v]=[v,u];
          pairs+=size[u]*size[v];parent[v]=u;size[u]+=size[v];
        }
        row.pairs+=pairs;row.complete+=+(2*pairs===n*(n-1));
      }
      if(!(trial%20))progress((trial+1)/trials);
    }
    const rows=plans.map(({row:r})=>{
      r.pairs/=trials*n*(n-1)/2;r.complete/=trials;
      const fail=[];
      if(limit&&r.S>limit)fail.push('degree');
      if(budget&&r.cost>budget)fail.push('budget');
      if(r.pairs<minPairs)fail.push('pairs');
      return {...r,fail:fail.join(' / ')};
    });
    const score=(a,b)=>goal==='lecture'?a.SD-b.SD||Math.abs(a.T-1)-Math.abs(b.T-1):goal==='pairs'?b.pairs-a.pairs:a.cost-b.cost;
    return rows.sort((a,b)=>Number(!!a.fail)-Number(!!b.fail)||score(a,b)||a.cost-b.cost||b.pairs-a.pairs||a.SD-b.SD);
  }
  return {names,bases,pattern,direct,validate,analyze,resources,compare};
}
if(typeof module!=='undefined')module.exports=makeSynthesis;
