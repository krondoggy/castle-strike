// Run the offline Frontier build through a real bridge engagement. Deliberately
// drive the battle at a fixed cadence, independent of the machine's GPU speed.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {mkdir} from 'node:fs/promises';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const url=new URL('../../../dist/'+(process.env.MOTION_BUILD||'Castle-Strike-Frontier.html'),import.meta.url).href;
const shots=!!process.env.CASTLE_SCREENSHOTS;
if(shots)await mkdir('test-results',{recursive:true});
for(const gpu of ['webgl','canvas']){
  const args=gpu==='canvas'?['--disable-webgl']:['--enable-webgl','--enable-gpu'];
  const browser=await chromium.launch({headless:true,args:[...args,'--mute-audio'],
    ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'})});
  try{
    const page=await browser.newPage({viewport:gpu==='webgl'?{width:1366,height:768}:{width:844,height:390},
      offline:true,reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      localStorage.setItem('frontier-menu-mode','ai');
      window.requestAnimationFrame=()=>0;
    });
    await page.goto(url);
    const fallback=await page.evaluate(async()=>{
      document.querySelector('#menu [data-faction=alliance]').click();
      document.querySelector('#menu [data-size="1"]').click();
      document.getElementById('new').click();
      document.querySelector('[data-plan=manual]').click();
      const closed=new Promise(resolve=>document.getElementById('briefing').addEventListener('close',resolve,{once:true}));
      document.getElementById('begin').click();
      await closed;
      document.getElementById('pregame-start').click();
      const {game:g,state:s,battlefield:b}=castleStrike;
      const l=s.muster.leaders[0];
      l.gold=s.gold=4000;l.lumber=2000;
      for(const [id,slot] of [['footman',48],['archer',45]]){
        const result=g.command({type:'recruit',id,slot});
        if(!result.ok)throw Error(result.message);
      }
      g.update(35.1);
      const army=s.units.filter(u=>u.team==='player');
      s.units=Array.from({length:24},(_,i)=>{
        const enemy=i>=12,side=enemy?1:-1,j=i%12,back=j>=6;
        const u=army.find(a=>a.unitId===(back?'archer':'footman'));
        return {...u,id:'u'+(5000+i),commander:enemy?3:0,team:enemy?'enemy':'player',
          x:side*(back?8:5),rankZ:(j%6-2.5)*2.25,z:(j%6-2.5)*2.25,
          heading:-side*Math.PI/2,action:'walk',targetId:null,attackPose:null,formed:true};
      });
      b.view(false,true,false,0);b.cameraTarget=null;b.center.x=b.center.z=0;b.width=24;b.resize();
      b.draw(s,0,[]);
      return !!b.fallback;
    });
    assert.equal(fallback,gpu==='canvas');
    const measurements=await page.evaluate(async scenes=>{
      const {state:s,game:g,battlefield:b}=castleStrike;
      const ms=[],contacts=new Set(),shots=new Set(),swings=new Set(),pauses=[];
      let old,steps=0,peak=0;
      const run=n=>{
        for(let i=0;i<n;i++){
          const start=performance.now();
          g.update(1/60);
          b.draw(s,1/60,g.drainAudioEvents());
          ms.push(performance.now()-start);
          const {units,effects}=b.renderedState;
          for(const e of effects){
            if(e.phase==='impact')contacts.add(e.id);
            if(e.phase==='release')shots.add(e.id);
          }
          for(const u of units){
            if(!Number.isFinite(u.heading+u.x+u.z+u.motion.travel))throw Error('Non-finite transform');
            if(u.motion.attack>=.42&&u.motion.attack<=.47)swings.add(u.id+'-'+u.attacks);
            if(u.hp>0&&u.action==='attack'&&u.motion.attack===Infinity)pauses.push(u.motion.ready||0);
          }
          const u=units.find(u=>u.id==='u5002');
          if(u&&old&&u.hp>0){
            if(Math.abs(u.x-old.x)>.001)steps++;
          }
          old=u;peak=Math.max(peak,units.length);
        }
      };
      window.stepClash=run;
      if(scenes)return;
      run(360);
      ms.splice(0,24);ms.sort((a,b)=>a-b);
      return {peak,steps,contacts:contacts.size,shots:shots.size,swings:swings.size,
        engaged:pauses.filter(v=>v>.5).length,total:pauses.length,
        median:ms[Math.floor(ms.length*.5)],p95:ms[Math.floor(ms.length*.95)]};
    },shots);
    if(shots){
      for(const [n,label] of [[55,'advance'],[44,'engage'],[44,'clash'],[67,'volley']]){
        await page.evaluate(n=>stepClash(n),n);
        await page.screenshot({path:'test-results/'+(process.env.MOTION_LABEL||'motion')+'-'+gpu+'-'+label+'.png'});
      }
    }else{
      console.log(gpu,measurements);
      assert.ok(measurements.steps>36&&measurements.shots>10&&measurements.contacts>12&&measurements.swings>12);
      assert.ok(measurements.engaged>measurements.total*.75,'Keep weapons ready between strikes');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
