import { dawnArt } from './spell-art-dawn.js';
import { wildArt } from './spell-art-wild.js';
import { stormArt } from './spell-art-storm.js';

const heroes={...dawnArt,...wildArt,...stormArt};
// The one shared ability is a winged boot trailing two streaks of wind.
const dash=['tide',
  'M24 11 45 6 39 30 45 38 57 40 60 48 50 53H27L16 49 19 39 26 32Z M3 13 31 23 30 40 17 37 8 29 21 32 9 25Z',
  'M35 14 43 10 37 30 42 38 34 33ZM19 44 33 48 58 44 57 49 48 52 28 51 18 48Z',
  'M7 16 28 24 27 29 14 23ZM26 12 42 8 30 16 29 22ZM42 39 55 41 46 44Z',
  'M22 32 29 27 36 34 28 41ZM24 10 47 5 45 12 24 17Z',
  'M0 39 25 38 15 42ZM1 53 30 48 22 54ZM18 60 57 52 45 58Z'];

// Parry belongs to every hero too: a shield that turns a blade aside.
const guard=['sun',
  'M14 12 32 6 50 12V31Q49 48 32 58 15 48 14 31Z',
  'M32 11 45 16V31Q44 44 32 52Z',
  'M19 16 30 12V17L20 21ZM19 26 23 24V36Z',
  'M26 27 32 18 38 27 47 32 38 37 32 46 26 37 17 32Z',
  'M44 4 60 20 57 23 41 7ZM50 0 64 14 62 16 48 2Z'];

// Backlight, shadow plane, polished midtone, edge light and inlay.
// Distinct materials let each kit mix metal, fire, frost and other magic.
const pigments={
  sun:   ['#d5670c','#773013','#ffb72a','#fff6a6','#ff4933'],
  amber: ['#c84b10','#772315','#ff903b','#fff0ab','#ff5023'],
  fire:  ['#dc2407','#811225','#ff5521','#ffdd73','#fff246'],
  blood: ['#ba1131','#540e2b','#ff3550','#ffb787','#ffce42'],
  iron:  ['#2962a1','#203559','#96b4dd','#edfaff','#ffa722'],
  frost: ['#007bcb','#144790','#39ddff','#d4ffff','#5886ff'],
  storm: ['#3840c5','#201a83','#639fff','#d2faff','#ffef62'],
  spirit:['#6920a9','#49146e','#b489ff','#f4dcff','#5efff0'],
  dusk:  ['#5a17a8','#32105b','#9655ed','#e9bdff','#ff5daa'],
  venom: ['#529719','#264411','#8fdd28','#f5ff8b','#d176ff'],
  wild:  ['#087647','#0d492f','#37cf6a','#d9fc8a','#ffc64c'],
  rose:  ['#ae185e','#6a114d','#ff75aa','#ffdebd','#aaff69'],
  tide:  ['#08678f','#124263','#45dfda','#caffff','#66fdfc'],
};

// The SVG lives in its own image, so a spell can appear in the draft,
// spellbook and HUD together without gradients colliding or external files.
const cache=new Map();
function paint([palette,shape,shade,glint,accent,trail]){
  const [glow,deep,mid,light,jewel]=pigments[palette];
  const path=(d,fill,edge=0)=>d?'<path d="'+d+'" fill="'+fill+'"'+
    (edge?' stroke="#100d1b" stroke-width="'+edge+'" stroke-linejoin="round" paint-order="stroke"':'')+'/>':'';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="a" cx=".53" cy=".48" r=".68">
        <stop stop-color="${mid}"/><stop offset=".42" stop-color="${glow}"/>
        <stop offset=".86" stop-color="#0a0816"/><stop offset="1" stop-color="#04030b"/>
      </radialGradient>
      <linearGradient id="b" x2=".38" y2="1">
        <stop stop-color="#fffdeb"/><stop offset=".28" stop-color="${light}"/>
        <stop offset=".62" stop-color="${mid}"/><stop offset=".94" stop-color="${glow}"/>
      </linearGradient>
      <linearGradient id="c" x2=".4" y2="1">
        <stop stop-color="${deep}"/><stop offset="1" stop-color="#120b23"/>
      </linearGradient>
      <linearGradient id="d" x2=".25" y2="1">
        <stop stop-color="#fff9d6"/><stop offset=".42" stop-color="${jewel}"/>
        <stop offset="1" stop-color="${jewel}"/>
      </linearGradient>
    </defs>
    <path fill="url(#a)" d="M0 0H64V64H0Z"/>
    <path opacity=".28" fill="#0b0318" d="M0 26 37 34 0 9ZM64 17 43 28 64 6ZM16 64 34 41 25 64ZM40 0 32 17 33 0ZM64 42 30 33 64 59ZM0 63 26 40 0 51Z"/>
    <g opacity=".76">${path(trail,'url(#b)')}</g>
    <path fill="${light}" d="M9 9l1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM50 50l1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM53 18l2-2 2 2-2 2ZM10 44l1-2 2 2-2 1Z"/>
    <g transform="translate(0 2)" opacity=".62">${path(shape,'#0b0716',5)}</g>
    ${path(shape,'url(#b)',4.4)}
    ${path(shade,'url(#c)')}
    ${path(glint,'#fffef2')}
    ${path(accent,'url(#d)',2.6)}
  </svg>`;
  return 'data:image/svg+xml,'+encodeURIComponent(svg.replace(/>\s+</g,'><'));
}

export function rune({icon}){
  if(!cache.has(icon)){
    const [hero,key]=icon.split('-');
    const art=icon==='dash'?dash:icon==='guard'?guard:heroes[hero][key];
    cache.set(icon,'<i class="spell-rune" aria-hidden="true" data-spell-icon="'+icon+'">'+
      '<img alt="" draggable="false" src="'+paint(art)+'"></i>');
  }
  return cache.get(icon);
}
