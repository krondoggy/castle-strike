import * as THREE from '../vendor/three.module.js';
import {part, bake} from '../src/model-parts.js';
import {animateUnit,createUnitModel} from '../src/unit-models.js';
import {equip} from './regalia.js';
import { arenaBounds, PILLAR_HP, VENTS } from './duel-terrain.js';

const TAU=Math.PI*2;
const sides=[-1,1];
export const standards=['#65ceff','#ff7964'];
function bridgeLayout(version){
  // A one-metre lip beyond the playable boundary hides the seam to the steps.
  const arena=arenaBounds(version),{X,Z}=arena,deckX=X+1,deckZ=Z+1;
  const railLength=2*deckX+.5,railCount=Math.round(railLength/1.47);
  const hearthX=X-2,spacing=version===2?hearthX:hearthX/2;
  const hearths=[];
  for(const side of sides)for(let x=-hearthX;x<=hearthX;x+=spacing)
    hearths.push({x,z:(Z+1.05)*side});
  const flags=sides.flatMap(i=>sides.map(j=>({x:(X+.85)*j,z:(Z+.51)*i,side:j})));
  return {...arena,deckX,deckZ,railLength,railCount,railWidth:railLength/railCount,hearths,flags};
}
function noise(seed){
  // Keep all scuffs in the same places after a resize, reconnect or replay.
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
}
function surface(w,h){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  return canvas.getContext('2d');
}
function polygon(c,color,points){
  c.fillStyle=color;c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();c.fill();
}
function line(c,color,width,points){
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.stroke();
}
function circle(c,x,z,r,color,width){
  c.beginPath();c.arc(x,z,r,0,TAU);
  if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  else{c.fillStyle=color;c.fill();}
}
function light(c,x,y,r,color){
  const grad=c.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,color);grad.addColorStop(1,'transparent');
  c.fillStyle=grad;c.fillRect(x-r,y-r,r*2,r*2);
}

// A recessed team-colored runner extends from the approach steps. Its
// split point and metal badge face the center, leaving the flanks clear.
function runner(c,d,X,spawn,hue){
  c.save();
  c.translate(X,0);
  const tip=spawn-X+1,badge=tip*.49;
  const cloth=[0,-2.68,tip+2.15,-2.68,tip,0,tip+2.15,2.68,0,2.68];
  line(c,'#211a28df',.42,cloth);
  polygon(c,d<0?'#192f5ecd':'#6a262acc',cloth);
  line(c,'#cb9e61',.088,cloth);
  for(const side of sides){
    c.save();c.scale(1,side);
    line(c,'#c7a870',.07,[0,2.25,tip+2.39,2.25,tip+.61,0]);
    polygon(c,hue+'ab',[0,1.95,tip+2.61,1.95,tip+1.1,0,tip+2.8,1.48,0,1.48]);
    for(let x=-.5;x>tip+2.5;x-=.72)
      polygon(c,'#efc372', [x-.14,2.46,x,2.36,x+.14,2.46,x,2.56]);
    c.restore();
  }
  c.translate(badge,0);
  polygon(c,'#1b192b',[-2,0,0,-2,2,0,0,2]);
  line(c,'#d3ae6d',.094,[-2,0,0,-2,2,0,0,2,-2,0]);
  polygon(c,'#b57841',[-1.47,0,.22,-1.09,1.08,-.9,.93,0,1.08,.9,.22,1.09]);
  polygon(c,'#ffe098',[-1.47,0,.22,-1.09,1.08,-.9,.93,0]);
  polygon(c,hue,[-.85,0,.22,-.61,.73,0,.22,.61]);
  c.restore();
}

