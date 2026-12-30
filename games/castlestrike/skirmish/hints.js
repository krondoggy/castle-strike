// One shared tip for the field and all building windows. A dialog is in
// the browser's top layer, so its tips belong inside it.
export function initHints(passEscape=()=>false){
  const tip=document.createElement('div');
  tip.id='field-hint';
  tip.setAttribute('role','tooltip');
  tip.hidden=true;
  let anchor,pending,held,swallow,timer,pinned;
  const toggle=el=>el.matches('.hint-seal,.tip-toggle');
  const hit=e=>e.target.closest?.('[data-hint]');
  // An attacked gate can fall while the pointer is still on its alert.
  // Watch for a changed hint or removal of the currently inspected unit.
  const changes=new MutationObserver(changes=>{
    if(anchor&&(!anchor.isConnected||changes.some(c=>c.target===anchor||c.attributeName==='hidden')))position(anchor);
  });
  function clear(){
    clearTimeout(timer);
    pending=held=null;
    pinned=false;
    if(!anchor)return;
    changes.disconnect();
    const ids=(anchor.getAttribute('aria-describedby')||'').split(' ').filter(id=>id&&id!==tip.id);
    if(ids.length)anchor.setAttribute('aria-describedby',ids.join(' '));
    else anchor.removeAttribute('aria-describedby');
    if(toggle(anchor))anchor.setAttribute('aria-expanded','false');
    anchor=null;
    tip.hidden=true;
    tip.remove();
  }
  function reveal(el){
    clear();
    if(!el.isConnected||!el.dataset.hint||!el.getClientRects().length)return;
    anchor=el;
    (el.closest('dialog[open]')||document.body).append(tip);
    tip.hidden=false;
    position(el);
    // A live unit or the currently selected entry can disappear mid-hover.
    const panel=el.closest('#inspection,#book-entry,#book-units,#book-trait,#details,#skill-detail,#service-content');
    if(panel)changes.observe(panel,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    changes.observe(el,{attributes:true,attributeFilter:['data-hint']});
    el.setAttribute('aria-describedby',[el.getAttribute('aria-describedby'),tip.id].filter(Boolean).join(' '));
    if(toggle(el))el.setAttribute('aria-expanded','true');
  }
  function position(el){
    if(!el.isConnected||!el.getClientRects().length)return clear();
    const [title,...lines]=el.dataset.hint.split('\n');
    if(lines.length){
      const heading=document.createElement('b');
      heading.textContent=title;
      const art=el.querySelector('.ability-icon,.spell-rune,.stat-icon');
      if(art)heading.prepend(art.cloneNode(true));
      tip.replaceChildren(heading,document.createTextNode(lines.join('\n')));
    }else tip.textContent=title;
    const r=el.getBoundingClientRect(),pad=9,w=tip.offsetWidth,h=tip.offsetHeight;
    const x=Math.max(pad,Math.min(innerWidth-w-pad,r.left+(r.width-w)/2));
    const above=r.top-h-pad,below=r.bottom+pad;
    const y=above>=pad?above:Math.max(pad,Math.min(innerHeight-h-pad,below));
    tip.style.left=x+'px';
    tip.style.top=y+'px';
  }
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse'||e.buttons)return;
    const el=hit(e);
    // Recruit cards already have their own detailed mouse and keyboard panel.
    if(!el||el.hasAttribute('data-unit')||el===anchor||el===pending)return;
    clear();
    pending=el;
    timer=setTimeout(()=>reveal(el),240);
  });
  document.addEventListener('pointerout',e=>{
    const el=anchor||pending;
    if(!pinned&&e.pointerType==='mouse'&&el&&el.contains(e.target)&&!el.contains(e.relatedTarget))clear();
  });
  // Opening a window focuses its first button. After a tap nobody asked for its tip.
  let tapped=false;
  document.addEventListener('keydown',()=>{tapped=false;},true);
  document.addEventListener('focusin',e=>{
    if(tapped)return;
    const el=hit(e);
    if(el?.matches(':focus-visible:not([data-unit])'))reveal(el);
  });
  document.addEventListener('focusout',e=>{if(anchor===e.target)clear();});
  document.addEventListener('pointerdown',e=>{
    tapped=e.pointerType==='touch';
    swallow=null;
    const el=hit(e);
    if(el&&el===anchor&&toggle(el))return;
    clear();
    if(!el||e.pointerType==='mouse'||!e.isPrimary||e.button!==0||toggle(el))return;
    held={id:e.pointerId,x:e.clientX,y:e.clientY};
    timer=setTimeout(()=>{
      reveal(el);
      // A long press reveals the explanation without spending, moving or toggling.
      swallow=el;
    },450);
  },true);
  document.addEventListener('pointermove',e=>{
    if(held?.id===e.pointerId&&Math.hypot(e.clientX-held.x,e.clientY-held.y)>6)clear();
  },{capture:true,passive:true});
  document.addEventListener('pointerup',e=>{if(held?.id===e.pointerId)clear();},true);
  document.addEventListener('pointercancel',clear,true);
  document.addEventListener('click',e=>{
    const el=hit(e);
    if(!el||!(el===swallow&&e.detail)&&!toggle(el))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(el===swallow){swallow=null;return;}
    if(el===anchor&&pinned)clear();
    else{
      reveal(el);
      pinned=true;
    }
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&anchor){
      // One Escape can dismiss a tip and cancel a formation gesture. In
      // a dialog dismiss the tip first, leaving the dialog itself open.
      if(anchor.closest('dialog')||!passEscape()){
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      clear();
    }
  },true);
  document.addEventListener('close',clear,true);
  document.addEventListener('scroll',clear,true);
  window.addEventListener('resize',clear);
  window.addEventListener('blur',clear);
  return clear;
}
