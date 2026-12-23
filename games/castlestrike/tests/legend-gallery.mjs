// Render the actual turntable rigs at print scale. Use --atlas to regenerate
// the six recruitment close-ups when a model changes.
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LEGENDS } from '../src/legends.js';
import { ARMIES } from '../skirmish/armies.js';
import { SIEGE_SPECIALS } from '../skirmish/legendary-siege.js';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const art=name=>new URL('../assets/'+name,import.meta.url);
const src=async(name,type='image/webp')=>'data:'+type+';base64,'+(await readFile(art(name))).toString('base64');
const output=new URL('../../../test-results/',import.meta.url);
await mkdir(output,{recursive:true});
const code=await build({stdin:{contents:`
  export * as THREE from '../vendor/three.module.js';
  export { animateUnit,createUnitModel } from '../src/unit-models.js';
  export { miniature } from '../src/figure-view.js';
`,resolveDir:fileURLToPath(new URL('.',import.meta.url))},bundle:true,write:false,minify:true,format:'iife',globalName:'Game'});
const data=Object.values(LEGENDS).map(d=>({...d,house:ARMIES[d.faction].name,move:SIEGE_SPECIALS[d.id].name}));
const tones=[['#82dcff','#3260ac'],['#ffbd70','#ae3819'],['#d398ff','#793494'],['#c3ef8a','#3b8744'],['#80edff','#1666ab'],['#ffc7ac','#b3464b']];
const browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
try{
  const page=await browser.newPage({viewport:{width:1728,height:1098},offline:true});
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    @font-face{font-family:Cinzel;src:url(${await src('cinzel.ttf','font/ttf')})}
    @font-face{font-family:Inter;src:url(${await src('inter.ttf','font/ttf')})}
    *{box-sizing:border-box}body{margin:0;background:linear-gradient(#171d28,#16111a 70%,#211615);padding:17px 28px 28px;color:#ffe4a6;font:800 32px/1.1 Cinzel;text-shadow:1px 3px 2px #050407}
    header,article,footer{display:flex;align-items:center;justify-content:space-between}
    header{height:78px;padding:0 1px 12px;font-size:44px}
    header b{font-size:23px;color:#ffdd97;letter-spacing:.06em}header span{color:#c99d64}
    main{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
    section{isolation:isolate;position:relative;overflow:hidden;box-shadow:0 5px 15px #08050cf0,0 0 0 3px #302323;border:1px solid #d1994a;background:#0b0b1a}
    aside{height:331px;position:relative;overflow:hidden}
    aside:before{content:"";position:absolute;inset:0;background:url(${await src('ui/gate-realms.webp')}) var(--x) var(--y)/204% 306%;opacity:.35}
    aside:after{content:"";position:absolute;inset:0;background:radial-gradient(closest-side,var(--glow),transparent 135%),linear-gradient(180deg,#130a23a3,#0f102052 53%,#100f19e6)}
    canvas{width:100%;height:100%;position:relative;z-index:2;filter:drop-shadow(0 9px 8px #040212cf)}
    i{display:block;width:56px;height:58px;border:1px solid #c99d64;background:url(${await src('ui/gate-seals.webp')}) var(--mark)/300% 300%;box-shadow:inset 0 0 6px #000;margin-right:15px}
    article,footer{height:83px;border-bottom:1px solid #b18450;padding:10px 16px;background:linear-gradient(90deg,var(--glow),#230f0d40 90%),url(${await src('ui/gate-oak.webp')}) center/cover}
    article{justify-content:start;color:#fff0d2}
    footer{height:62px;border-top:1px solid #b18450;border-bottom:none;font-size:19px;background-size:125% auto;background-blend-mode:multiply}
    small{display:block;font:900 13px Inter;letter-spacing:.145em;color:var(--ink);text-transform:uppercase;margin-bottom:1px}
    footer small{font-size:10px;letter-spacing:.125em;color:#cda368}footer div+div{text-align:right}
    </style><header><div>Castle Strike <span>✦</span> Legendary Siege</div><b>Keep III &nbsp; ◆ &nbsp; One per commander</b></header>
    <main>${data.map(({id,house,name,move,ability},n)=>`<section style="--mark:${n%3*50}% ${n<3?0:49}%;--x:${n%2?99.5:.5}%;--y:${Math.floor(n/2)*50}%;--ink:${tones[n][0]};--glow:${tones[n][1]}69">
    <article><i></i><div><small>${house}</small>${name}</div></article>
    <aside><canvas id="${id}" width="1080" height="662"></canvas></aside>
    <footer><div><small>Trait</small>${ability}</div><div><small>Special</small>${move}</div></footer></section>`).join('')}</main>`);
  await page.addScriptTag({content:code.outputFiles[0].text});
  const atlas=await page.evaluate(async({data,tones})=>{
    await document.fonts.ready;
    const {THREE,animateUnit,createUnitModel,miniature}=Game;
    const sheet=document.createElement('canvas'),icon=document.createElement('canvas');
    const size=256;
    sheet.width=size*3;sheet.height=size*2;
    icon.width=icon.height=size;
    const strip=sheet.getContext('2d'),ctx=icon.getContext('2d');
    for(const [i,{id}] of data.entries()){
      const root=createUnitModel(id);
      root.userData.phase=.35;
      animateUnit(root,{action:'idle'},.3,true);
      const canvas=document.getElementById(id);
      root.rotation.set([.19,.21,.164,.125,.282,.141][i],[.407,.752,.317,.284,.814,.127][i],0,'XYZ');
      const {min,max}=new THREE.Box3().setFromObject(root,true);
      const k=Math.min((canvas.width-47)/(max.x-min.x),(canvas.height-50)/(max.y-min.y));
      miniature(canvas,true)(root,0,k,canvas.height/2+(max.y+min.y)*k/2,canvas.width/2-(max.x+min.x)*k/2);

      // Aim the card crop at the helm or the face, not the body origin.
      root.rotation.set(.132,[.267,.106,.369,.334,.593,.233][i],0,'XYZ');
      root.updateMatrixWorld(true);
      const point=root.userData.limbs.head.localToWorld(new THREE.Vector3(0,[.12,.078,.157,.312,.189,.342][i],id==='leviathan'?.933:.571));
      const s=size/[2.8,3.135,2.638,2.913,2.947,2.46][i];
      miniature(icon,true)(root,0,s,.5*size+s*point.y,.5*size-s*point.x);
      strip.save();strip.translate(size*(i%3),size*Math.floor(i/3));
      const bg=strip.createRadialGradient(147,146,34,128,114,192);
      bg.addColorStop(0,tones[i][0]);bg.addColorStop(.5,tones[i][1]);bg.addColorStop(1,'#140d21');
      strip.fillStyle=bg;strip.fillRect(0,0,size,size);
      strip.beginPath();strip.rect(0,0,size,size);strip.clip();
      strip.shadowColor='#070615';strip.shadowBlur=9;strip.shadowOffsetY=6;
      strip.filter='contrast(1.28) saturate(1.36)';
      strip.drawImage(icon,0,0);
      strip.restore();
    }
    return sheet.toDataURL('image/webp',.937).split(',')[1];
  },{data,tones});
  await page.screenshot({path:fileURLToPath(new URL('Castle-Strike-Legends.png',output))});
  if(process.argv.includes('--atlas'))await writeFile(art('war-legends.webp'),Buffer.from(atlas,'base64'));
}finally{await browser.close();}