// Both renderers use the same illustrated bridge deck. Work in world metres
// so the rims, seam shadows and inlaid boundary coincide with the hit tests.
export function bridgeArt(version){
  const layout=bridgeLayout(version),{X,Z,spawn,deckX,deckZ,hearths}=layout;
  // Keep the texture close to one megapixel as the arena grows.
  const px=version===2?32:24,c=surface(2*deckX*px,2*deckZ*px),rand=noise(7192);
  c.scale(px,px);c.translate(deckX,deckZ);
  c.fillStyle='#292834';c.fillRect(-deckX,-deckZ,deckX*2,deckZ*2);
  const shades=['#655d5a','#726760','#75665b','#7a6d62','#695e59','#605b5a','#6c6159'];
  for(let z=-deckZ;z<deckZ;z++)for(let x=-deckX-rand();x<deckX;){
    const w=1.18+rand()*1.18,d=.057+rand()*.16;
    const shape=[x+d,z,x+w-.11,z,x+w-.03,z+.1,x+w-.03,z+.79,x+w-d,z+.956,x+.128,z+.956,x,z+.83,x,z+d];
    polygon(c,shades[Math.floor(rand()*shades.length)],shape);
    line(c,'#f1ddbf63',.037,[x+.021,z+.428,x+.024,z+d,x+d,z+.026,x+w-.135,z+.026]);
    line(c,'#2e2025a8',.091,[x+.11,z+.89,x+w-d,z+.896,x+w-.088,z+.78,x+w-.088,z+.11]);
    for(let i=0;i<5;i++){
      const a=x+.18+rand()*(w-.44),b=z+.12+rand()*.6;
      line(c,i%2?'#cdb9a735':'#2527383a',.02+rand()*.035,[a,b,a+.08+rand()*.19,b-.033]);
    }
    x+=w;
  }
  for(let i=0;i<136;i++)light(c,(rand()*2-1)*deckX,(rand()*2-1)*deckZ,.24+rand()*2.9,i%3?'#251f2f2e':'#ce955028');
  const crestScale=version===2?1.26:1.46;
  for(const {x,z} of hearths)light(c,x,z,3.7,'#ff812e9f');
  for(const d of sides){
    const hue=d<0?'#267cca':'#af3e28';
    for(const edge of [Z-.12,Z+.05]){
      line(c,'#292435',.117,[-X,d*edge,X,d*edge]);
      line(c,'#bf9c6e',.042,[-X,d*edge,X,d*edge]);
    }
    c.save();c.scale(d,1);
    const paint=c.createLinearGradient(spawn,0,X,0);
    paint.addColorStop(0,hue+'00');paint.addColorStop(1,hue+'59');
    c.fillStyle=paint;c.fillRect(spawn,-Z+.2,X-spawn,2*Z-.4);
    c.fillStyle=hue+'4c';c.fillRect(X-1.4,-Z+.2,1.4,2*Z-.4);
    for(let j=1-Z;j<Z;j+=2){
      const chevron=[X-1,j-.467,X-.374,j,X-1,j+.467];
      line(c,'#1a1b32b0',.215,chevron);
      line(c,'#f4d390b9',.062,chevron);
    }
    line(c,'#20191e',.211,[X,-Z,X,Z]);
    line(c,'#edc077',.077,[X,-Z,X,Z]);
    if(version!==2)runner(c,d,X,spawn,hue);
    // The colored keys at the edge of each side mark the teams' starting lines.
    for(const z of sides){
      c.save();c.translate(spawn,z*(Z-.18));c.scale(1,-z);
      polygon(c,'#e8c17f',[0,1.76,-1.15,0,1.15,0]);
      polygon(c,hue,[0,1.43,-.87,.11,.87,.11]);
      polygon(c,'#eed7a5',[0,.99,-.27,.29,.27,.29]);c.restore();
    }
    c.scale(crestScale,crestScale);
    for(const r of [2.51,3.01,3.16])circle(c,0,0,r,'#292331b2',.111);
    for(const r of [2.54,3.06])circle(c,0,0,r,'#c89b67',.057);
    for(let j=-4;j<=4;j++){
      const a=j*Math.PI/9;
      c.save();c.rotate(a);
      polygon(c,hue+'af',[2.61,-.423,2.98,-.106,2.98,.106,2.61,.423,2.765,0]);c.restore();
    }
    for(let i=0;i<4;i++){
      const r=i%2?1.87:2.43;
      c.save();c.rotate(Math.PI*i/4);
      polygon(c,'#3a3032e5',[.45,-.45,r,0,.45,.45]);
      polygon(c,'#bc955d',[.55,-.36,r-.18,0,.55,0]);c.restore();
    }
    c.restore();
  }
  c.save();c.scale(crestScale,crestScale);
  circle(c,0,0,.97,'#272532');
  circle(c,0,0,.896,'#e4b974',.066);
  polygon(c,'#ebba74',[-.69,-.33,-.281,-.041,0,-.61,.26,-.041,.676,-.341,.507,.336,-.501,.336]);
  line(c,'#e7ac5c',.082,[-.49,.496,.49,.496]);
  c.restore();
  for(let i=0;i<54;i++){
    let x=(rand()*2-1)*(X+.5),z=(rand()<.5?1:-1)*(4.3+rand()*(Z-4.1));
    const path=[x,z],a=rand()*TAU;
    for(let j=0;j<9;j++){
      x+=Math.cos(a)*.35+rand()*.47-.235;z+=Math.sin(a)*.29+rand()*.41-.205;
      path.push(x,z);
    }
    line(c,'#282533bf',.061,path);
    line(c,'#26201ed4',.039,[path[6],path[7],path[6]+.42,path[7]-.18,path[6]+.53,path[7]-.59]);
  }
  const water=surface(512,512);
  water.fillStyle='#102e3c';water.fillRect(0,0,512,512);
  for(let i=0;i<1720;i++){
    const x=rand()*512,y=rand()*512;
    polygon(water,['#37869828','#56c2c523','#19425e52','#0a1f2d8f'][i%4],[x,y,x+6,y-2,x+7,y+6,x+4,y+12+rand()*24]);
  }
  return {layout,deck:c.canvas,river:water.canvas};
}

