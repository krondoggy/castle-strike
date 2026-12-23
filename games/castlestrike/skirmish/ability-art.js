import {designs} from './ability-designs.js';
import {motifs} from './ability-motifs.js';

// Backlight, face, highlight, deepest shadow, enamel.
const materials={
  sun:['bf5a07','ffb01b','fff7a9','641d0c','ff5620'],
  amber:['b93116','ff8439','ffedaa','641d0e','ffe357'],
  blood:['a00a28','fa3857','ffcd90','580626','ffdc39'],
  rose:['ad0d57','ff68ad','ffe2db','601243','ffdb62'],
  fire:['c21806','ff5122','ffd648','7b0c16','fff68d'],
  ember:['842415','f16932','ffe589','380d1a','ffbd1f'],
  jade:['01845a','3be9a3','d0ffc5','005340','ffe562'],
  wild:['12732c','76d843','ecffa8','163817','ffd263'],
  venom:['699509','b3ef1b','faff95','23450d','f080ff'],
  iron:['31538a','94b9e8','f2feff','1b2945','ffaf32'],
  stone:['765035','c49970','ffe9b9','382331','ff8132'],
  bone:['685876','d3c5ab','fffade','2b193d','81ffb0'],
  tide:['006f91','1dcbc8','bcfff9','08465e','74fdf0'],
  thunder:['1628b9','6488ff','d0f5ff','151c60','ffda53'],
  snow:['0267bc','47caff','dcffff','153c8b','bcffff'],
  dusk:['47157f','9651ef','ecbcff','2e0d48','ff548f'],
  spirit:['5523aa','b978fa','ffdaff','45136c','52ffda'],
};

const effects={
  rays:'M0 4L29 24 13 0ZM27 0L34 25 41 0ZM64 4L38 31 64 15ZM64 43L43 37 64 61ZM50 64L36 41 40 64ZM0 60L28 40 11 64ZM0 20L24 30 0 36Z',
  burst:'M1 41L15 31 0 21 21 23 8 4 26 14 34 0 40 21 59 3 51 26 64 34 49 39 64 53 42 48 46 64 31 55 16 64 18 47 0 55 10 40Z',
  slash:'M0 55L64 1 40 37 7 64 18 45ZM0 40L36 19 0 50ZM64 22L45 46 64 32Z',
  gust:'M0 24L38 15 0 34ZM0 41L56 22 0 50ZM7 64L57 35 24 64ZM39 64L63 43 53 64Z',
  stars:'M8 4L11 11 18 14 11 16 8 22 6 16 0 14 6 11ZM52 37L55 46 64 50 55 52 52 61 49 52 40 50 49 46ZM47 3L52 9 47 14 42 9ZM9 40L14 46 9 52 4 46Z',
  wings:'M1 4L32 28 63 4 59 26 51 32 63 30 51 44 58 43 46 54 19 54 6 43 13 44 1 31 13 32 5 26Z',
  wall:'M1 58V10H9V20H17V10H24V20H39V10H47V20H55V10H63V58L53 53V35H46V52H20V35H13V53Z',
  ring:'M32 2A30 30 0 1 0 32 62A30 30 0 1 0 32 2M32 8A24 24 0 1 1 32 56A24 24 0 1 1 32 8Z',
  target:'M30 0H34V17H30ZM30 47H34V64H30ZM0 30H17V34H0ZM47 30H64V34H47ZM9 19Q12 8 24 7ZM55 19Q52 8 40 7ZM9 45Q12 56 24 57ZM55 45Q52 56 40 57Z',
  thorns:'M0 60L14 42 0 40 11 31 0 15 20 24 17 1 31 20 46 1 43 24 63 15 53 31 64 40 50 42 64 60 39 48 31 64 23 48Z',
  sweep:'M1 58Q14 7 61 8Q25 18 1 58ZM5 64Q47 45 58 7Q59 52 5 64Z',
  chain:'M2 5L12 2 22 11 13 22 3 16ZM42 51L50 43 60 49 61 60 52 62ZM42 10L55 2 63 14 47 23ZM1 51L16 42 24 52 9 62Z',
  ripple:'M0 31Q31 14 64 31Q32 22 0 31ZM1 41Q28 66 63 41Q33 76 1 41ZM3 36Q29 51 61 36Q34 59 3 36Z',
  cross:'M24 0H40V19H64V34H40V64H24V34H0V19H24Z',
  rain:'M13 0L7 28 2 25ZM28 0L19 39 14 33ZM47 0L40 29 35 24ZM63 0L56 37 50 32ZM14 40L8 63 2 56ZM57 33L49 64 43 60Z',
  shards:'M0 6L16 11 20 21ZM6 27L15 34 1 40ZM16 43L13 58 0 61ZM53 39L64 48 61 59ZM43 53L49 64 35 60ZM48 16L51 1 60 7ZM59 18L64 28 50 31Z',
  orbit:'M5 8Q13 35 64 49Q17 49 5 8ZM7 58Q44 45 57 2Q55 51 7 58ZM5 43L11 38 16 43 11 48Z',
  bolts:'M10 0L1 26 12 21 2 42 20 17 9 17 22 0ZM55 64L64 37 52 42 63 17 41 48 54 46 44 64Z',
  flame:'M3 47L1 24 14 37 3 3 28 26 29 0 41 24 59 2 53 36 63 23 58 52 34 63Z',
  blood:'M10 9Q-2 27 10 30Q22 27 10 9ZM54 34Q40 55 54 57Q67 55 54 34ZM50 1Q40 13 50 18Q59 15 50 1ZM7 44Q-1 59 7 60Q17 58 7 44Z',
  claw:'M0 10L9 3 39 55ZM16 6L29 0 52 59ZM37 7L46 0 64 50Z',
  moon:'M36 2C-8 1-11 58 32 62Q53 60 61 40C29 63 3 19 36 2Z',
  swirls:'M2 48Q2 5 52 5Q12 15 2 48ZM9 57Q59 62 62 15Q51 50 9 57Z',
  runes:'M3 12L12 3 19 12 12 21ZM48 49L55 41 62 49 55 57ZM44 11L51 3 62 12 54 23ZM1 50L11 41 19 50 11 59Z',
  web:'M0 0L32 24 64 0 42 31 64 58 32 39 1 64 21 31ZM0 30L30 34 64 26 64 35 32 30 0 37Z',
};

