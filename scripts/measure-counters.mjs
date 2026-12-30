// Fights every troop against every other at equal gold under Direct Strike
// rules and writes the results to skirmish/odds.js. Run it after any change
// to the numbers in src/direct-units.js: node scripts/measure-counters.mjs
import {isMainThread,Worker,workerData,parentPort} from 'node:worker_threads';
import {writeFileSync} from 'node:fs';
import {fight,TROOP_IDS} from '../games/castlestrike/tests/equal-gold.mjs';

const SIZES=[1200,2400];
if(isMainThread){
  const pairs=TROOP_IDS.flatMap((a,i)=>TROOP_IDS.slice(i+1).map(b=>[a,b]));
  const odds=Object.fromEntries(TROOP_IDS.map(id=>[id,{[id]:0}])),workers=4;
  await Promise.all(Array.from({length:workers},(_,w)=>new Promise((done,fail)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:pairs.filter((_,i)=>i%workers===w)});
    worker.on('message',([a,b,n])=>{odds[a][b]=n;odds[b][a]=-n;}).on('error',fail).on('exit',done);
  })));
  // One base 36 digit per foe: 0 is a rout, i is even, z is a clean win.
  const digit=n=>Math.round((Math.max(-1,Math.min(1,n))+1)*17.5).toString(36);
  writeFileSync(new URL('../games/castlestrike/skirmish/odds.js',import.meta.url),
    '// Written by scripts/measure-counters.mjs. Each row holds how a troop fares\n'+
    '// against every troop at equal gold, in the order of the rows: 0 is a rout,\n// i is even and z is a clean win.\n'+
    'export const ODDS={\n'+TROOP_IDS.map(a=>"  "+a+":'"+TROOP_IDS.map(b=>digit(odds[a][b])).join('')+"',\n").join('')+'};\n');
}else for(const [a,b] of workerData){
  const runs=SIZES.map(gold=>(fight(a,b,gold,1)-fight(b,a,gold,2))/2);
  parentPort.postMessage([a,b,runs.reduce((n,v)=>n+v)/runs.length]);
}