// Build the abutments, raised coping, flagpoles and fire bowls in
// one static mesh. Fighter geometry belongs to the shared battlefield cache.
function stonework({X,Z,deckX,deckZ,railLength,railCount,railWidth,hearths,flags}){
  const blocks=[],rand=noise(1931);
  const add=(...args)=>part(blocks,...args);
  const iron='#2d2730',brass='#d09241';
  for(const d of sides){
    add('box','#393746',0,-.915,d*(Z+.78),railLength+.17,1.838,.861);
    for(let i=0;i<railCount;i++){
      const x=(i-(railCount-1)*.5)*railWidth;
      add('box',i%2?'#61555a':'#726962',x,-.72,d*(Z+.912),railWidth-.03,1.621,.779);
      add('box','#363447',x,.098,d*(Z+.792),railWidth-.011,.132,1.112);
      add('box',i%2?'#867567':'#918074',x,.223,d*(Z+.792),railWidth-.027,.131,1.064);
      if(i%4===0)add('box','#625451',x,.326,d*(Z+.804),railWidth-.183,.143,.916);
    }
    const gate=d*(deckX+2.526),rows=Math.ceil(deckZ/2);
    for(let j=-rows;j<=rows;j++){
      add('box','#514948',gate,-.792,2*j,5.08,1.568,1.978);
      for(let n=0;n<4;n++)add('box',j%2?'#70635b':'#645854',d*(deckX+.567+n*1.126),-.117*n,2*j,1.067,.128,1.957);
    }
    add('box','#574249',gate,.024,0,4.96,.159,4.118);
    add('box',d<0?'#1f3562':'#6b2832',gate,.107,0,4.96,.071,3.772);
    for(const i of sides)add('box',brass,gate,.152,1.679*i,4.96,.026,.061);
    for(let j=0;j<4;j++)add('box',brass,gate,.152,0,.101,.027,2.574,0,j*Math.PI/4);
    add('drum','#5b3a30',gate,.183,0,1.37,.08,1.37);
    add('drum',brass,gate,.225,0,1.071,.08,1.071);
    for(let j=0;j<128;j++){
      const x=(rand()*2-1)*(X+.5),r=.055+rand()*.179;
      add('rock',j%2?'#483d3f':'#8d7766',x,.037,(Z-.01+rand()*.433)*d,r*1.54,r,r,0,rand()*TAU);
    }
    for(let j=-8;j<=8;j++){
      const z=j*2.61;
      add('rock','#233844',d*(deckX+7+rand()*3),-1.04,z,4+rand()*5,1+rand()*4,4+rand()*3,.143,rand()*TAU);
    }
  }
  for(const {x,z} of hearths){
    add('box','#392f32',x,-.128,z,1.19,1.479,1.292);
    add('box','#907469',x,.596,z,1.263,.243,1.313);
    add('drum',iron,x,.789,z,.557,.319,.568);
    add('taper',iron,x,1,z,1.08,.448,1.08,0,0,Math.PI);
    add('cylinder',brass,x,1.195,z,1.074,.069,1.074);
    add('rock','#ff8624',x,1.232,z,.884,.141,.853);
  }
  for(const {x,z,side} of flags){
    add('drum','#514046',x,.469,z,.742,.59,.742);
    add('cylinder',iron,x,1.998,z,.184,3.541,.184);
    const yaw=-.68;
    add('cylinder',brass,x,3.437,z,.125,2.226,.124,0,yaw,Math.PI/2);
    add('cone',brass,x,4.038,z,.411,.998,.437);
    const cloth=side<0?'#1e58b4':'#ac2038';
    add('sash',brass,x,2.328,z,1.888,2.474,.146,0,yaw);
    add('sash',cloth,x-.028,2.391,z+.034,1.716,2.374,.176,0,yaw);
    add('leaf','#ffda82',x-.106,2.346,z+.137,1.409,1.457,.083,0,yaw);
    add('leaf',cloth,x-.149,2.346,z+.192,.849,.851,.089,0,yaw);
  }
  return bake(blocks);
}