const cache=new Map();
function draw(recipe){
  const [shape,palette,trail,seal]=recipe.split(' ');
  const [a,b,c,d,e]=materials[palette];
  const [body,shade,gem]=motifs[shape];
  const paint=(path,color,edge=0)=>'<path d="'+path+'" fill="'+color+'"'+
    (edge?' stroke="#0e0a18" stroke-width="'+edge+'" stroke-linejoin="round" paint-order="stroke"':'')+'/>';
  // A second silhouette distinguishes chained effects from a plain cast.
  const mark=seal?'<g transform="translate(34 31) scale(.48)">'+
    paint(motifs[seal][0],'url(#inlay)',7)+paint(motifs[seal][1],'#'+d)+paint(motifs[seal][2],'#fff9dc')+'</g>':'';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <defs>
      <radialGradient id="glow" cx=".46" cy=".46" r=".64">
        <stop stop-color="#${b}"/><stop offset=".56" stop-color="#${a}"/><stop offset="1" stop-color="#0a0716"/>
      </radialGradient>
      <linearGradient id="bevel" x2=".32" y2="1">
        <stop stop-color="#fff"/><stop offset=".3" stop-color="#${c}"/><stop offset=".65" stop-color="#${b}"/><stop offset="1" stop-color="#${a}"/>
      </linearGradient>
      <linearGradient id="inlay" x2=".15" y2="1">
        <stop stop-color="#fff9df"/><stop offset=".49" stop-color="#${e}"/>
      </linearGradient>
    </defs>
    <path fill="url(#glow)" d="M0 0H64V64H0Z"/>
    <g opacity=".65">${paint(effects[trail],'url(#bevel)')}</g>
    <g opacity=".6" transform="translate(0 2)">${paint(body,'#0b0912',5)}</g>
    ${paint(body,'url(#bevel)',4)}
    ${paint(shade,'#'+d)}
    ${paint(gem,'url(#inlay)',2)}
    ${mark}
  </svg>`;
  return 'data:image/svg+xml,'+encodeURIComponent(svg.replace(/>\s+</g,'><'));
}

// The image isolates its gradient IDs. Identical abilities share one cached
// image source across the guide, recruit strip, inspection and Academy.
export function abilityIcon(id,move='trait'){
  const key=id+'-'+move;
  if(cache.has(key))return cache.get(key);
  const recipe=designs[id]?.[move==='trait'?0:Number(move)+1];
  if(!recipe)throw Error('Unknown unit ability '+key);
  const html='<i class="ability-icon" aria-hidden="true" data-ability-icon="'+key+'">'+
    '<img alt="" draggable="false" src="'+draw(recipe)+'"></i>';
  cache.set(key,html);
  return html;
}
