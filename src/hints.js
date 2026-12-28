// Delegate to dynamically generated panels as well as static headings.
(()=>{
  let anchor,locked=false,delay;
  const tip=document.createElement('div');
  tip.className='helpBubble';
  tip.setAttribute('role','tooltip');
  const button=e=>e.target.closest?.('button.hint');
  function close(){
    clearTimeout(delay);tip.remove();anchor?.classList.remove('hintFocus');
    anchor=null;locked=false;
  }
  function open(el,pin=false){
    clearTimeout(delay);
    if(anchor===el&&locked)return;
    anchor?.classList.remove('hintFocus');
    anchor=el;locked=pin;
    el.classList.add('hintFocus');
    tip.textContent=el.getAttribute('aria-description');
    (el.closest('dialog')||document.body).append(tip);
    const r=el.getBoundingClientRect(),margin=12;
    const w=tip.offsetWidth,h=tip.offsetHeight;
    const x=Math.min(innerWidth-w-margin,Math.max(margin,r.left+(r.width-w)/2));
    const y=r.bottom+h+margin<innerHeight?r.bottom+7:Math.max(margin,r.top-h-7);
    tip.style.left=x+'px';tip.style.top=y+'px';
  }
  document.addEventListener('pointerover',e=>{
    const el=button(e);
    if(el&&e.pointerType==='mouse'&&!locked)open(el);
    if(tip.contains(e.target))clearTimeout(delay);
  });
  document.addEventListener('pointerout',e=>{
    if(anchor&&!locked&&(button(e)===anchor||e.target===tip)){
      clearTimeout(delay);
      delay=setTimeout(()=>{if(!locked)close();},140);
    }
  });
  document.addEventListener('focusin',e=>{
    const el=button(e);
    if(el&&el.matches(':focus-visible'))open(el);
    else if(anchor&&el!==anchor)close();
  });
  document.addEventListener('focusout',e=>{if(e.target===anchor)close();});
  document.addEventListener('click',e=>{
    const el=button(e);
    if(!el){if(!tip.contains(e.target))close();return;}
    e.preventDefault();e.stopPropagation();
    if(anchor===el&&locked)close();else open(el,true);
  },true);
  document.addEventListener('keydown',e=>{
    if(anchor&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
  },true);
  document.addEventListener('close',close,true);
  window.addEventListener('resize',close);
  window.addEventListener('scroll',e=>{if(e.target!==tip)close();},true);
})();