// Both renderers draw the same three levels of damage. The octagonal
// plinth is just under the physical diameter of the pillar.
export const stoneStage=p=>!p.hp?0:p.hp<PILLAR_HP*.55?1:2;
export function terrainMesh(stage,material){
  const blocks=[],add=(...args)=>part(blocks,...args);
  const drum=(y,h,r,color)=>add('drum',color,0,y,0,r,h,r);
  const basalt='#343446',edge='#a37641',gold='#e8ba65',slate='#736a75';
  if(stage==='vent'){
    drum(.035,.05,4.1,basalt);drum(.076,.05,3.95,edge);drum(.112,.05,3.54,'#231929');
    for(let i=-4;i<=4;i++){
      const x=i*.375,z=Math.sqrt(1.68**2-x*x)*2;
      add('box','#573b34',x,.146,0,.195,.087,z);
      add('box','#bc8154',x,.204,0,.084,.04,z);
    }
    for(let i=0;i<8;i++){
      const a=TAU*i/8;
      add('drum',gold,Math.cos(a)*1.84,.12,Math.sin(a)*1.84,.16,.09,.16);
    }
  }else{
    drum(.118,.215,2.26,basalt);
    if(stage===0){
      for(let i=0;i<11;i++){
        const a=i*2.41,r=.25+i*.097;
        add('rock',i%3?slate:basalt,Math.cos(a)*r,.19,Math.sin(a)*r,.47,.21+i%4*.12,.84,.1,a,.24);
      }
    }else{
      drum(.227,.09,2.19,edge);drum(.386,.26,1.97,slate);drum(.552,.12,1.89,basalt);
      drum(.636,.089,1.88,gold);
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,r=.718,x=Math.sin(a)*r,z=Math.cos(a)*r;
        const h=stage===2?1.12:.59+(i*17%7)*.079;
        add('box',i%2?'#626077':'#807788',x,.64+h/2,z,.563,h,.202,0,a);
        if(i%2===0)add('box',edge,x*1.16,.972,z*1.16,.202,.264,.096,0,a,.785);
        if(stage===1&&i%2)add('box','#e8934c',x*.9,.65+h*.8,z*.9,.041,.424,.042,0,a,-.32);
      }
      drum(.994,.85,1.45,basalt);
      if(stage===2){
        drum(1.82,.18,1.82,basalt);drum(1.956,.116,2.04,edge);
        drum(2.098,.178,2,slate);drum(2.211,.073,1.76,gold);drum(2.299,.106,1.52,basalt);
        add('spire','#4b9ea7',0,2.656,0,.94,.66,.94);
        add('spire','#b9fff4',0,2.805,0,.567,.486,.567);
      }
    }
  }
  return new THREE.Mesh(bake(blocks),material);
}
export function webglBridge(canvas,gl,art,compact){
  const {deckX,deckZ}=art.layout;
  const renderer=new THREE.WebGLRenderer({canvas,context:gl,antialias:true,alpha:false});
  const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,250);
  const owned=new Set(),own=asset=>{owned.add(asset);return asset;};
  function texture(image){
    const t=own(new THREE.CanvasTexture(image));t.colorSpace=THREE.SRGBColorSpace;return t;
  }
  const water=texture(art.river);
  water.wrapS=water.wrapT=THREE.RepeatWrapping;water.repeat.set(12,12);
  function floor(tex,w,h,y){
    const mat=own(new THREE.MeshBasicMaterial({map:tex}));
    const mesh=new THREE.Mesh(own(new THREE.PlaneGeometry(w,h)),mat);
    mesh.rotation.x=-Math.PI/2;mesh.position.y=y;scene.add(mesh);
  }
  floor(water,256,256,-1.64);floor(texture(art.deck),2*deckX,2*deckZ,0);
  const piers=new THREE.Mesh(own(stonework(art.layout)),own(new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true})));
  scene.add(piers);
  const sun=new THREE.DirectionalLight('#ffe8c1',2.15);
  sun.position.set(-10,17,11);
  const rim=new THREE.DirectionalLight('#82bcff',1.55);
  rim.position.set(4,3,-10);
  scene.add(sun,rim,new THREE.HemisphereLight('#eff6ff','#826962',1.69));
  const actors=new Map();
  const shadow=surface(96,96);light(shadow,48,48,48,'#090512eb');
  const blob=own(new THREE.MeshBasicMaterial({map:texture(shadow.canvas),transparent:true,depthWrite:false}));
  const plane=own(new THREE.PlaneGeometry(2.93,2.38));
  const ring=own(new THREE.RingGeometry(.916,.993,36));
  const materials=standards.map(color=>own(new THREE.MeshBasicMaterial({color})));
  const terrain=[],models=new Map();
  function obstacles(cover){
    for(const mesh of terrain)mesh.visible=!!cover;
    if(!cover)return;
    for(const [j,p] of [...cover,...VENTS].entries()){
      const stage=p.hp===undefined?'vent':stoneStage(p);
      if(!models.has(stage)){
        const mesh=terrainMesh(stage,piers.material);
        models.set(stage,own(mesh.geometry));
      }
      let item=terrain[j];
      if(!item){
        item=terrain[j]=new THREE.Mesh(models.get(stage),piers.material);
        scene.add(item);
      }
      item.geometry=models.get(stage);item.position.set(p.x,0,p.z);
    }
  }
  function addActor(f){
    const side=Number(f.team==='enemy');
    const root=createUnitModel(f.unitId,f.team,compact);
    root.userData.phase=.9*f.seat;
    equip(root,{heroStage:f.heroStage||1});
    const group=new THREE.Group(),shade=new THREE.Mesh(plane,blob),band=new THREE.Mesh(ring,materials[side]);
    shade.rotation.x=band.rotation.x=-Math.PI/2;shade.position.y=.025;band.position.y=.045;
    group.add(shade,band,root);scene.add(group);
    const value={group,root,band};actors.set(f.seat,value);return value;
  }
  return {
    draw(v,poses,time,reduced,cover){
      const {width,height,cx,cy,scale,sin,cos}=v;
      camera.left=-cx/scale;camera.right=(width-cx)/scale;
      camera.top=cy/scale;camera.bottom=(cy-height)/scale;
      camera.position.set(v.portrait?-100*cos:0,100*sin,v.portrait?0:100*cos);camera.lookAt(0,0,0);camera.updateProjectionMatrix();
      water.offset.y=time*.058;
      obstacles(cover);
      for(const p of poses){
        const {f,motion}=p,{root,group,band}=actors.get(f.seat)||addActor(f);
        group.visible=motion.death<1;
        if(!group.visible)continue;
        group.position.set(p.x,0,p.z);
        band.visible=f.hp>0;band.scale.setScalar(f.seat===0?1.038:.878);
        root.rotation.y=p.heading;
        animateUnit(root,{motion,stunTime:f.stun},time,reduced);
        root.scale.multiplyScalar(p.size);
      }
      renderer.render(scene,camera);
    },
    resize(w,h){renderer.setSize(w,h,false);},
    dispose(){
      scene.clear();actors.clear();models.clear();terrain.length=0;
      for(const asset of owned)asset.dispose();
      renderer.dispose();renderer.forceContextLoss();
    }
  };
}
