// Run against the offline build. Only the camera, clock, troop positions
// and castle damage are staged. The live renderer paints every frame.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=process.env.CASTLE_FILE?pathToFileURL(process.env.CASTLE_FILE).href:new URL('../../../dist/Castle-Strike-Frontier.html',import.meta.url).href;
for(const fallback of [false,true]){
  const browser=await chromium.launch({headless:true,
    ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
    args:fallback?['--disable-webgl']:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const errors=[];
    const page=await browser.newPage({viewport:fallback?{width:390,height:844}:{width:1600,height:980},
      isMobile:fallback,hasTouch:fallback,offline:true,reducedMotion:fallback?'reduce':'no-preference'});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.addInitScript(()=>{
      localStorage.setItem('frontier-menu-mode','ai');
      window.requestAnimationFrame=()=>0;
    });
    await page.goto(url);
    await page.evaluate(async()=>{
      document.getElementById('new').click();
      const opened=new Promise(ok=>document.getElementById('briefing').addEventListener('close',ok,{once:true}));
      document.getElementById('begin').click();
      await opened;
      document.getElementById('pregame-start').click();
      const {game,battlefield:f,state:s}=castleStrike;
      if(!game.command({type:'recruit',id:'footman',slot:0}).ok)throw Error('Recruit');
      game.update(35.2);
      const first=s.units.find(u=>u.team==='player');
      if(!first)throw Error('Deployment');
      s.muster.leaders[0].keep=3;
      s.muster.leaders[0].houses=4;
      const west=['footman','knight','paladin','spearman','knight','archer','priest','mage','archer','colossus','gryphon','footman'];
      const east=['grunt','raider','blademaster','ironmaw','grunt','shaman','headhunter','tauren','headhunter','mammoth','wyvern','raider'];
      s.units=west.concat(east).map((unitId,i)=>{
        const enemy=i>=west.length,j=i%west.length,side=enemy?1:-1;
        return {...first,id:'u'+(7000+i),unitId,commander:enemy?3:0,team:enemy?'enemy':'player',
          x:side*(2.2+Math.floor(j/4)*4.65+Math.sin(j*8)),z:(j%4-1.5)*5.85+(j===10?4:0),heroStage:j===2?3:undefined,
          heading:-side*Math.PI/2,action:'walk',attackPose:null,targetId:null};
      });
      s.paused=true;
      f.editing=false;
      window.march=s.units.map(u=>u.x);
    });
    assert.equal(await page.evaluate(()=>!!castleStrike.battlefield.fallback),fallback);
    if(process.env.CASTLE_SCREENSHOTS){
      await page.addStyleTag({content:'#field>:not(canvas),#arena>:not(#field){display:none!important}#field{position:fixed!important;inset:0!important;height:100vh!important;width:100vw!important}'});
      await page.evaluate(()=>castleStrike.battlefield.resize());
    }
    let previous;
    for(const [name,time] of [['day',41],['dusk',105],['night',523],['storm',562],['siege',578],['town',608],['mist',628],['dawn',660],['newday',737]]){
      const metrics=await page.evaluate(({name,time})=>{
        const {battlefield:f,state:s}=castleStrike;
        s.time=time;
        const siege=name==='siege',town=name==='town';
        for(const b of s.structures)b.hp=(!siege||b.team==='player')?b.maxHp:b.kind==='tower'?0:b.maxHp*.19;
        for(let j=0;j<s.units.length;j++)s.units[j].x=window.march[j]+(siege?71.6:0);
        for(const row of s.muster.ledger.rows)row.losses=name==='newday'?0:Math.floor(time%360/11);
        f.view(town,true,false,siege?78:0,town);
        if(!town&&!f.fallback){f.width=siege?48:45;f.resize();}
        f.container.classList.toggle('town-view',town);
        f.container.style.setProperty('--metre',f.viewWidth/f.width+'px');
        const frame=name==='siege'||name==='town'?{...s}:s;
        f.draw(frame,0,[]);
        const before=JSON.stringify(f.weather);
        f.draw(frame,.3,[]);
        if(before!==JSON.stringify(f.weather))throw Error('Clock advanced on pause');
        if(f.renderer&&f.renderer.getContext().getError())throw Error('WebGL error');
        return {rain:f.weather.rain,night:f.weather.night,dawn:f.weather.dawn,dusk:f.weather.dusk,gust:f.weather.gust,lightning:f.weather.lightning,
          wear:f.roadWear.length,siege:f.siege,geometry:f.renderer?.info.memory.geometries,textures:f.renderer?.info.memory.textures,
          calls:f.renderer?.info.render.calls};
      },{name,time});
      console.log(fallback?'Canvas':'WebGL',name,JSON.stringify(metrics));
      if(fallback)assert.equal(metrics.gust+metrics.lightning,0);
      if(['night','dawn','dusk'].includes(name))assert.ok(metrics[name]>.99);
      if(name==='storm')assert.ok(metrics.rain>.99);
      if(name==='siege')assert.equal(metrics.siege,2);
      else assert.equal(metrics.siege,0);
      if(name==='newday')assert.equal(metrics.wear,0);
      if(name==='night')previous=metrics;
      if(name==='storm'){
        assert.equal(metrics.calls,previous.calls);
        assert.equal(metrics.geometry,previous.geometry);
        assert.equal(metrics.textures,previous.textures);
      }
      if(process.env.CASTLE_SCREENSHOTS){
        const clip=await page.locator('#field').boundingBox();
        await page.screenshot({path:'test-results/sky-'+name+'-'+(fallback?'mobile':'gl')+'.png',clip});
      }
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
