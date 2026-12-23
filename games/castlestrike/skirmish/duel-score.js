// The King's Span. The countdown states the rising fourth, answered by
// the horns in the fight. 24 bars in 4/4 at 144 bpm fill a 40 second bout.
const eighth=60/144/2;
const harmony={
  D:[38,45,50,53,57],B:[34,41,46,50,53],G:[31,38,43,46,50],
  A:[33,40,45,49,52],F:[41,48,53,57,60],C:[36,43,48,52,55],
};
// Bass harmony followed by horn pitch / duration in eighths. A zero is a rest.
const bars=[
  ['D',57,2,62,3,65,1,64,2],['B',62,5,0,1,58,2],['G',55,2,60,2,58,3,57,1],['A',57,5,52,1,57,2],
  ['D',62,3,57,1,62,2,65,2],['C',67,4,64,2,60,2],['B',62,3,65,1,70,2,69,2],['A',64,4,61,3,0,1],
  ['F',65,3,60,1,60,2,57,2],['C',55,2,60,4,64,2],['G',62,3,58,1,55,4],['B',53,2,58,3,62,3],
  ['D',57,2,62,3,65,1,69,2],['C',67,4,64,3,60,1],['B',62,2,58,2,53,3,55,1],['A',57,6,0,2],
  ['B',58,2,62,2,65,4],['C',60,2,64,2,67,4],['D',62,2,65,2,69,3,67,1],['A',64,3,61,1,57,4],
  ['D',57,2,62,3,65,1,64,2],['B',62,3,65,1,70,2,69,2],['G',67,2,62,2,58,2,55,2],['A',57,3,61,1,64,2,69,2],
];
const stroke=[2,1,2,4,2,1,3,4];
const cadence={
  3:[57,62,65],2:[58,62,67],1:[57,61,64],
  player:[57,62,66,69,74],enemy:[62,60,58,57,50],draw:[57,62,57,50],
};

export function duelPhase(d){
  return d.winner||(d.tick>=d.start?'fight':Math.ceil((d.start-d.tick)/10));
}

// Reuse the lane orchestra, voice cap and reflections. Keep a separate
// place in the sheet music so the lane continues where it left off.
export class DuelScore{
  constructor(ensemble,samples){
    this.ensemble=ensemble;
    this.samples=samples;
    this.next=0;
  }
  note(instrument,key,at,length,level,detune=0){
    this.ensemble.note(instrument,key,at,length,level,detune,eighth);
  }
  strike(key,at,level,rate){
    const buffer=this.samples?.get(key);
    if(buffer)this.ensemble.strike(buffer,at,level,rate);
  }
  fanfare(phase,at){
    const phrase=cadence[phase];
    if(!phrase)return;
    const result=typeof phase==='string',win=phase==='player';
    const bass=phase===2?34:phase===1?33:38;
    this.note('bow',bass,at,result?9:4,.21,-6);
    this.note('bow',bass+7,at+.018,result?9:4,.13,5);
    phrase.forEach((key,i)=>{
      const end=i===phrase.length-1,time=at+i*(result?.23:.19);
      this.note('horn',key,time,end?(result?5:2.3):1.2,result&&!win?.12:.17);
      if(end)this.note('horn',key-12,time+.021,result?5:2.3,.12,-6);
      if(win)this.note('harp',key+12,time+.04,3,.093);
    });
    this.note('drum',33,at,2.8,.32);
    if(phase===3||win)this.strike('horn0',at,.18,1.5);
    if(phase===1)for(let i=1;i<5;i++)this.note('drum',42,at+.4+i*.11,1.15,.045*i);
  }
  beat(step,at){
    const bar=Math.floor(step/8)%bars.length,i=step%8;
    const [name,...melody]=bars[bar],chord=harmony[name],final=bar>=16;
    const accent=i===0||i===3||i===6;
    if(!i){
      this.note('bow',chord[0],at,8,.176,-7);
      this.note('bow',chord[1],at+.018,8,.108,6);
      this.strike('thud0',at,.25,.79);
      if(bar%4===0)this.strike('frost0',at,.13,.67);
    }
    this.note('bow',chord[stroke[i]],at,.88,accent?.16:.107);
    if(final||i%2)this.note('harp',chord[stroke[7-i]]+12,at+.016,2.35,final?.084:.064);
    if(i===2||i===6)this.strike(i===2?'tabor1':'tabor2',at,.25,i===2?.91:1.06);
    if(i%2)this.strike('tabor0',at,final?.116:.073,1.32);
    if(accent||i===4||final&&i===7){
      this.note('drum',!i?32:i===4?38:42,at,1.96,!i?.32:i===4?.23:.16);
      this.note('drum',!i?44:54,at+.016,.8,!i?.107:.064);
    }
    if(i===7&&(final||bar%4===3))this.note('drum',45,at+eighth/2,.87,.14);
    for(let j=0,offset=0;j<melody.length;offset+=melody[j+1],j+=2){
      if(offset!==i||!melody[j])continue;
      const key=melody[j],length=melody[j+1];
      this.note('horn',key,at+.012,length,.148);
      if(final||bar<4)this.note('horn',key-12,at+.034,length,.1,-6);
      if(bar<4||bar>=8&&bar<16||bar>=20)this.note('pipe',key+12,at+.05,length,.069,5);
    }
  }
  update(d,phase,changed){
    const now=this.ensemble.ctx.currentTime;
    if(phase!=='fight'){
      if(changed)this.fanfare(phase,now+.01);
      return;
    }
    // Start a resumed match in the correct bar. Avoid scheduling a burst
    // of overdue notes if a frame took longer than the lookahead window.
    if(!this.next||this.next<now){
      this.step=Math.floor((d.tick-d.start)/10/eighth);
      this.next=now+.012;
    }
    while(this.next<now+.36){
      this.beat(this.step++,this.next);
      this.next+=eighth;
    }
  }
}
