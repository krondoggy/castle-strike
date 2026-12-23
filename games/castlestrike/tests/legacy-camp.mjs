import { fileOf,rankOf } from '../skirmish/board.js';

// Map the 10x10 opening back into a 5x3 fixture. Until version 9 these
// cells expanded into the first, fourth and eighth files of a 6x8 camp.
const oldIndex=j=>Math.floor(rankOf(j)/2)+(fileOf(j)<3?0:fileOf(j)<7?5:10);
export const legacySlot=j=>[0,18,42][Math.floor(oldIndex(j)/5)]+[0,1,2,4,5][oldIndex(j)%5];
export const legacyPoint=j=>({x:(j%6-2.5)*3.75,z:(Math.floor(j/6)-3.5)*3.12});

export function migratedLeader(leader){
  const slots=Array(100).fill(null);
  leader.slots.forEach((p,j)=>{
    if(p)slots[legacySlot(j)]={...p,point:legacyPoint(legacySlot(j))};
  });
  return {...leader,slots};
}

// Reconstruct the old three-row grid and team mines for short, first-wave fixtures.
export function legacyCamp(game,version){
  const s=JSON.parse(game.serialize()),m=s.muster;
  m.version=version;
  for(const b of s.structures)if(b.kind==='tower')b.z=Math.sign(b.z)*7;
  m.mines={player:m.leaders[0].mines,enemy:m.leaders[3].mines};
  for(const [i,l] of m.leaders.entries()){
    const slots=Array(15).fill(null);
    l.slots.forEach((p,j)=>{
      if(!p)return;
      if(slots[oldIndex(j)])throw Error('Fixture does not fit in a legacy yard');
      slots[oldIndex(j)]=p;
    });
    for(const u of s.units.filter(u=>u.commander===i)){
      u.slot=oldIndex(u.slot);u.rankZ=(Math.floor(u.slot/5)-1)*3;
    }
    if(!i)for(const e of m.log)for(const key of ['slot','to'])if(key in e)e[key]=oldIndex(e[key]);
    delete l.keep;delete l.mines;
    l.slots=slots;
  }
  return s;
}
