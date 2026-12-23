import {pathToFileURL,fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const src=await build({stdin:{contents:`
  import {createDuel,stepDuel} from './duel-combat.js';
  import {createDuelField} from './duel-field.js';
  const leaders=['aurelia','drogan','iselle','vargul','orrin','faelan'].map((heroChoice,i)=>({
    heroChoice,faction:['alliance','horde','oath','undead','storm','grove'][i],heroMarches:i%3,
  }));
  const d=createDuel({muster:{teamSize:3,leaders,evolution:true,laneTraining:true},wave:20});
  const starts=d.fighters.map(({x,z})=>[x,z]);
  const field=createDuelField(document.querySelector('main'),d,{follow:false});
  window.sample=t=>{
    while(d.tick<t)stepDuel(d);
    for(const action of ['q','w','e','r','dash','move'])field.draw(d,.1,{x:-25,z:14,action});
    const cx=innerWidth*.5,mid=innerHeight*.5;
    const middle=field.project(cx,mid),above=field.project(cx,mid-40);
    const depth=40/(field.portrait?above.x-middle.x:middle.z-above.z);
    const cy=mid+depth*(field.portrait?middle.x:-middle.z);
    const right=field.project(cx+40,cy),up=field.project(cx,cy-40);
    const k=40/(field.portrait?right.z:right.x);
    // A move target one metre inside the new rim must be visible and reachable.
    const px=cx+(field.portrait?14:-25)*k,py=cy+(field.portrait?25:14)*depth;
    const overlay=document.querySelector('canvas:last-child').getContext('2d');
    const cursor=overlay.getImageData(Math.round(px)-2,Math.round(py)-2,5,5).data;
    // Sample either side of the inlaid boundary while an area spell is aimed
    // into a corner. The guide must reach the added tiles but stop at the rim.
    const probe=(x,z)=>{
      const rgba=overlay.getImageData(
        Math.round(cx+(field.portrait?z:x)*k),Math.round(cy+(field.portrait?-x:z)*depth),1,1).data;
      // The overlay is translucent in WebGL and opaque with fallback drawing.
      return rgba[0]*rgba[3]/255;
    };
    let clipped;
    if(t===31){
      const inside=probe(-24,-13),outside=probe(-26.65,-14);
      field.draw(d,0,{action:'e',x:-25,z:-14});
      clipped=probe(-24,-13)-inside>10&&Math.abs(outside-probe(-26.65,-14))<4;
    }
    return {
      fallback:document.querySelector('canvas').hidden,portrait:field.portrait,
      starts,origin:field.project(cx,cy),right,up,aim:field.project(px,py),
      cursor:cursor.some((n,i)=>i%4===2&&n>210),clipped,
      framed:cy-(field.portrait?26:15)*depth>document.querySelector('#duel-header').offsetHeight
        &&cy+(field.portrait?26:15)*depth<innerHeight-document.querySelector('#duel-bar').offsetHeight,
      edge:field.project(innerWidth-1,innerHeight-1),opposite:field.project(1,1),
      layers:document.querySelectorAll('canvas').length,
    };
  };
  window.release=()=>field.dispose();
  window.replay=()=>{
    const old=createDuel({muster:{teamSize:1,leaders,evolution:true},wave:20});
    const deck=createDuelField(document.querySelector('main'),old,{follow:false});
    deck.draw(old,0);
    const corner=deck.project(innerWidth,innerHeight);
    deck.dispose();
    return corner;
  };
`,resolveDir:fileURLToPath(new URL('../skirmish/',import.meta.url))},bundle:true,write:false});
for(const fallback of [true,false]){
  const flags=fallback?['--disable-webgl']:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  const browser=await chromium.launch({headless:true,args:['--mute-audio',...flags],
    ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
  try{
    const page=await browser.newPage({viewport:{width:1024,height:620},offline:true,reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent(`<style>
      main{position:absolute;inset:0}
      #duel-header{height:clamp(42px,10vh,64px)}
      #duel-bar{height:clamp(80px,18vh,120px)}
    </style><main></main><header id="duel-header"></header><footer id="duel-bar"></footer>`);
    await page.addScriptTag({content:src.outputFiles[0].text});
    const frame=t=>page.evaluate(t=>window.sample(t),t);
    const checkEdges=v=>{
      assert.deepEqual(v.edge,{x:v.portrait?-26:26,z:15});
      assert.deepEqual(v.opposite,{x:v.portrait?26:-26,z:-15});
      assert.ok(Math.abs(v.aim.x+25)<1e-6&&Math.abs(v.aim.z-14)<1e-6);
      assert.ok(v.cursor,'move reticle reaches the outer tiles');
      assert.ok(v.framed,'all playable tiles are clear of the HUD');
      assert.ok(Math.hypot(v.origin.x,v.origin.z)<1e-6);
    };
    const start=await frame(0),wide=await frame(31);
    assert.deepEqual(start.starts,[[-16,-7],[-16,0],[-16,7],[16,-7],[16,0],[16,7]]);
    assert.equal(wide.fallback,fallback);assert.equal(wide.layers,2);
    assert.ok(!wide.portrait);
    assert.ok(wide.right.x>0&&wide.right.x<start.right.x&&wide.up.z<0);
    checkEdges(wide);
    assert.ok(wide.clipped,'AoE guide stops at the arena rim');
    await page.setViewportSize({width:375,height:667});
    assert.ok((await frame(31)).clipped,'rotated AoE guide stops at the arena rim');
    await page.setViewportSize({width:667,height:375});
    const short=await frame(76);
    assert.equal(short.portrait,false);checkEdges(short);
    await page.setViewportSize({width:375,height:667});
    const tall=await frame(79);
    assert.ok(tall.portrait);
    assert.ok(tall.right.z>0&&tall.up.x>0);
    checkEdges(tall);
    await page.evaluate(()=>window.release());
    assert.deepEqual(await page.evaluate(()=>window.replay()),{x:-18,z:11},'archived replay uses original rim');
    assert.equal(await page.locator('canvas').count(),0);
    assert.deepEqual(errors,[]);
    console.log((fallback?'Canvas':'WebGL')+' bridge countdown, targeting, combat, rotation and cleanup passed.');
  }finally{await browser.close();}
}
