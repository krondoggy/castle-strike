import { minuteOfDay, skyPhase, skyProgress } from './daylight.js';

const ticks=Array.from({length:24},(_,i)=>
  '<path transform="rotate('+i*15+' 36 36)" d="M36 2v'+(i%6?3:6)+'"/>').join('');

// A fixed landscape under the moving sun or moon. The marker on the
// brass rim makes one full turn each day, with noon at the top.
const face=`<span class="sky-face" aria-hidden="true">
  <svg viewBox="0 0 72 72">
    <path class="sky-stars" fill="#dbf8ff" d="M16 26h6m-3-3v6m24-12h5m-2-3v6M53 32h5m-2-3v6M28 16h2v2h-2zM36 35h2v2h-2z" stroke="#dbf8ff" stroke-width="1.6"/>
    <g class="sky-orb">
      <g class="sky-sun">
        <circle r="15" fill="#ffcc40" opacity=".3"/>
        <path fill="#ffbf26" stroke="#ffea83" stroke-width="1.2" d="M0-15 3-7 11-11 7-3 15 0 7 3 11 11 3 7 0 15-3 7-11 11-7 3-15 0-7-3-11-11-3-7Z"/>
        <circle r="7.6" fill="#fff9be" stroke="#ffb025" stroke-width="1.5"/>
      </g>
      <g class="sky-moon">
        <circle r="15" fill="#96caff" opacity=".15"/>
        <path fill="#fffce2" stroke="#bcf2ff" stroke-width="1.4" d="M-1-11A11 11 0 1 0 11 4Q-4 8-1-11Z"/>
        <path fill="#fff" d="M7-10 8-7 11-6 8-5 7-2 6-5 3-6 6-7Z"/>
      </g>
    </g>
    <path class="sky-ridge" d="M2 43 16 35 27 44 39 39 44 41 56 31 71 43V69H2Z"/>
    <path fill="#090f23" d="M1 46 15 43 22 47 27 46V39H26V36H29V38H32V36H35V39H34V44H39V41H38V38H41V40H44V38H47V41H46V46L52 44 57 36 62 43H60L66 47 71 46V72H1Z"/>
    <path fill="#ffc464" d="M30 40h1.8v3H30zM42 42h1.8v2H42z"/>
    <circle cx="36" cy="36" r="32" stroke="#281a15" stroke-width="7" fill="none"/>
    <circle cx="36" cy="36" r="28" stroke="#c29352" stroke-width="1.3" fill="none"/>
    <g stroke="#d8a461" stroke-width="1.4">${ticks}</g>
    <path class="sky-hand" fill="#fff6bf" stroke="#71300a" stroke-width="1" d="M36 11 31 2H41Z"/>
  </svg></span>
  <span class="sky-reading"><span class="sky-phase"></span><span class="sky-time"></span></span>`;

export function skyClock(root){
  root.innerHTML=face;
  const phase=root.querySelector('.sky-phase'),time=root.querySelector('.sky-time');
  const orb=root.querySelector('.sky-orb'),hand=root.querySelector('.sky-hand');
  let previous=-1;
  return seconds=>{
    const minute=minuteOfDay(seconds);
    if(minute===previous)return;
    previous=minute;
    const name=skyPhase(minute);
    if(root.dataset.phase!==name){
      root.dataset.phase=name;
      phase.textContent=name;
    }
    // The readout rounds down to five minutes so it stays readable at fast speed.
    const mm=String(Math.floor(minute%60/5)*5).padStart(2,'0');
    const label=(Math.floor(minute/60)%12||12)+':'+mm+(minute<720?' AM':' PM');
    if(time.textContent!==label)time.textContent=label;
    const progress=skyProgress(minute);
    const x=16+40*progress,y=38-16*Math.sin(Math.PI*progress);
    orb.setAttribute('transform','translate('+x.toFixed(2)+' '+y.toFixed(2)+')');
    hand.setAttribute('transform','rotate('+(minute/4-180)+' 36 36)');
  };
}
