'use strict';
const SweepPlot=(()=>{
  const standardNames={compute:'Compute nodes',switch:'Switches',link:'All links',global:'Global links',domain:'Whole groups',mixed:'All nodes and links',baseline:'Baseline',profile:'Custom profile'};
  const spec=typeof structureMetrics==='undefined'?require('./sweep'):{structureMetrics,mainKeys,routeKeys,componentMetrics};
  const basic={pair:'Reachable host pairs',all:'All hosts connected',survivors:'Surviving hosts connected',probe:'Selected route connected'};
  const stressSpec=typeof stressNames==='undefined'?require('./stress'):{stressNames,stressStats};
  const metrics={...basic,...stressSpec.stressStats,...spec.structureMetrics};
  const policyMetrics={pair:basic.pair,blocked:'Unreachable host pairs',available:'Live compute nodes (%)',all:basic.all,survivors:basic.survivors,probe:basic.probe,components:'Connected components',isolated:'Isolated live compute nodes'};
  const policyNames={coarse:'Coarse',fine:'Fine',active:'Active'};
  const colorOf=a=>a.rule?({coarse:'#b45110',fine:'#5045c5',active:'#007f74'})[a.rule]:colors[a.config.type];
  const componentKeys=Object.keys(spec.componentMetrics);
  const regularOverview=['pair','hostMean','detour','D','S','Q','cycles','fabricBridges'];
  const display=(a,dp=2)=>a.toLocaleString('en-US',{maximumFractionDigits:dp});
  const compact=n=>n>=1e6?display(n/1e6)+'M':n>=1000?display(n/1000)+'k':display(n,4);
  const colors={J:'#4c40d3',M:'#008074'};
  const num=x=>x.toLocaleString('en-US',{maximumFractionDigits:8});
  const pct=x=>x>0&&x<.00005?'&lt;0.01%':x<1&&x>.99995?'&gt;99.99%':(x*100).toFixed(2)+'%';
  const lab=s=>(s.config.type==='J'?'JUPITER Booster':'MareNostrum 5 ACC')+' · '+num(s.size)+' hosts';
  const nearest=(a,x)=>a.reduce((best,v,i)=>Math.abs(v-x)<Math.abs(a[best]-x)?i:best,0);
  const box={w:374,h:298,left:62,top:89,width:280,height:159};
  function chart(studies,key='pair',focus=10,zoom='full',cols=4){
    const s=studies[0],levels=s.levels.filter(x=>zoom==='high'?x>=90:zoom==='low'?x<=10:zoom==='tiny'?x<=.1:true),lo=levels[0],hi=levels.at(-1),offset=s.levels.indexOf(lo);
    const names=s.rule?(typeof Outages!=='undefined'?Outages:require('./outages')).scenarios:s.stress?stressSpec.stressNames:standardNames;
    const overview=s.stress?['pair','inflation','capacity','service','components','multi','isolated','fabricBridges']:regularOverview;
    const index=nearest(levels,focus)+offset,v=s.levels[index];
    const {w,h,left,top,width,height}=box;
    const X=p=>left+(p-lo)/(hi-lo)*width;
    const single=key.startsWith('overview-')?key.slice(9):null,structural=!(key in basic);
    const heading=s.rule?policyMetrics[key]:single?'Topology · '+names[single]:metrics[key];
    const subtitle=s.rule?lab(s):s.stress&&single?'All host pairs · fixed transfer workload':s.stress&&key in stressSpec.stressStats?(key==='inflation'?'Increase in hops for the same reachable pairs':key==='service'||key==='gbps'?s.flows+' simultaneous transfers at '+s.demand+' Gb/s each':key==='capacity'||key==='fabricGbps'?'Local + global links':'Live graph'):single?'† Largest connected component':spec.mainKeys.includes(key)?'Largest connected component':spec.routeKeys.includes(key)?'Reachable host pairs':structural?'Live graph':(key==='pair'?'Share of configured pairs':'Share of trials');
    const W=w*cols+28,header=cols===1?216:cols===2?170:142,H=header+Math.ceil((single?overview.length:Object.keys(names).length)/cols)*h+70;
    const ink='#182a48',sub='#536782',grid='#e2e8f1';
    const text=(x,y,t,size=15,color=sub,weight=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'">'+t+'</text>';
    const line=(a,b,c,d,color,style='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+color+'" '+style+'/>';
    const dash=j=>s.rule&&j===2?'stroke-dasharray="2 5"':j?'stroke-dasharray="8 5"':'';
    let out='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" role="img" aria-label="'+heading+' by component failure probability" font-family="Segoe UI, Arial, sans-serif"><rect width="100%" height="100%" fill="#f5f7fc"/>';
    out+=text(26,44,heading,cols===1?Math.min(23,580/heading.length):32,ink,700);
    const meta=(single&&!s.stress?num(s.trials)+' connectivity · '+s.structureTrials+' topology trials':num(structural?(s.structureTrials||s.trials):s.trials)+' trials per point')+' · seed '+s.seed+(cols===1?'':' · '+levels.length+' levels');
    out+=text(26,76,meta,cols===1?15:18);
    const legendY=cols===1?110:cols===2?112:111;
    studies.forEach((a,j)=>{
      const x=26+(s.rule?(cols===1?120:188)*j:cols===1?0:345*j),y=legendY+(!s.rule&&cols===1?30*j:0),color=colorOf(a);
      out+=line(x,y-5,x+34,y-5,color,'stroke-width="4" '+dash(j))+text(x+44,y,s.rule?policyNames[a.rule]:lab(a),16,color,600);
    });
    const fx=cols>2?W-30:26,fy=cols>2?45:header-14;
    out+=text(fx,fy,'Values at '+num(v)+'% failure chance',cols===1?16:19,ink,600,cols>2?'end':'start');
    const axis=subtitle;
    if(cols>2)out+=text(fx,75,axis+((!s.rule||key==='probe')&&!structural&&s.route?' · '+s.route.join(' → '):''),16,sub,400,'end');
    else if(structural||s.rule)out+=text(cols===1?26:W-26,cols===1?(s.rule?150:170):fy,subtitle+(key==='probe'?' · '+s.route.join(' → '):''),15,sub,500,cols===1?'start':'end');
    for(const [idx,panel] of (single?overview:Object.keys(names)).entries()){
      const mode=single||panel,k=single?panel:key;
      const fraction=k in basic||['blocked','available'].includes(k)||['connected','capacity','service'].includes(k),percent=fraction||k==='inflation';
      let ceiling=1;
      if(!fraction){
        let peak=0;
        for(const a of studies)for(const series of a.rows)if(!single||series.mode===mode){
          for(let i=offset;i<offset+levels.length;i++)peak=Math.max(peak,series.points[i][k]??0);
        }
        if(peak>0){
          const unit=10**Math.floor(Math.log10(peak/4)) / 4;
          ceiling=4*Math.ceil(peak/(4*unit))*unit;
        }
      }
      const Y=p=>top+(1-p/ceiling)*height;
      const row=s.rows.find(r=>r.mode===mode),x0=14+(idx%cols)*w,y0=header+Math.floor(idx/cols)*h;
      out+='<g transform="translate('+x0+' '+y0+')"><rect x="6" y="4" width="362" height="284" rx="14" fill="white" stroke="#dce3ee"/>';
      const caption=single?metrics[k]+(spec.mainKeys.includes(k)?' †':''):names[mode];
      out+=text(24,36,caption,caption.length>25?17:20,ink,650);
      if(row.fixed&&!single)out+=text(346,35,'FIXED',13,sub,600,'end');
      studies.forEach((a,j)=>{
        const d=a.rows.find(r=>r.mode===mode).points[index];
        const value=d[k],label=value==null?'—':percent?pct(value):value>0&&value<.00005?'&lt;0.0001':display(value,value<1?4:2);
        if(s.rule)out+=text(22+j*116,65,policyNames[a.rule][0]+' '+label,15,colorOf(a),650);
        else out+=text(24+j*166,66,(a.config.type==='J'?'JUP ':'ACC ')+label,16,colors[a.config.type],600);
      });
      for(const f of [0,.25,.5,.75,1]){
        const y=Y(f*ceiling),x=X(lo+f*(hi-lo));
        const tick=percent?compact(f*ceiling*100)+'%':ceiling<.01&&f>0?(f*ceiling).toExponential(1):compact(f*ceiling);
        out+=line(left,y,left+width,y,grid)+text(left-9,y+5,tick,tick.length>5?12:14,sub,400,'end');
        out+=line(x,top,x,top+height,grid)+text(x,top+23+height,num(+(lo+f*(hi-lo)).toFixed(5))+'%',hi-lo<1?12:14,sub,400,'middle');
      }
      out+=line(X(v),top-3,X(v),top+height,'#8296b2','stroke-width="1.5" stroke-dasharray="3 4"');
      studies.forEach((a,j)=>{
        const d=a.rows.find(r=>r.mode===mode).points,c=colorOf(a);
        const pts=levels.map((p,i)=>d[i+offset][k]==null?'|':X(p).toFixed(2)+','+Y(d[i+offset][k]).toFixed(2)).join(' ');
        for(const segment of pts.split('|').map(t=>t.trim()).filter(Boolean)){
          if(!segment.includes(' ')){
            const [x,y]=segment.split(',');
            out+='<circle cx="'+x+'" cy="'+y+'" r="2.6" fill="'+c+'"/>';
            continue;
          }
          out+='<polyline points="'+segment+'" fill="none" stroke="'+c+'" stroke-width="3.6" stroke-linejoin="round" '+dash(j)+'/>';
        }
      });
      studies.forEach((a,j)=>{
        const d=a.rows.find(r=>r.mode===mode).points[index];
        if(d[k]!=null)out+='<circle cx="'+X(v)+'" cy="'+Y(d[k])+'" r="'+(s.rule?7-j*2.3:j?3.6:6)+'" fill="'+colorOf(a)+'" stroke="white" stroke-width="1.4"/>';
      });
      out+='<rect data-sweep-field="1" x="'+left+'" y="'+(top-6)+'" width="'+width+'" height="'+(height+12)+'" fill="transparent" style="cursor:crosshair"/></g>';
    }
    out+=text(W/2,H-38,'Chance per component (%)',18,ink,600,'middle');
    const profile=Object.entries(s.rates||{}).filter(([,p])=>p).map(([k,p])=>k+' '+num(100*p)+'%').join(', ')||'no random faults';
    if(cols>1)out+=text(W/2,H-12,s.rule?'Standby protection · '+({both:'nodes and links',vertices:'nodes only',links:'links only'})[s.scope]+' · '+Object.keys(s.manual).length+' manual faults · '+s.hit+' affected copies per manual fault':s.stress?'Local + global links exclude host cables · '+s.flows+' fixed flows × '+s.demand+' Gb/s · degraded links retain '+s.retained+'% · '+Object.keys(s.manual).length+' manual faults':'Fixed profile · '+profile+' · '+s.recovery.rule+' recovery · '+Object.keys(s.manual).length+' manual faults',cols===2?13:16,sub,400,'middle');
    return out+'</svg>';
  }
  function mount(container,studies,csv,save,initial){
    const s=studies[0],sections=[['full','Full range',0,s.levels.length-1],['tiny','0–0.1%',s.levels.indexOf(0),s.levels.indexOf(.1)],['low','0–10%',s.levels.indexOf(0),s.levels.indexOf(10)],['high','90–100%',s.levels.indexOf(90),s.levels.indexOf(100)]].filter(([k,t,a,b])=>k==='full'||a>=0&&b>a&&b-a<s.levels.length-1);
    const names=s.rule?(typeof Outages!=='undefined'?Outages:require('./outages')).scenarios:s.stress?stressSpec.stressNames:standardNames;
    const group=(label,entries)=>'<optgroup label="'+label+'">'+entries.map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</optgroup>';
    const selector=s.rule?group('Recovery',Object.entries(policyMetrics)):group('Connectivity',Object.entries(basic).filter(([k])=>k!=='probe'||s.route))+
      group('Components',Object.entries(spec.componentMetrics))+
      (s.stress?group('Stress metrics',Object.entries(stressSpec.stressStats).filter(([k])=>!componentKeys.includes(k))):'')+(s.structureTrials?
      group('Overview by scenario',Object.entries(names).map(([k,v])=>['overview-'+k,'Overview · '+v]))+
      group('Reachable host pairs',spec.routeKeys.map(k=>[k,metrics[k]]))+
      group('Live graph',Object.entries(spec.structureMetrics).filter(([k])=>!spec.mainKeys.includes(k)&&!spec.routeKeys.includes(k)&&!componentKeys.includes(k)))+
      group('Largest connected component',spec.mainKeys.map(k=>[k,metrics[k]])):'');
    container.innerHTML='<div class="sweepTools"><select aria-label="Plotted metric" id="sweepMetric">'+selector+'</select>'+ 
      (sections.length>1?'<select id="sweepZoom" aria-label="Zoom to probability range">'+sections.map(([k,t])=>'<option value="'+k+'">'+t+'</option>').join('')+'</select>':'')+
      '<label class="sweepFocus">Inspect <input type="range" step="1" min="0" id="sweepPoint" aria-label="Inspect probability"><strong></strong></label>'+
      '<button class="outline" id="sweepSVG">SVG</button><button class="outline" id="sweepCSV">CSV</button></div><div class="sweepDrawing"></div>'+
      '<div id="swValid"></div><details><summary>How to read the curves</summary><p>JUP denotes JUPITER Booster and ACC denotes MareNostrum 5 ACC. Each point averages independent trials. The same random draws are reused across probability levels. Reachability counts all configured pairs exactly, including offline endpoints. All hosts connected requires every pair to communicate. Surviving hosts connected requires at least two live hosts and a route between every live pair.</p>'+
      '<p>Overview shows eight measures for one scenario. Distance and traffic marked † use the largest connected component of the physical graph. Extra hops compares each reachable host pair with its own healthy shortest route. Trials with no eligible pair are omitted from distance averages. A gap means no defined observations. C counts active vertices times maximum degree. Installed hardware cost stays fixed.</p>'+
      '<p>Each scenario varies only the named components. Group outages affect all members together. The baseline uses only included manual faults. The custom profile keeps its own rates. Both fixed lines reuse one result at every level. The CSV includes standard errors for the reachable share.</p></details>';
    if(s.rule){
      container.querySelector('details').innerHTML='<summary>How to compare the policies</summary>'+
        '<p>C = Coarse removes the group of a failed vertex. F = Fine removes individual failed components. A = Active tries one spare for each protected component. A link failure alone does not trigger group removal.</p>'+
        '<p>All policies share primary failures. Spares fail independently with the same probability. For the busiest components the primary failures target high-traffic components, while standbys face random outages. A rack, group or regional outage disables every copy in that domain. Curves overlap when policies have the same outcome.</p>'+
        '<p>Pair reachability counts every configured host pair, including failed endpoints. All hosts connected requires full reachability. Surviving hosts connected requires at least two surviving hosts, all mutually reachable. Selected route uses '+s.route.join(' → ')+'. CSV includes standard errors for pair reachability. Costs count installed network hardware only.</p>';
    }
    if(s.stress){
      container.querySelector('details').innerHTML='<summary>How the stress tests work</summary>'+
        '<p>Internal network failures affect switches and inter-switch links independently. Compute hosts and their access cables stay installed. Degraded links keep '+s.retained+'% of their speed. Targeted tests remove the busiest switches or local + global links first using healthy shortest-path traffic, with ties shuffled. Each trial removes the same number as its random control.</p>'+
        '<p>A rack contains one occupied leaf switch and its primary hosts. A region contains two successive compute groups or islands, with a possible last singleton. One outage disables that entire domain. These are modeled failure domains.</p>'+
        '<p>Path inflation is the percentage increase in total hops for the same surviving host pairs. Local + global capacity sums the rates of working links between switches. Demand delivered uses '+s.flows+' simultaneous transfers at '+s.demand+' Gb/s each with fixed endpoints. Each route uses a shortest path and shares each direction equally. Blocked transfers deliver zero. Delivered throughput can increase if rerouting relieves congestion.</p>'+
        '<p>Components include every live vertex, even isolated switches and hosts. Outside largest excludes the largest. The 2+ vertices chart excludes all singletons. A blank distance means no eligible pairs survived. CSV includes all metrics.</p>';
    }
    const q=id=>container.querySelector(id),metric=q('#sweepMetric'),range=q('#sweepPoint'),drawing=q('.sweepDrawing'),zoom=q('#sweepZoom');
    let index=nearest(s.levels,initial==='overview-mixed'?30:10),columns=0;
    function draw(){
      const section=sections.find(([k])=>k===zoom?.value)||sections[0];range.min=section[2];range.max=section[3];
      index=Math.max(Number(range.min),Math.min(index,Number(range.max)));range.value=index;
      q('.sweepFocus strong').textContent=num(s.levels[index])+'%';
      columns=drawing.clientWidth>=1000?4:drawing.clientWidth>=550?2:1;
      drawing.innerHTML=chart(studies,metric.value,s.levels[index],zoom?.value,columns);
      const key=metric.value,by=key.startsWith('overview-');
      q('#swValid').textContent=componentKeys.includes(key)?'Mean counts per trial. Each isolated vertex counts as one component. Outside largest excludes the largest component.':by||key==='inflation'||spec.routeKeys.includes(key)||spec.mainKeys.includes(key)?studies.map(a=>{
        const rows=a.rows.filter(r=>!by||r.mode===key.slice(9)).map(r=>r.points[index]);
        const low=k=>Math.min(...rows.map(r=>r[k]));
        return (a.config.type==='J'?'JUP':'ACC')+' · '+(by?'':'min. ')+low('hostTrials')+' trials with host pairs · '+low('mainTrials')+' with 2+ connected vertices';
      }).join('   /   '):'';
    }
    if(initial)metric.value=initial;else if(s.route&&!s.rule)metric.value='probe';
    range.oninput=()=>{index=Number(range.value);draw();};
    metric.onchange=draw;if(zoom)zoom.onchange=draw;
    drawing.onpointermove=drawing.onclick=e=>{
      if(!e.target.hasAttribute('data-sweep-field')||e.pointerType==='touch'&&e.type!=='click')return;
      const r=e.target.getBoundingClientRect(),first=s.levels[Number(range.min)],last=s.levels[Number(range.max)];
      const next=nearest(s.levels,first+(last-first)*(e.clientX-r.left)/r.width);
      if(next!==index){index=next;draw();}
    };
    q('#sweepSVG').onclick=()=>save((s.rule?'recovery-'+s.config.type+'-':s.stress?'stress-':'sweep-')+metric.value+'.svg',chart(studies,metric.value,s.levels[index],zoom?.value),'image/svg+xml');
    q('#sweepCSV').onclick=()=>save(s.rule?'recovery-'+s.config.type+'.csv':s.stress?'stress.csv':'sweep.csv',csv(studies),'text/csv');
    draw();
    const resizer=new ResizeObserver(()=>{if(drawing.clientWidth&&columns!==(drawing.clientWidth>=1000?4:drawing.clientWidth>=550?2:1))draw();});
    resizer.observe(drawing);return ()=>resizer.disconnect();
  }
  return {chart,mount};
})();
if(typeof module!=='undefined')module.exports=SweepPlot;
