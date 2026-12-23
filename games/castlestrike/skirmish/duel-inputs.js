// Duel orders name the tick they were pressed for. The page plays its own
// duel slightly ahead of the referee, so an order usually arrives early and
// waits here for its tick. Both sides then simulate the same duel, and the
// player never sees a correction. A late order counts from the current tick.
export const MAX_LEAD=12,MAX_BATCH=12;
export const createInputs=players=>({queue:[],got:Array(players).fill(0),done:Array(players).fill(0)});

export const validInputs=list=>Array.isArray(list)&&list.length>0&&list.length<=MAX_BATCH&&
  list.every(v=>v&&Number.isSafeInteger(v.n)&&v.n>0&&Number.isSafeInteger(v.at)&&v.cmd?.type==='duel');

// Every order has a serial number, so a repeated request is counted once.
export function receive(box,player,list,tick){
  for(const {n,at,cmd} of list){
    if(n<=box.got[player])continue;
    const earlier=box.queue.findLast(v=>v.player===player);
    box.got[player]=n;
    box.queue.push({player,n,cmd,at:Math.max(tick,earlier?.at||0,Math.min(at,tick+MAX_LEAD))});
  }
  box.queue.sort((a,b)=>a.at-b.at);
}
export const nextInput=box=>box.queue[0]?.at??Infinity;
// Hand over every order that is due. A refused one is still finished.
export function deliver(box,tick,accept){
  while(nextInput(box)<=tick){
    const {player,n,cmd}=box.queue.shift();
    accept(player,cmd);
    box.done[player]=n;
  }
}
export const inputReport=(box,player)=>({got:box.got[player],done:box.done[player]});
