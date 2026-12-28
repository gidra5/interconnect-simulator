// Optional release step. Node 22.13+ and marked 17.0.5 are needed only for this step.
// Running index.html does not require Node or a network connection.
const fs=require('node:fs'),path=require('node:path'),{marked}=require('marked');
require('./build.js');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const chapters={'README.md':'Manual','DEMO_UA.md':'Українська інструкція','examples/RESULTS.md':'Reliability','examples/COSTS.md':'Costs','examples/UPGRADES.md':'Upgrades'};
const full=process.argv.includes('--full');
if(!full){
  delete chapters['examples/COSTS.md'];
  delete chapters['examples/UPGRADES.md'];
}
const assets=Object.fromEntries(fs.readdirSync(path.join(__dirname,'examples')).filter(x=>/\.(csv|svg)$/.test(x)&&(full||!['recovery.csv','hybrid.svg','passive.svg'].includes(x))).map(x=>['examples/'+x,read('examples/'+x)]));
const tabs={};
for(const [file,title] of Object.entries(chapters)){
  const source=read(file);
  const body=marked.parse(full?source:source.replace(/<!-- full-only -->[\s\S]*?<!-- end-full-only -->/g,''))
    .replaceAll('<table>','<div class="scroll"><table>').replaceAll('</table>','</table></div>')
    .replace('<h3>Topology metrics</h3>','<h3 id="bookMetrics">Topology metrics</h3>')
    .replace(/<a href="([^"]+)"/g,(tag,url)=>{
      if(/^https?:/.test(url))return tag+' target="_blank" rel="noopener noreferrer"';
      if(url==='index.html')return '<a href="#" data-book-close';
      if(url==='#topology-metrics')return '<a href="#" data-book-scroll';
      const target=path.posix.join(path.posix.dirname(file),url);
      if(Object.hasOwn(chapters,target))return '<a href="#" data-chapter="'+target+'"';
      if(Object.hasOwn(assets,target))return '<a href="#" data-asset="'+target+'"';
      throw Error('Missing link '+url);
    });
  tabs[file]={title,body};
}
tabs.assets={title:'Example files',body:'<h2>Download examples</h2><p>These tables and diagrams are stored in this file. Click a name to save a copy.</p><ul>'+
  Object.keys(assets).map(key=>'<li><a href="#" data-asset="'+key+'">'+path.basename(key)+'</a></li>').join('')+'</ul>'};
function handbook(tabs,assets){
  const brief=$('guide').onclick;
  function menu(key){
    const links='<div class="bookNav">'+Object.entries(tabs).map(([k,t])=>'<button class="'+(k===key?'primary':'outline')+'" data-chapter="'+k+'">'+t.title+'</button>').join('')+'</div>';
    if(!key){
      brief();
      $('body').insertAdjacentHTML('afterbegin',links);
    }else{
      popup(tabs[key].title,links+'<div class="bookContent">'+tabs[key].body+'</div>');
    }
    $('dialog').scrollTop=0;
  }
  $('guide').onclick=()=>menu();
  $('body').addEventListener('click',e=>{
    const link=e.target.closest('[data-asset],[data-chapter],[data-book-close],[data-book-scroll]');
    if(!link)return;
    e.preventDefault();
    if(link.hasAttribute('data-book-close'))return closeDialog();
    if(link.hasAttribute('data-book-scroll'))return $('bookMetrics').scrollIntoView();
    if(link.dataset.chapter)return menu(link.dataset.chapter);
    const f=link.dataset.asset;
    download(f.split('/').pop(),assets[f],f.endsWith('.csv')?'text/csv;charset=utf-8':'image/svg+xml');
  });
}
const style='<style>dialog:has(.bookNav){width:min(930px,96vw)}.bookNav{display:flex;flex-wrap:wrap;gap:6px;padding:10px 0}.bookNav button{font-size:13px;padding:7px 11px}.bookContent{line-height:1.6}.bookContent h1{margin:18px 0;white-space:normal}.bookContent h2{margin:22px 0 8px}.bookContent pre{overflow:auto;background:#eef3fa;padding:10px}.bookContent a{color:#4737c9;text-decoration:underline}.bookContent tr td:first-child{white-space:normal}.bookContent h3{scroll-margin-top:75px}.bookContent .scroll{max-height:none}</style>';
const data=JSON.stringify([tabs,assets]).replaceAll('<','\\u003c');
const app=read('index.html').replace('</head>',style+'</head>').replace('</body>',()=>'<script>('+handbook.toString()+')(...'+data+');</script></body>');
fs.writeFileSync(path.join(__dirname,'index.html'),app);
