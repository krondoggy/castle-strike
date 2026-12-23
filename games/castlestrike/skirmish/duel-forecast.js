import { duelOrder, stepDuel } from './duel-combat.js';
import { duelists, matchTick } from './lineup.js';
import { duelView } from './perspective.js';

// The next step of a duel if nobody presses anything else. Drawing between
// this and the current step shows movement on the frame it is ordered.
export function peek(d,humans){
  if(d.winner||d.tick+1>=d.duration)return null;
  const next=structuredClone(d);
  stepDuel(next,humans);
  return next;
}

// Plays an online duel ahead of the referee. Start from the last confirmed
// step, repeat the orders it has not used yet and continue to the local
// clock. Against the AI this is exactly what the referee will compute. A
// human rival's new orders arrive later and replay the last few steps.
export function createForecast(source,seat){
  let clock=null,drift=0,trip=80,jitter=20,sent=0,got=0;
  let inputs=[],now=null,next=null,at=0,view=null,ahead=null;
  const size=source.muster.teamSize;
  const confirmed=()=>source.muster.interlude?.kind==='duel'?source.muster.interlude:null;
  function rebuild(){
    const start=confirmed();
    if(!start)return;
    const humans=duelists(source.muster),base=matchTick(source.muster),target=Math.max(base,Math.floor(clock));
    now=structuredClone(start);
    for(at=base;;at++){
      for(const input of inputs)if(input.at===at||at===base&&input.at<at)duelOrder(now,seat,input.cmd);
      if(at===target)break;
      const step=structuredClone(now);
      // Never announce a winner the referee has not confirmed.
      if(stepDuel(step,humans)||step.winner&&!start.winner)break;
      now=step;
    }
    next=peek(now,humans);
    if(next?.winner&&!now.winner)next=null;
    view=duelView(now,seat,size);
    ahead=next&&duelView(next,seat,size);
  }
  return {
    get active(){return !!now;},
    get duel(){return view;},
    get next(){return ahead;},
    get partial(){return next?Math.max(0,Math.min(1,clock-at)):0;},
    // Orders the referee has not acknowledged.
    unsent:()=>inputs.filter(v=>v.n>got),
    confirm(report,ms){
      if(Number.isFinite(ms)){
        jitter+=.2*(Math.abs(ms-trip)-jitter);
        trip+=.2*(ms-trip);
      }
      if(report){
        got=report.got;
        sent=Math.max(sent,got);
        inputs=inputs.filter(v=>v.n>report.done);
      }
      if(!confirmed()){
        now=next=view=ahead=clock=null;
        inputs=[];
        return;
      }
      // An order may wait for a request that is still under way, then has to
      // travel. Stay far enough ahead for both.
      const goal=matchTick(source.muster)+.7+Math.min(8,(2*trip+jitter)/100);
      if(clock===null||Math.abs(goal-clock)>5){clock=goal;drift=0;}
      else drift+=.2*(goal-clock-drift);
      rebuild();
    },
    update(dt){
      if(!now)return;
      // Ease toward the referee's clock. A jump would show as a stutter.
      const ease=Math.max(-.12,Math.min(.12,drift*.2))*dt*10;
      drift-=ease;
      clock+=dt*10+ease;
      if(Math.floor(clock)>at)rebuild();
    },
    command(cmd){
      if(!now)return {ok:false,message:'Wait for a bridge duel.'};
      if(inputs.length>=40)return {ok:false,message:'Waiting for the duel to sync.'};
      const order=seat>=3&&Number.isFinite(cmd.x)?{...cmd,x:-cmd.x}:cmd;
      const result=duelOrder(structuredClone(now),seat,order);
      if(result.ok){
        inputs.push({n:++sent,at,cmd:order});
        rebuild();
      }
      return result;
    },
    drop(){inputs=inputs.filter(v=>v.n<=got);sent=got;},
  };
}
