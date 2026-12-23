// Every control answers a press with a sound and a small push. Controls that
// already have their own sound keep it: the shared one only fills a silence.
const CONTROL='button,[role=button],[role=tab],summary,a[href],select';
const openDialogs=()=>document.querySelectorAll('dialog[open]').length;

export function pressSound(el){
  const label=(el.getAttribute('aria-label')||el.textContent||'').trim();
  if(el.getAttribute('aria-disabled')==='true')return 'deny';
  if(el.matches('.close')||/^(close|back|cancel|done|leave|main menu)\b/i.test(label))return 'close';
  if(el.getAttribute('role')==='tab')return 'tab';
  if(el.matches('summary'))return el.parentElement?.open?'close':'open';
  for(const state of ['aria-pressed','aria-checked','aria-expanded']){
    if(el.hasAttribute(state))return el.getAttribute(state)==='true'?'off':'on';
  }
  return el.matches('.gold,[type=submit]')?'confirm':'tap';
}

export function initPresses(audio){
  const push=el=>{
    if(!el.animate||el.matches('select'))return;
    const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.animate(calm?[{filter:'brightness(.8)'},{}]:[{scale:'.955',filter:'brightness(.84)'},{}],{duration:calm?110:150,easing:'ease-out'});
  };
  // Read the control before its own handler can change or replace it, then
  // speak up right after that handler if nothing else has.
  window.addEventListener('click',event=>{
    const el=event.target.closest?.(CONTROL);
    if(!el||el.disabled||el.matches('select'))return;
    const kind=pressSound(el),heard=audio.presses||0,dialogs=openDialogs();
    push(el);
    setTimeout(()=>{
      if((audio.presses||0)!==heard)return;
      const change=openDialogs()-dialogs;
      audio.press(change>0&&kind!=='confirm'?'open':change<0&&kind!=='confirm'?'close':kind);
    });
  },true);
  window.addEventListener('pointerdown',event=>{
    if(event.target.closest?.('button:disabled'))audio.press('deny');
  },true);
  window.addEventListener('change',event=>{
    const el=event.target;
    if(!el.matches?.('input,select'))return;
    if(el.matches('[type=checkbox],[type=radio]'))audio.press(el.checked?'on':'off');
    else if(el.matches('select,[type=range]'))audio.press('tap');
  },true);
  // Hotkeys either press a real button, which is heard above, or act on
  // their own. Camera keys and the duel's movement keys stay quiet.
  window.addEventListener('keydown',event=>{
    if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||audio.duelPhase||
      event.target.closest?.('input,select,textarea,'+CONTROL)||!/^(Key[A-Z]|Digit\d|Tab|Escape)$/.test(event.code))return;
    const heard=audio.presses||0,before=view();
    setTimeout(()=>{
      if((audio.presses||0)===heard&&view()!==before)audio.press('tab');
    });
  },true);
  // The parts of the screen a hotkey can change without pressing a button.
  const view=()=>openDialogs()+document.getElementById('arena')?.className+document.getElementById('field')?.className;
}
