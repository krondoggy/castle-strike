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
  const d=createDuel({muster:{teamSize:3,leaders},wave:10});
  const starts=d.fighters.map(({x,z})=>[x,z]);
  const field=createDuelField(document.querySelector('main'));
  window.sample=t=>{
    while(d.tick<t)stepDuel(d);
    for(const action of ['q','w','e','r','dash','move'])field.draw(d,.1,{x:-17,z:10,action});
    const cx=innerWidth*.5,cy=innerHeight*(field.portrait?.471:.489);
    const right=field.project(cx+40,cy),up=field.project(cx,cy-40);
    const k=40/(field.portrait?right.z:right.x),depth=40/(field.portrait?up.x:-up.z);
    // A move target one metre inside the new rim must be visible and reachable.
    const px=cx+(field.portrait?10:-17)*k,py=cy+(field.portrait?17:10)*depth;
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
      const inside=probe(-16,-9),outside=probe(-18.65,-10);
      field.draw(d,0,{action:'e',x:-17,z:-10});
      clipped=probe(-16,-9)-inside>10&&Math.abs(outside-probe(-18.65,-10))<4;
    }
    return {
      fallback:document.querySelector('canvas').hidden,portrait:field.portrait,
      starts,origin:field.project(cx,cy),right,up,aim:field.project(px,py),
      cursor:cursor.some((n,i)=>i%4===2&&n>210),clipped,
      edge:field.project(innerWidth-1,innerHeight-1),opposite:field.project(1,1),
      layers:document.querySelectorAll('canvas').length,
    };
  };
  window.release=()=>field.dispose();
`,resolveDir:fileURLToPath(new URL('../skirmish/',import.meta.url))},bundle:true,write:false});
for(const fallback of [true,false]){
  const flags=fallback?['--disable-webgl']:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
  const browser=await chromium.launch({headless:true,args:['--mute-audio',...flags],
    ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
  try{
    const page=await browser.newPage({viewport:{width:1024,height:620},offline:true,reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<style>main{position:absolute;inset:0}</style><main></main>');
    await page.addScriptTag({content:src.outputFiles[0].text});
    const frame=t=>page.evaluate(t=>window.sample(t),t);
    const checkEdges=v=>{
      assert.deepEqual(v.edge,{x:v.portrait?-18:18,z:11});
      assert.deepEqual(v.opposite,{x:v.portrait?18:-18,z:-11});
      assert.ok(Math.abs(v.aim.x+17)<1e-6&&Math.abs(v.aim.z-10)<1e-6);
      assert.ok(v.cursor,'move reticle reaches the outer tiles');
    };
    const start=await frame(0),wide=await frame(31);
    assert.deepEqual(start.starts,[[-13,-6],[-13,0],[-13,6],[13,-6],[13,0],[13,6]]);
    assert.equal(wide.fallback,fallback);assert.equal(wide.layers,2);
    assert.ok(!wide.portrait&&wide.origin.x===0&&wide.origin.z===0);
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
    assert.ok(tall.portrait&&tall.origin.x===0&&tall.origin.z===0);
    assert.ok(tall.right.z>0&&tall.up.x>0);
    checkEdges(tall);
    await page.evaluate(()=>window.release());
    assert.equal(await page.locator('canvas').count(),0);
    assert.deepEqual(errors,[]);
    console.log((fallback?'Canvas':'WebGL')+' bridge countdown, targeting, combat, rotation and cleanup passed.');
  }finally{await browser.close();}
}
