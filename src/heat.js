// Shortest-path traffic between compute endpoints. Ties split in proportion
// to the number of shortest paths. Only switches can forward traffic.
function pathTraffic(g,st,sourceLimit=512) {
  const {other}=typeof Lab==="undefined"?require("./engine"):Lab;
  const n=g.nodes.length, edges=new Float64Array(g.edges.length), nodes=new Float64Array(n);
  const classes=new Map(), adj=Array.from({length:n},()=>[]);
  g.edges.forEach(({a,b},i)=>{
    if(!isFinite(st.ne[i]+st.nv[a]+st.nv[b]))return;
    adj[a].push(i);adj[b].push(i);
  });
  for(const v of g.hosts)if(adj[v].length){
    const key=adj[v].map(i=>other(g.edges[i],v)).sort((a,b)=>a-b).join(',');
    if(!classes.has(key))classes.set(key,[]);
    classes.get(key).push(v);
  }
  const groups=[...classes.values()], count=Math.min(groups.length,sourceLimit);
  const dist=new Int32Array(n),ways=new Float64Array(n),queue=new Int32Array(n),flow=new Float64Array(n);
  let pairs=0;
  for(let j=0;j<count;j++){
    const source=groups[Math.floor((j+.5)*groups.length/count)], root=source[0];
    dist.fill(-1);ways.fill(0);flow.fill(0);
    queue[0]=root;dist[root]=0;ways[root]=1;
    let end=1;
    for(let k=0;k<end;k++){
      const v=queue[k];if(v!==root&&g.host[v])continue;
      for(const i of adj[v]){
        const w=other(g.edges[i],v);
        if(dist[w]<0){dist[w]=dist[v]+1;queue[end++]=w;}
        if(dist[w]===dist[v]+1)ways[w]+=ways[v];
      }
    }
    for(let k=end-1;k>0;k--){
      const w=queue[k];
      if(g.host[w]){flow[w]=source.length;pairs+=source.length;}
      nodes[w]+=flow[w];
      for(const i of adj[w]){
        const v=other(g.edges[i],w);
        if(dist[v]!==dist[w]-1||(v!==root&&g.host[v]))continue;
        const share=flow[w]*ways[v]/ways[w];
        edges[i]+=share;flow[v]+=share;
      }
    }
    nodes[root]+=flow[root];
  }
  // Interchangeable hosts have equal endpoint and per-neighbor loads.
  for(const group of groups){
    const totals=new Map();let sum=0;
    for(const v of group){
      sum+=nodes[v];
      for(const i of adj[v]){
        const u=other(g.edges[i],v);
        totals.set(u,(totals.get(u)||0)+edges[i]);
      }
    }
    for(const v of group){
      nodes[v]=sum/group.length;
      for(const i of adj[v])edges[i]=totals.get(other(g.edges[i],v))/group.length;
    }
  }
  return {nodes,edges,pairs,sampled:groups.length>count};
}
if(typeof module!=='undefined')module.exports=pathTraffic;

