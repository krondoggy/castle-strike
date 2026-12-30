// World metres and simulation seconds. 70.4 map units per metre puts the
// deployment centre 75.5 m from the bridge, within 0.2 m of the existing yard.
export const FIELD_RULES=Object.freeze({
  keep:62, tower:34, pace:3.84, acquisition:10.75,
  castleFire:Object.freeze({range:10,period:.5,damage:170,type:'hero'}),
  towerFire:Object.freeze({range:10,period:.3,damage:40,type:'normal'}),
});
export const defenseFire=kind=>kind==='castle'?FIELD_RULES.castleFire:FIELD_RULES.towerFire;

// Regular riders, flyers and artillery all share the 270 movement profile.
// Keep the standalone game's special roles for its extra heroes and engines.
export function fieldSpeed(d){
  if(d.legendary)return 3.2;
  if(d.hero&&(d.role==='cavalry'||d.role==='flying'))return 4.2;
  return FIELD_RULES.pace;
}
// Use the explicit 500, 550 and 800 ranges for corresponding units.
// Inherited ranges keep their relative differences at the new field scale.
export function fieldRange(d){
  if(d.id==='gryphon'||d.id==='frostwyrm')return 7.1;
  if(d.id==='wyvern')return 7.8;
  if(d.range<=3)return d.range;
  if(d.role==='siege')return d.legendary?13:11.4;
  return Math.round(d.range*.8*4)/4;
}
