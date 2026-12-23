import { ABILITY_RULES } from '../src/data.js';
import { CARDS, BLOOM, HARVEST, VOW, FEAST, SANCTUARY } from './armies.js';
import { ROW_SPACING,FILE_SPACING,RANKS,position } from './board.js';

export function ranges(id,reach,tradition,aura){
  const d=CARDS[id],rule=ABILITY_RULES[d.abilityId];
  const circles=[{name:'Attack',radius:reach,color:'#ffda74'}];
  const add=(name,radius,color='#7df5c6')=>circles.push({name,radius,color});
  if(id==='paladin')add('Armor aura',rule.auraRadius);
  else if(rule.rangeRing)add(d.ability,rule.rangeRing);
  else if(['beacon','renewal','bloodlust','plague'].includes(d.abilityId))add(d.ability,rule.radius);
  if(d.faction==='undead')add('Soul Harvest',tradition==='feast'?FEAST.radius:HARVEST.radius,'#c7a5ff');
  if(d.faction==='grove')add('Wild Bloom',BLOOM.radius,'#a6ef72');
  if(d.faction==='oath')add('Last Vow',tradition==='sanctuary'?SANCTUARY.radius:VOW.radius,'#a2dfff');
  if(aura)add(aura.name,aura.radius,'#86eaff');
  return circles;
}

// The formation grid stretches both axes differently from the road. Show
// who will be within reach at launch using the simulation's slot spacing.
const boardX=FILE_SPACING/(position(0,1).x-position(0,0).x);
const boardZ=ROW_SPACING/(position(0,RANKS).z-position(0,0).z);
export function paintRanges(field,{key,circles}){
  const u=field.renderedState.units.find(v=>v.id===key);
  if(!u||u.hp<=0)return;
  const ctx=field.ink,plan=u.rosterId==='plan',center=field.project(u.x,u.z);
  ctx.save();
  for(const [i,{radius,color}] of circles.entries()){
    const rx=Math.abs(field.project(u.x+radius*(plan?boardX:1),u.z).x-center.x);
    const ry=Math.abs(field.project(u.x,u.z+radius*(plan?boardZ:1)).y-center.y);
    ctx.beginPath();ctx.ellipse(center.x,center.y,rx,ry,0,0,Math.PI*2);
    ctx.fillStyle=color+'0b';ctx.fill();
    ctx.setLineDash(i?[6,5]:[]);
    ctx.lineWidth=3.5;ctx.strokeStyle='#170d0b95';ctx.stroke();
    ctx.lineWidth=1.6;ctx.strokeStyle=color;ctx.stroke();
    if(!i&&rx>18){
      for(const dir of [-1,1]){
        ctx.fillStyle=color;
        ctx.fillRect(center.x+dir*rx-3,center.y-1,6,2);
        ctx.fillRect(center.x-1,center.y+dir*ry-3,2,6);
      }
    }
  }
  ctx.restore();
}
