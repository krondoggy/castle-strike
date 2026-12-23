import * as THREE from '../vendor/three.module.js';
import { dyes } from './mastery.js';

// Shared by the 3D field and the software painter. A palette is deliberately
// absent for default clothes, so the normal rendering path needs no variants.
export const livery={};
export function setLivery(worn){
  for(const slot of ['banner','castle','armor'])
    livery[slot]=dyes.find(d=>d.id!=='base'&&d.id===worn[slot]);
}

const undyed=new WeakMap(),variants=new WeakMap();
function dyeGeometry(mesh,dye,stone=false){
  const plain=undyed.get(mesh.geometry)??mesh.geometry;
  if(!dye){mesh.geometry=plain;return;}
  let cache=variants.get(plain);
  if(!cache){cache=new Map();variants.set(plain,cache);}
  if(cache.has(dye)){mesh.geometry=cache.get(dye);return;}
  // Keep the exact face normals, outlines and all shared position buffers.
  // Replace only the painted cloth, roof tiles, enamel and metallic accents.
  const {color,finish}=plain.attributes;
  const primary=new THREE.Color(dye.cloth),bright=new THREE.Color(dye.trim);
  let paint;
  for(let j=0;j<color.count;j++){
    const r=color.getX(j),g=color.getY(j),b=color.getZ(j);
    if(finish?.getY(j)>0)continue;
    const metal=finish?.getX(j)>.4,blue=b>g*1.3&&b>r*1.6;
    if(!metal&&!blue)continue;
    const c=metal?bright:primary,t=metal?(stone?.63:.47):.96;
    const weight=metal?.23+.74*Math.max(r,g,b):Math.min(1.39,b*1.86);
    paint??=color.clone();
    paint.setXYZ(j,r*(1-t)+weight*c.r*t,g*(1-t)+weight*c.g*t,b*(1-t)+weight*c.b*t);
  }
  if(!paint){cache.set(dye,plain);return;}
  const geometry=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(plain.attributes))
    geometry.setAttribute(name,name==='color'?paint:attribute);
  geometry.boundingSphere=plain.boundingSphere;
  geometry.boundingBox=plain.boundingBox;
  undyed.set(geometry,plain);
  cache.set(dye,geometry);
  mesh.geometry=geometry;
}

export function dressFighter(root,dye){
  const d=root.userData;
  if(!dye&&!d.dye)return;
  if(d.dye===dye&&d.dyeRank===d.gear&&d.dyeStage===d.heroStage&&d.dyeDetail===d.compact)return;
  for(const joint of d.joints)dyeGeometry(joint,dye);
  d.dye=dye;d.dyeRank=d.gear;d.dyeStage=d.heroStage;d.dyeDetail=d.compact;
}
export function dressCastle(root,dye){
  const d=root.userData;
  if(d.dye===dye&&(!dye||d.dyeStage===d.stage&&d.dyeFort===d.fortDetail))return;
  dyeGeometry(root.children[0],dye,true);
  if(d.detail?.parent)dyeGeometry(d.detail,dye,true);
  d.dye=dye;d.dyeStage=d.stage;d.dyeFort=d.fortDetail;
}
export const localLivery={
  uniform:unit=>unit.commander===0?livery.armor:undefined,
  dressFighter,
  fort:team=>team==='player'?livery.castle:undefined,
  dressCastle,
};
