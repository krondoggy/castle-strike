// Everything the crowns, heralds and heroes say. These lines are only
// shown to players. They never feed the simulation or a replay.
export const KINGS={
  alliance:'King Edmar',horde:'King Grask',undead:'King Mortane',
  grove:'King Alderic',storm:'King Hroald',oath:'King Theron',
};

export const OATHS={
  paladin:'My oath is older than this road. I will hold it.',
  aurelia:'One arrow at sunrise. That is all I need.',
  cassian:'Show me their finest armor. I will show you the dent.',
  bryn:'Raise the colors. They will follow me in.',
  lucan:'The light does not ask who is worthy. It simply burns.',
  blademaster:'Three cuts. They never see the third.',
  varka:'I brought the fire. You bring the enemy.',
  drogan:'Hide behind my shield, or break upon it.',
  razka:'My axe always comes back. They do not.',
  mogran:'The mountain sent me. The mountain is angry.',
  deathknight:'I have already died once. It did not suit me.',
  nyxara:'Hush. The cold is listening.',
  vargul:'I was promised blood. I will collect.',
  vesper:'You will hear me long before you see me.',
  ossian:'These bones have buried better knights than theirs.',
  sylva:'Plant me where the fighting is thickest.',
  faelan:'The forest has chosen its horns.',
  linnet:'One scratch. Then we wait.',
  mira:'Every battlefield is a garden, given time.',
  rowth:'Small king asks. Big bear answers.',
  tor:'Let them count the seconds after the flash.',
  astrid:'The storm aims. I only let go.',
  orrin:'Stone remembers every blow. So do I.',
  skadi:'Run, if you like. I prefer a long throw.',
  fenrik:'Hurt me. It only makes this shorter.',
  iselle:'I have never taken a step back. I will not learn today.',
  sera:'One blade against one blade. Finally, an honest trial.',
  cael:'I have seen how this ends. Stay close to me.',
  ilyra:'Even their sun must kneel to a shadow.',
  garron:'I pray with my hands full.',
};

const DECREES=[
  '{west} and {east} have decided. A duel will be fought between champions.',
  'Too many soldiers lie on this road. {west} and {east} will let their champions settle it.',
  '{east} has thrown down a gauntlet. {west} has picked it up. Let the champions answer.',
  'By the seals of {west} and {east}, all blades shall rest while champions duel.',
  '{west} calls {east} a coward. Only a duel of champions will answer the insult.',
  'The war has raged too long. {west} and {east} stake their honor on their champions.',
];
const RUMORS=[
  'Riders carry sealed letters between the two castles.',
  'The kings have been seen speaking on the bridge.',
  'Smiths work through the night on champions’ blades.',
  'Heralds are clearing the bridge. Nobody will say why.',
];
const VERDICTS={
  player:['{king} raises a cup to your name.','{king} orders every bell in the castle rung.','Bards will sing of this for {king}.'],
  enemy:['{king} turns from the window in silence.','{king} will demand another duel.','The bells of your castle stay quiet.'],
  draw:['Neither king will yield the bridge.'],
};
const fill=(text,names)=>text.replace(/\{(\w+)\}/g,(_,key)=>names[key]);
const pick=(list,n)=>list[n%list.length];

// Two armies of one faction still march for two different crowns.
export function crowns(leaders){
  const west=KINGS[leaders[0].faction];
  const east=leaders[3].faction===leaders[0].faction?'the rival king':KINGS[leaders[3].faction];
  return {west,east};
}
const sentence=text=>text.replace(/(^|\. )([a-z])/g,(_,gap,letter)=>gap+letter.toUpperCase());
// The first duel always opens with the plain decree, so that a new player
// learns what is about to happen. Later duels take turns with the rest.
export function decree(leaders,wave,seed=0){
  const round=wave/10-2;
  const n=round?1+(round-1+seed)%(DECREES.length-1):0;
  return sentence(fill(DECREES[n],crowns(leaders)));
}
export const rumor=(wave,seed=0)=>pick(RUMORS,wave/10+seed);
export const verdict=(winner,faction,wave)=>fill(pick(VERDICTS[winner],wave/10),{king:KINGS[faction]});
