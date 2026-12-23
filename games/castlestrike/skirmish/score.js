import { signatureBuffer, signatureSteps } from './signatures.js';
import { BattleAudio, RECORDINGS } from '../src/audio.js';
import { CARDS } from './armies.js';
import { LESSONS } from './specials.js';
import { locate } from './contacts.js';
import { foleyLayers } from './foley.js';
import { inSlices, yieldToBrowser } from './loading.js';
import { BattleScore } from './battle-score.js';
import { DuelScore, duelPhase } from './duel-score.js';
import { Ambience, ambienceLayers } from './ambience.js';

const signatureKey=(id,style,level)=>style?'lesson-'+id+'-'+level:'special-'+id;

// Sounds that answer the player's own hand. They have their own bus and voices.
const INTERFACE=new Set(['standard','place','swap','mine','pay','select','deny','recruit','upgrade',
  'tap','confirm','tab','open','close','on','off']);

// Layer short original cues over the battle recordings. Use the same mixer,
// mute, voice limits and cleanup so a long skirmish cannot accumulate loops.
export class SkirmishAudio extends BattleAudio {
  // Frontier has a live score. Never load the legacy media playlist.
  _ensureMusic(){}
  _musicLevel(){
    // The lane is paused while the duel is live.
    return this.duelPhase?this.settings.musicVolume:super._musicLevel();
  }
  silenceScore(){
    this.score?.stop();
    this.duelScore=null;
  }
  configure(settings){
    const result=super.configure(settings);
    if(!result.sound||!result.masterVolume||!result.ambienceVolume)this.ambience?.stop();
    if(!result.sound||!result.music||!result.masterVolume||!result.musicVolume)this.silenceScore();
    return result;
  }
  setActivity(changes){
    const wasPaused=this.activity.paused;
    super.setActivity(changes);
    if((this.activity.paused&&!wasPaused)||this.activity.ended||this.activity.hidden)this.silenceScore();
  }
  async previewBattle(){
    const playback=super.previewBattle(),generation=this.previewGeneration;
    await playback;
    if(generation!==this.previewGeneration||!this.enabled||!this.settings.music||!this.settings.musicVolume||
      !this.activity.paused||this.activity.hidden||this.context?.state!=='running')return;
    this.score??=new BattleScore(this.context,this.musicGain);
    this.score.preview();
  }
  conduct(cues){
    if(this.duelPhase||!this.enabled||!this.settings.music||!this.settings.musicVolume||!this.settings.masterVolume||
      this.context?.state!=='running'||this.activity.paused||this.activity.hidden||this.activity.ended)return;
    this.score??=new BattleScore(this.context,this.musicGain);
    this.score.update(cues);
  }
  duel(d){
    if(!d&&!this.duelPhase)return;
    const previous=this.duelPhase,phase=d?duelPhase(d):null;
    if(previous!==phase){
      this.duelPhase=phase;
      if(!previous||!phase||d.winner){
        this.silenceScore();
        this._stopVoices(true);
        this._updateGains();
      }
    }
    if(!d||!this.enabled||this.activity.hidden||!this.settings.masterVolume||this.context?.state!=='running')return;
    // Count off in effects even when the music slider is at zero. Online
    // snapshots can replace the state object every frame, so compare phases.
    if(previous!==phase&&this.settings.effectsVolume){
      if(phase==='fight'&&d.tick-d.start<6){
        this._sample(RECORDINGS.clash,.22,{rate:.94});
        this.layer('thud',.23,.72);
        this.tone(145,.64,'sine',.2,0,44,true);
      }else if(d.winner){
        this.layer('thud',.19,.7);
        this.layer(d.winner==='player'?'frost':'rubble',.15,.93,.06);
      }else if(typeof phase==='number'&&phase<=3){
        this.layer('thud',.2,1.1-.08*phase);
        this.tone(172,.4,'sine',.14,0,52,true);
        this.tone([0,440,349.23,293.66][phase],.48,'triangle',.065,.025,undefined,true);
      }
    }
    if(!this.settings.music||!this.settings.musicVolume)return;
    this.score??=new BattleScore(this.context,this.musicGain);
    this.duelScore??=new DuelScore(this.score,this.effectBuffers);
    this.duelScore.update(d,phase,phase!==previous);
  }
  // Sounds for the blows in a duel. The lane is paused, so these skip its
  // crowd limits. The local hero's exchanges are the loudest.
  duelCues(list,d){
    if(!list.length||!this.enabled||this.activity.hidden||this.context?.state!=='running'||
      !this.settings.effectsVolume||!this.settings.masterVolume)return;
    const faction=seat=>CARDS[d.fighters.find(f=>f.seat===seat)?.unitId]?.faction;
    const magic={alliance:'frost',horde:'cinders',undead:'haunt',grove:'cinders',storm:'crack',oath:'frost'};
    let blows=0;
    for(const e of list){
      const ranged=Math.hypot(e.tx-e.x,e.tz-e.z)>3.8,near=e.seat===0||d.fighters.some(f=>f.seat===0&&Math.hypot(f.x-(e.tx??e.x),f.z-(e.tz??e.z))<1.3);
      const v=near?1:.5,pitch=.94+Math.random()*.12;
      if(e.kind==='swing'){
        this._sample(RECORDINGS.swing,.075*v,{rate:.8*pitch,maxDuration:.3});
      }else if(e.kind==='strike'){
        if(ranged)this._sample(RECORDINGS.bow,.19*v,{rate:pitch,maxDuration:.4});
        else this._metal(.17*v,0,false);
      }else if(e.kind==='hit'){
        // A spell can strike several heroes on one step. Two sounds are enough.
        if(blows++>1)continue;
        const heavy=Math.min(1,(e.value||0)/190);
        if(e.blocked)this._metal(.26*v,0,true);
        else{
          this._sample(RECORDINGS.flesh,(.15+.12*heavy)*v,{rate:pitch*(1-.15*heavy),maxDuration:.35});
          this.layer('thud',(.17+.24*heavy)*v,pitch*(1-.22*heavy));
        }
        if(heavy>.6||e.riposte||e.combo){
          this.tone(96,.32,'sine',.2*v,0,34,true);
          this.layer('cut',.2*v,.9);
        }
      }else if(e.kind==='parry'){
        this._metal(.42*v,0,true);
        this.tone(1568,.5,'sine',.075*v,.005,1560,true);
        this.tone(2349,.34,'sine',.045*v,.02,2340,true);
        this.tone(118,.24,'triangle',.2*v,0,48,true);
      }else if(e.kind==='guard'){
        this._noise(.07,.07*v,2600,0,true,900);
        this._metal(.055*v,.02,false);
      }else if(e.kind==='miss'){
        this._sample(RECORDINGS.swing,.15*v,{rate:1.22*pitch,maxDuration:.25});
      }else if(e.kind==='dash'){
        this._noise(.2,.12*v,700,0,true,3400);
      }else if(e.kind==='cast'){
        this.layer(magic[faction(e.seat)]||'frost',.17*v,e.ground?.86:1.12);
        this._noise(.16,.07*v,e.ground?900:2400,0,true,e.ground?260:700);
      }else if(e.kind==='ring'){
        this.layer('thud',.3*v,.72);
        this.layer(magic[faction(e.seat)]||'frost',.2*v,.78);
        this.tone(82,.42,'sine',.2*v,0,28,true);
      }else if(e.kind==='ward'||e.kind==='heal'){
        this.tone(e.kind==='ward'?523:659,.3,'sine',.05*v,0,e.kind==='ward'?784:880,true);
      }else if(e.kind==='chip'||e.kind==='shatter'){
        this.layer(e.kind==='chip'?'crack':'rubble',.22*v,.9);
      }else if(e.kind==='death'){
        this._sample(RECORDINGS.fall,.26,{delay:.3,maxDuration:.6});
        this.layer('thud',.4,.6);
        this.tone(70,.8,'sine',.28,0,24,true);
      }
    }
  }
  // Follow the sky on screen. Pass null when leaving the battlefield.
  weather(time,paused=false){
    if(time===null){this.ambience?.stop();return;}
    if(!this.enabled||this.context?.state!=='running'||this.activity.hidden||
      !this.settings.ambienceVolume||!this.settings.masterVolume)return;
    this.ambience??=new Ambience(this.context,this.ambienceGain,this.effectBuffers);
    this.ambience.update(time,{paused,crowd:this.combatEvents.size});
  }
  preloadEffects(){
    const loading=super.preloadEffects();
    if(!this.context||!this.unlocked)return loading;
    // Keep context activation in the gesture, but release the click before
    // doing CPU work. Repeated unlocks share the same in-flight bank.
    this.foleyReady??=yieldToBrowser().then(()=>inSlices(this.loadLayers()));
    return Promise.all([loading,this.foleyReady]);
  }
  *loadLayers(){
    for(const [key,buf] of foleyLayers(this.context)){
      this.effectBuffers.set(key,buf);
      yield;
    }
    for(const [key,buf] of ambienceLayers(this.context)){
      this.effectBuffers.set(key,buf);
      yield;
    }
  }
  // Use the march to bake one phrase at a time. Playback still fills any
  // misses if the device has no idle time before the armies meet.
  warmSignatures(units){
    const audible=()=>this.enabled&&this.context?.state==='running'&&this.settings.masterVolume>0&&
      this.settings.effectsVolume>0&&!this.activity.paused&&!this.activity.hidden&&!this.activity.ended;
    if(!globalThis.requestIdleCallback||!audible())return;
    const queue=this.warmQueue??=new Map(),scheduled=queue.size>0;
    const add=(id,style,level)=>{
      const key=signatureKey(id,style,level);
      if(!this.effectBuffers.has(key)&&!queue.has(key))queue.set(key,[id,style,level]);
    };
    for(const {unitId:id,specialLevel} of units){
      if(!CARDS[id])continue;
      add(id);
      for(let level=1;level<=specialLevel;level++)add(id,LESSONS[id][level-1].style,level);
    }
    if(scheduled||!queue.size)return;
    // A 240 Hz display leaves only a millisecond or two of each frame idle.
    // Bake in small steps, and give up only when there is no idle time at all.
    let misses=0,baking=null;
    const next=deadline=>{
      if(!audible()||misses>=24){queue.clear();return;}
      if(deadline.timeRemaining()<=1)misses++;
      else misses=0;
      while(queue.size&&deadline.timeRemaining()>1){
        if(!baking){
          const [key,args]=queue.entries().next().value;
          if(this.effectBuffers.has(key)){queue.delete(key);continue;}
          baking={key,steps:signatureSteps(this.context,...args)};
        }
        const {key,steps}=baking,{done,value}=steps.next();
        if(!done&&!this.effectBuffers.has(key))continue;
        // A cast that could not wait has already made its own copy.
        if(done&&!this.effectBuffers.has(key))this.effectBuffers.set(key,value);
        queue.delete(key);baking=null;
        if(done)break;
      }
      if(queue.size)requestIdleCallback(next);
    };
    requestIdleCallback(next);
  }
  stopPreview(){
    this._stopVoices(true);
    if(this.activity.paused)this.score?.stop();
  }
  layer(name,volume,rate=1,delay=0){
    return this._sample([name+'0',name+'1',name+'2'],volume,{rate,delay,maxDuration:2});
  }
  signature(id,details={},preview=false){
    if(!this.enabled||!this.unlocked||this.context?.state!=='running'||this.activity.hidden)return;
    if(preview)this.stopPreview();
    // Use the priority and per-effect throttling of large impacts.
    this._playCombat('impact',{...details,unitId:id,signature:true,effectType:'special-'+id,pan:details.pan??0},preview);
  }
  play(kind,details={}){
    // Wages arrive by themselves, so they never count as an answer.
    if(INTERFACE.has(kind)&&kind!=='pay')this.presses=(this.presses||0)+1;
    if(!this.enabled||this.activity.hidden||this.context?.state!=='running')return;
    if(INTERFACE.has(kind)&&!this.currentEvent&&this.interfaceGain){
      // A press that also changes the view asks for the same cue twice.
      const now=this.context.currentTime;
      if(this.pressed===kind&&now-this.pressedAt<.05)return;
      this.pressed=kind;this.pressedAt=now;
      this._interface(()=>this.cue(kind,details));
      return;
    }
    this.cue(kind,details);
  }
  // Browsers only start audio on the first press. Hold that press until the
  // device is awake, and drop it if waking takes long enough to feel late.
  press(kind){
    if(this.context?.state==='running'||!this.settings.sound||!this.unlocked||!this.context){this.play(kind);return;}
    this.presses=(this.presses||0)+1;
    const at=performance.now(),context=this.context;
    const wake=()=>{
      if(context.state!=='running')return;
      context.removeEventListener('statechange',wake);
      if(performance.now()-at<700)this.play(kind);
    };
    context.addEventListener('statechange',wake);
  }
  cue(kind,details){
    if(kind==='signature')return this.signature(details.unitId,details);
    const bell=(f,t,g,d=0)=>{this.tone(f,t,'sine',g,d,f*.996);this.tone(f*2.014,t*.46,'sine',g*.29,d);};
    if(kind==='standard'){
      const [sample,pitch]={
        alliance:['thud',392],horde:['crack',196],undead:['haunt',246.94],
        grove:['cinders',523.25],storm:['frost',293.66],oath:['thud',440],
      }[details.faction];
      this.layer(sample,.085,.88);
      bell(pitch,.39,.041);
      bell(pitch*1.5,.42,.035,.105);
    }else if(kind==='place'||kind==='swap'){
      this._noise(.13,.08,1350,0,false,210);
      this.tone(134,.21,'triangle',.105,.01,52);
      bell(kind==='swap'?493.88:659.25,.22,.033,.065);
    }else if(kind==='mine'||kind==='pay'){
      const level=kind==='mine'?1:.36;
      for(let i=0;i<(kind==='mine'?3:2);i++){
        this._noise(.06,.04*level,5120,i*.072,false,2000);
        bell([1318,1760,1975][i],.32,.092*level,i*.072);
      }
      if(kind==='mine')this.tone(154,.37,'triangle',.14,0,72);
    }else if(kind==='duel-warning'){
      if(!this.settings.effectsVolume||!this.settings.masterVolume)return;
      this.layer('horn',.19,1.5);
      this.layer('thud',.2,.85);
      this._sample(RECORDINGS.clash,.12,{delay:.34,rate:.85,maxDuration:.72});
      bell(293.66,.62,.064);
      bell(440,.85,.07,.32);
    }else if(kind==='decree'){
      this.layer('fanfare',.15);
      for(const d of [0,.4,1.02]){
        this.layer('tabor',.13,.9,d);
        this.tone(110,.4,'sine',.1,d,52,true);
      }
    }else if(kind==='tap'){
      this._noise(.03,.05,2600,0,false,700);
      this.tone(320,.06,'triangle',.062,0,205);
    }else if(kind==='confirm'){
      this._noise(.045,.06,2200,0,false,480);
      this.tone(196,.15,'triangle',.115,0,120);
      bell(587.33,.24,.034,.022);bell(880,.3,.028,.075);
    }else if(kind==='tab'){
      this._noise(.055,.045,1500,0,false,3300);
      bell(740,.09,.022,.012);
    }else if(kind==='open'||kind==='close'){
      // A turning page, up on the way in and down on the way out.
      const up=kind==='open';
      this._noise(.15,.06,up?900:2900,0,false,up?3100:800);
      this.tone(up?262:330,.13,'triangle',.05,.02,up?349:233);
    }else if(kind==='on'||kind==='off'){
      this._noise(.022,.05,3000,0,false,900);
      this.tone(kind==='on'?392:330,.055,'triangle',.06);
      this.tone(kind==='on'?523:247,.09,'triangle',.055,.05);
    }else if(kind==='wave'){
      this.layer('horn',.138);
      for(const d of [0,.16,.43]){
        this.layer('thud',.21,.82,d);
        this.tone(116,.42,'sine',.14,d,48,true);
      }
    }else if(kind==='select'){
      this._noise(.052,.032,3600,0,false,520);bell(880,.103,.029);
    }else if(kind==='deny'){
      this.tone(156,.16,'triangle',.09,0,103);
    }else super.play(kind,details);
  }
  // Listen for one nearby column at a time. No loops, and no footfalls in
  // camp, from flying troops, or on top of an already crowded mix.
  march(field){
    if(!this.enabled||this.context?.state!=='running'||this.activity.paused||this.activity.hidden||field.editing||
       this.context.currentTime<(this.nextSteps||0)||this.combatEvents.size>=4)return;
    this.nextSteps=this.context.currentTime+.24;
    let nearest;
    for(const u of field.renderedState.units){
      if(u.action!=='walk'||CARDS[u.unitId]?.role==='flying')continue;
      const at=locate({x:u.x,z:u.z,unitId:u.unitId},field);
      if(at.level>.55&&(!nearest||at.level>nearest.level))nearest=at;
    }
    if(!nearest)return;
    this.nextSteps=this.context.currentTime+1.18+Math.random()*.29;
    this._playCombat('steps',nearest);
  }
  _battleSound(kind,d){
    const pitch=.91+Math.random()*.17;
    const rate=pitch*(d.heavy?.84:1);
    const {surface,unitId:id,effectType:fx}=d;
    const flesh=surface==='blood'||surface==='ichor';
    const lesson=d.signature&&d.lesson&&LESSONS[id]?.[d.lesson-1];
    if(lesson){
      const key=signatureKey(id,lesson.style,d.lesson);
      if(!this.effectBuffers.has(key))this.effectBuffers.set(key,signatureBuffer(this.context,id,lesson.style,d.lesson));
      this._sample([key],.32);
      return;
    }
    // Use the opening transient as a quieter accent on ordinary hits.
    if(CARDS[id]&&(d.signature||!CARDS[id].legendary&&(kind==='hit'||d.phase==='release'))){
      const key=signatureKey(id);
      if(!this.effectBuffers.has(key))this.effectBuffers.set(key,signatureBuffer(this.context,id));
      if(d.signature){
        this._sample([key],.41,{rate:1+(d.tier||0)*.025});
        return;
      }
      this._sample([key],.087,{rate:pitch*1.09,maxDuration:.145});
    }
    if(kind==='steps'){
      this.layer('steps',d.role==='cavalry'?.14:.081,pitch);
      if(d.role==='cavalry')this.layer('crack',.052,.63,.19);
      return;
    }
    if(kind==='hit'||kind==='arrowHit'){
      const ranged=kind==='arrowHit';
      if(ranged)this._sample(RECORDINGS.arrowHit,.16,{rate:pitch,maxDuration:.37});
      else this._sample(RECORDINGS.swing,.086,{rate:rate*1.12,maxDuration:.21});
      this.layer('thud',d.heavy?.32:.2,rate);
      if(surface==='shield'){
        this._metal(.19,.005,true);
        this.layer('frost',.096,1.25,.02);
      }else if(surface==='stone'||surface==='timber'||surface==='bone'){
        this.layer('crack',.28,rate*(surface==='bone'?1.24:.75));
        if(surface==='stone')this.layer('rubble',.11,1.36,.04);
      }else if(surface==='spirit'){
        this.layer('haunt',.165,pitch*1.26);
      }else{
        const claw=['ghoul','abomination','cryptfiend'].includes(id);
        if(d.armored||!ranged&&!claw)this._metal(d.armored?.23:.12,.004,d.heavy||d.armored);
        this._sample(RECORDINGS.flesh,claw?.24:.17,{rate,maxDuration:.33});
        this.layer('cut',d.armored?.14:.22,rate*(surface==='ichor'?.79:1),.017);
      }
      return;
    }
    if(kind==='magic'){
      const release=d.phase==='release';
      if(fx==='heal'||fx==='rally')return super._battleSound(kind,d);
      if(fx==='armorBreak'){this._metal(.135,0,true);return;}
      const color=d.faction==='undead'&&id!=='frostwyrm'?'haunt':
        d.faction==='horde'?'cinders':'frost';
      if(release){
        this._noise(.32,.11,550,0,true,3800,1.6);
        this.layer(color,.081,pitch*1.48);
      }else{
        this.layer(color,.205,pitch*(fx==='revive'?.66:1));
        this.layer('thud',.172,pitch*1.3);
        if(fx==='chain'||id==='mage'||id==='gryphon')this.layer('crack',.16,1.52,.028);
      }
      return;
    }
    if(kind==='death'){
      if(surface==='bone'){
        this.layer('crack',.32,1.12);
        this.layer('crack',.18,.78,.22);
        this._fall(d,.32);
        return;
      }
      if(flesh)this.layer('cut',.29,rate*.74);
      if(surface==='spirit')this.layer('haunt',.18,.71);
      if(surface==='timber')this.layer('rubble',.27,.85);
      this.layer('thud',d.heavy?.28:.18,rate*.79,d.role==='flying'?.47:.29);
    }else if(kind==='impact'||kind==='collapse'){
      const ruin=kind==='collapse';
      this.layer('rubble',ruin?.33:.22,pitch*(ruin?.74:1.14),.026);
      if(id==='graveengine')this.layer('haunt',.18,.71,.038);
      if(id==='demolisher')this.layer('cinders',.24,.76,.082);
    }else if(kind==='siege'){
      this.layer('crack',.2,rate*.72);
    }
    super._battleSound(kind,d);
  }
}
