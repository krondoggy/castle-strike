// Run after build:castle. Use a fresh browser context for each viewport.
// Timing includes a GPU readback for comparison on the same machine only.
// Set PERF_GPU=native to measure the host driver instead of SwiftShader.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const browser=await chromium.launch({
  headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:process.env.PERF_GPU==='native'?['--enable-webgl','--enable-gpu']:
    ['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const url=new URL('../../../dist/Castle-Strike.html',import.meta.url).href;
const profiles={phone:[390,844,3],laptop:[1440,900,2],desktop:[1920,1080,1]};
const samples=Number(process.env.PERF_FRAMES||9);
const errors=[];
try{
  for(const device of (process.env.PERF_DEVICES||'phone,laptop,desktop').split(',')){
    const [width,height,deviceScaleFactor]=profiles[device];
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,hasTouch:device==='phone',isMobile:device==='phone',offline:true});
    page.on('pageerror',e=>errors.push(e.message));
    // Advance the actual renderer manually for repeatable camera positions and unit counts.
    await page.addInitScript(()=>{
      const callbacks=[];
      window.requestAnimationFrame=fn=>callbacks.push(fn);
      window.advanceFrame=now=>callbacks.splice(0).forEach(fn=>fn(now));
    });
    await page.goto(url);
    const result=await page.evaluate(async n=>{
      const start=performance.now();
      document.getElementById('new').click();
      const closed=new Promise(resolve=>document.getElementById('briefing').addEventListener('close',resolve,{once:true}));
      document.getElementById('begin').click();
      await closed;
      document.getElementById('pregame-start').click();
      const {game,battlefield:f,state:s}=castleStrike;
      if(!f.renderer)throw Error('Benchmark requires WebGL');
      const gl=f.renderer.getContext(),pixel=new Uint8Array(4);
      const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      sync();
      const metrics={openMs:Math.round(performance.now()-start),buffer:[f.canvas.width,f.canvas.height]};
      const cost=name=>{
        const times=[];
        for(let i=0;i<n+3;i++){
          const t=performance.now();
          f.draw(s,1/60,[]);
          sync();
          if(i>=3)times.push(performance.now()-t);
        }
        times.sort((a,b)=>a-b);
        const {calls,triangles}=f.renderer.info.render;
        metrics[name]={calls,triangles,units:f.units.size,
          medianMs:+times[Math.floor(n/2)].toFixed(1),p95Ms:+times[Math.floor(n*.95)].toFixed(1)};
      };
      cost('base');
      if(!game.command({type:'recruit',id:'footman',slot:0}).ok)throw Error('Recruit failed');
      game.update(35.1);
      const first=s.units.find(u=>u.team==='player');
      if(!first)throw Error('First wave missing');
      s.units=Array.from({length:96},(_,i)=>{
        const enemy=i>=48,side=enemy?1:-1,j=i%48;
        return {...first,id:'u'+(5000+i),unitId:enemy?(j%2?'headhunter':'grunt'):(j%2?'archer':'footman'),
          commander:enemy?3:0,team:enemy?'enemy':'player',x:side*(1.3+Math.floor(j/8)*1.9),z:(j%8-3.5)*2.6,
          heading:-side*Math.PI/2,action:'walk',targetId:null,attackPose:null};
      });
      f.view(false,true,false,0);
      cost('bridge');
      const rig=f.units.get('u5000');
      // A melee clash exercises transparency passes that a marching army misses.
      s.effects=s.units.map((u,i)=>({id:'sweep'+i,phase:'impact',semanticKind:'melee',
        team:u.team,x:u.x,z:u.z,tx:u.x,tz:u.z,unitId:u.unitId,sourceId:u.id,
        startedAt:f.time-.1,life:.2,maxLife:.3}));
      cost('clash');
      s.effects=[];
      f.motion.effects.clear();
      f.view(false,true,true);
      cost('map');
      f.view(false,true,false,0);
      const width=f.width;
      f.width=24;f.resize();
      f.draw(s,1/60,[]);
      if(!rig||f.units.get('u5000')!==rig)throw Error('Zoom replaced the selected rig');
      f.width=width;f.resize();
      // Same packed lane. Swap one soldier per commander for the largest
      // animated rigs, first at the bridge and then at a breached keep.
      ['colossus','mammoth','titan','worldtree','leviathan','archon'].forEach((unitId,i)=>{
        Object.assign(s.units[[2,4,6,50,52,54][i]],{unitId,commander:i,id:'u'+(8000+i)});
      });
      // Advance the simulation timestamp so the renderer picks up the
      // changed roster instead of reusing the previous frame's models.
      s.time=41;
      f.view(false,true,false,0);
      cost('daySiege');
      if(!f.units.has('u8000')||!f.units.has('u8005'))throw Error('Siege rigs missing in daylight');
      s.time=202;
      cost('stormSiege');
      s.time=218;
      for(const t of s.structures)if(t.team==='enemy')t.hp=t.kind==='tower'?0:t.maxHp*.19;
      for(const u of s.units)u.x+=71.6;
      f.view(false,true,false,78);
      cost('breach');
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error');
      // Drive the real foreground loop without timing the software GPU.
      // A frame limiter would drop callbacks even on a capable display.
      let frames=0;
      game.update=()=>{};
      f.draw=()=>{frames++;return [];};
      f.budget.select('performance');
      const now=performance.now();
      for(let i=0;i<24;i++)advanceFrame(now+i*1000/120);
      metrics.framesAt120Hz=frames;
      return metrics;
    },samples);
    console.log(device,JSON.stringify(result));
    assert.ok(result.bridge.units>=96&&result.map.units>=96);
    assert.ok(result.bridge.calls<250,'joint batches should stay active');
    assert.equal(result.clash.calls-result.bridge.calls,2,'one draw each for 96 arcs and their sparks');
    assert.ok(result.clash.triangles>result.bridge.triangles,'the clash still draws visible effects');
    assert.equal(result.framesAt120Hz,24,'Performance follows the display during play');
    assert.ok(result.map.triangles<700000,'full map should use distant models');
    assert.ok(result.stormSiege.calls<=result.daySiege.calls+2,'weather should not draw individual raindrops');
    for(const frame of [result.daySiege,result.stormSiege,result.breach]){
      assert.ok(frame.units>=96&&frame.calls<350,'siege formations should stay batched');
      assert.ok(frame.triangles<700000,'siege geometry exceeded budget');
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
