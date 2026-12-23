// Second ultimates use the same timing, collision and status rules as the
// original four skills. Lane casts aim automatically at a reduced scale.
const line=(name,color,range,damage,extra={})=>({name,color,range,damage,kind:'wave',pierce:true,radius:.93,speed:1.16,...extra});
const shot=(name,color,range,damage,extra={})=>({name,color,range,damage,kind:'bolt',radius:.74,speed:1.32,...extra});
const field=(name,color,range,radius,damage,extra={})=>({name,color,range,radius,damage,kind:'ring',delay:6,...extra});
const ward=(name,color,radius,shield,extra={})=>({name,color,radius,shield,kind:'ward',range:0,...extra});
export const ALTERNATES={
  paladin:line('Judgment Road','#ffd774',14,215,{stun:9}),
  aurelia:shot('Starbrand','#ffe897',17,232,{burn:72}),
  cassian:ward('Iron Citadel','#ffb155',5,192,{repair:true,heal:55}),
  bryn:line('Lion’s Advance','#ffd875',15,178,{break:32,grace:42}),
  lucan:field('Daybreak','#ffedaa',12,3.4,166,{root:13,leech:58}),
  blademaster:shot('Skullhook','#ff7e45',13,246,{root:14}),
  varka:ward('Ember Mantle','#ffae69',5,169,{cleanse:true,heal:74}),
  drogan:line('Fault Line','#ff994c',14,198,{stun:11}),
  razka:field('Blood Moon','#ff7861',13,3.6,162,{leech:75,slow:20}),
  mogran:shot('Magma Lance','#ff8138',15,228,{break:30,finish:79}),
  deathknight:line('Procession of Ash','#bd9afb',15,189,{curse:33,absorb:68}),
  nyxara:shot('Black Ice','#92dafa',18,231,{root:11,finish:81}),
  vargul:field('Feast of Crows','#e17acf',6,4.2,182,{leech:92}),
  vesper:ward('Veil of Souls','#d594eb',6,141,{heal:101,purify:true}),
  ossian:line('Barrow Spikes','#c2e0c1',13,193,{root:16,break:21}),
  sylva:shot('Heartseeker','#9dec80',17,216,{leech:98,slow:18}),
  faelan:field('Briar Prison','#9fcc61',11,3.4,185,{root:17,slow:29}),
  linnet:line('Venomvine','#bdec77',16,162,{burn:88,curse:20}),
  mira:field('Petal Storm','#e2ee89',12,3.3,161,{grace:105,slow:18}),
  rowth:ward('Old Growth','#aacc6e',4,202,{heal:69}),
  tor:line('Forked Horizon','#b7dfff',16,203,{arc:98,slow:25}),
  astrid:field('Thunderhead','#a8cbff',13,3.2,203,{stun:10}),
  orrin:shot('Runebolt','#88d7ff',15,191,{absorb:115,stun:6}),
  skadi:field('Deep Winter','#a6f1ff',12,3.8,163,{slow:35,burn:78}),
  fenrik:line('Pack Charge','#b6e0ff',14,188,{leech:73,break:20}),
  iselle:field('Vow of Silence','#fff0bb',11,3.6,196,{curse:35,root:8}),
  sera:ward('Oathkeeper','#f2d698',5,190,{heal:65,purify:true}),
  cael:line('Dawn Procession','#ffe49a',16,165,{grace:94,stun:6}),
  ilyra:shot('Nightfall','#ceaffb',16,221,{burn:74,curse:20}),
  garron:ward('Last Bastion','#ffcf8b',4.5,205,{repair:true,cleanse:true,heal:48}),
};
for(const [hero,spell] of Object.entries(ALTERNATES))spell.icon=hero+'-alt';

export const lanePower=n=>Math.round(n*.48);
export function describeUltimate(d,lane=false){
  const power=lane?lanePower:n=>n;
  const zone=d.kind==='ward'?'Allies within '+d.radius+'m':d.kind==='wave'?'Piercing line':d.kind==='bolt'?'First enemy hit':'Enemies in a '+d.radius+'m circle';
  const parts=[];
  if(d.damage)parts.push(power(d.damage)+' damage');
  if(d.shield)parts.push(power(d.shield)+' shield');
  if(d.heal)parts.push('heal '+power(d.heal));
  if(d.finish)parts.push('+'+power(d.finish)+' below 40% HP');
  if(d.burn)parts.push(power(d.burn)+' burn over 2s');
  if(d.leech)parts.push('drain '+power(d.leech)+' per hit');
  if(d.absorb)parts.push('gain '+power(d.absorb)+' shield per hit');
  if(d.grace)parts.push('heal nearby allies for '+power(d.grace)+' per hit');
  if(d.arc)parts.push('chain for '+power(d.arc));
  for(const key of ['root','stun','slow','curse','break'])if(d[key]){
    const seconds=lane&&['root','stun'].includes(key)?Math.max(.3,d[key]*.06):d[key]/10;
    parts.push((key==='break'?'break armor':key)+' '+Number(seconds.toFixed(2))+'s');
  }
  if(d.repair)parts.push('restore armor');
  if(d.cleanse)parts.push('clear burns and slows');
  if(d.purify)parts.push('clear curses and roots');
  return zone+' · '+parts.join(' · ')+'.';
}
