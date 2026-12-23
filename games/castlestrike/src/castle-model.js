import * as THREE from '../vendor/three.module.js';
import { part, bake } from './model-parts.js';
import { figureMaterial } from './unit-finish.js';

const material=figureMaterial(), templates=new Map();
const gold='#e6a93f', brass='#a66932', iron='#292332', recess='#130f1b', fire='#ffb42c', flame='#fff1a0';
const sides=[-1,1], quarter=Math.PI/4;
const west={stone:'#b3a58c',cap:'#ebd6ae',shade:'#70697a',base:'#50485a',roof:'#245ec2',tile:'#438af2',eave:'#102956',gem:'#67edff'};
const east={stone:'#786877',cap:'#b09b94',shade:'#453a51',base:'#32293b',roof:'#b52137',tile:'#f24c36',eave:'#550f23',gem:'#ff681b'};

function build(c,small,damage){
  const p=[],red=c===east;
  const {stone,cap,shade,base,roof,tile,eave,gem}=c;
  const box=(...args)=>part(p,'box',...args);
  const round=(color,x,y,z,w,h)=>part(p,'drum',color,x,y,z,w,h,w);
  const jewel=(color,x,y,z,w,h=w)=>part(p,'rock',color,x,y,z,w,h,w);

  function banner(x,y,z,w){
    part(p,'sash',gold,x,y,z,w,1.32*w,.08);
    part(p,'sash',roof,x,y+.024,z+.045,.88*w,1.21*w,.055);
    part(p,red?'bolt':'leaf',red?flame:gold,x,y-.05,z+.09,.63*w,.77*w,.055);
    box(brass,x,y+.52*w,z,w*1.2,.115,.18);
  }

  // Assemble a shattered parapet from the same stone, tile and trim as the
  // original tower. Stable gaps keep the silhouette fixed across a reload.
  function breach(x,y,z,r){
    round(iron,x,y,z,r*1.96,.14);
    for(let k=0;k<16;k++){
      const a=k*quarter*.5,h=r*(.16+.48*Math.sin(k*4.6+z)**2);
      const dx=Math.sin(a),dz=Math.cos(a);
      if(k<2||k===13)continue;
      box(k%3?shade:stone,x+dx*r*.82,y+h*.33,z+dz*r*.82,r*.37,h,r*.39,dx*.27,a,dz*.3);
      if(k%3===0)jewel(k===6?fire:eave,x+dx*r*.42,y+.1,z+dz*r*.42,r*.45,r*.3);
    }
  }
  function turret(x,z,y,r,broken=0){
    // The bottom and crown overhang the shaft. Align the flats with the windows.
    const diameter=2*r,face=r*Math.cos(Math.PI/8);
    round(base,x,.23,z,diameter*1.38,.46);
    round(shade,x,.61,z,diameter*1.21,.43);
    round(cap,x,.84,z,diameter*1.14,.13);
    if(broken===2){
      round(shade,x,1.48,z,diameter,1.17);
      breach(x,2.04,z,r);
      return 2.04;
    }
    round(stone,x,(y+.9)/2,z,diameter,y-.88);
    for(let k=0;k<8;k++){
      const a=k*quarter,dx=Math.sin(a),dz=Math.cos(a);
      function detail(color,h,d,w,height,depth){
        box(color,x+dx*(face+d),h,z+dz*(face+d),w,height,depth,0,a);
      }
      detail(k%2?shade:stone,1.05,.035,.4,.98,.31);
      detail(cap,1.53,.035,.42,.14,.37);
      detail(recess,y-.76,0,.33,.94,.09);
      detail(fire,y-.76,.052,.145,.61,.046);
      detail(cap,y-1.26,.03,.5,.1,.22);
    }
    for(const h of [1.68,y-1.5,y-.24])round(shade,x,h,z,diameter+.045,.085);
    if(!broken)banner(x,2.39,z+face+.065,.92*r);
    else {
      for(let k=0;k<5;k++)box(recess,x+(k%2?.06:0),1.94+k*.34,z+face+.017,.079,.44,.042,0,0,k%2?.42:-.39);
      breach(x,y,z,r);
      return y;
    }
    round(base,x,y,z,diameter*1.15,.36);
    round(cap,x,y+.19,z,diameter*1.26,.18);
    round(brass,x,y+.35,z,diameter*1.22,.15);
    round(eave,x,y+.51,z,diameter*1.33,.21);
    if(red){
      // A crenellated iron crown surrounding a ruby beacon.
      for(let k=0;k<8;k++){
        const a=k*quarter,dx=Math.sin(a)*r,dz=Math.cos(a)*r;
        box(k%2?stone:shade,x+dx,y+.81,z+dz,.55*r,.59,.46,0,a);
        box(brass,x+dx,y+1.13,z+dz,.59*r,.13,.49,0,a);
        if(k%2)part(p,'cone',gold,x+dx,y+1.48,z+dz,.38,.79,.38);
      }
      round(iron,x,y+.75,z,diameter*.76,.32);
      round(roof,x,y+.97,z,diameter*.68,.24);
      jewel(tile,x,y+1.31,z,1.35*r,1.49);
      jewel(gem,x,y+1.65,z,.79*r,1.18);
      return y+2.12;
    }
    for(let k=0;k<3;k++){
      const w=(2.89-.77*k)*r,h=y+.61+k*.57*r;
      round(k?eave:gold,x,h,z,w,.085);
      const rise=[1.72,1.38,1.32][k]*r;
      part(p,'spire',k===1?tile:roof,x,h+rise/2,z,w,rise,w);
    }
    const peak=y+.61+2.46*r;
    round(gold,x,peak-.18,z,.28,.41);
    jewel(gold,x,peak+.07,z,.39,.48);
    return peak;
  }

  function gate(){
    // Recess the entry into a projecting gatehouse on the camera-facing wall.
    box(stone,0,2.35,3.64,4.39,3.98,1.69);
    box(base,0,4.26,3.64,4.7,.29,1.99);
    box(cap,0,4.48,3.64,4.84,.19,2.14);
    for(let i=-2;i<=2;i++){
      box(stone,i*.98,4.84,4.32,.55,.56,.62);
      box(cap,i*.98,5.13,4.32,.66,.13,.73);
    }
    part(p,'arch',base,0,2.04,4.51,3.12,3.66,.23);
    part(p,'arch',cap,0,2,4.59,2.86,3.5,.25);
    part(p,'arch',recess,0,1.86,4.71,2.26,3.18,.21);
    for(let i=-3;i<=3;i++){
      if(damage===2&&Math.abs(i)<3)continue;
      const h=2.86-.056*i*i;
      box(i%2?'#663325':'#49242a',i*.284,.37+h/2,4.835,.263,h,.1);
    }
    for(const y of [.84,1.94,2.43]){
      if(damage===2)continue;
      box(iron,0,y,4.93,2.06,.15,.11);
      for(const d of sides)jewel(brass,d*.78,y,5,.132);
    }
    if(damage!==2)box(iron,0,1.74,4.92,.069,2.85,.07);
    else for(const d of sides)box('#613721',d*.64,.63,4.95,.35,1.66,.18,.32,0,-d*.68);
    for(const d of sides){
      if(damage!==2)part(p,'torus',gold,d*.25,1.52,4.97,.24,.26,.33);
      for(let k=0;k<5;k++)box(k%2?cap:stone,d*1.82,.76+k*.695,4.61,.53,.661,.52);
      box(iron,d*1.82,2.58,4.94,.29,.85,.32);
      box(gold,d*1.82,2.77,5.01,.43,.2,.45);
      jewel(fire,d*1.82,3.15,5.02,.52,.84);
      jewel(flame,d*1.82,3.06,5.17,.33,.55);
    }
    part(p,'shield',gold,0,4.09,4.93,1.22,1.11,.19);
    part(p,'shield',roof,0,4.09,5.05,1,.93,.12);
    jewel(gem,0,4.08,5.18,.48,.76);
    for(let k=0;k<3;k++)box(k===1?stone:shade,0,.13+k*.126,5.28-k*.25,3.34-.21*k,.22,.56);
  }

  function keep(){
    box(base,0,.22,0,9.52,.46,10.15);
    box(shade,0,.54,0,9.19,.31,9.77);
    box(stone,0,3.72,-.61,5.61,6.42,5.69);
    for(const d of sides){
      box(shade,3.38*d,2.02,0,1.27,3.1,7.06);
      box(cap,3.38*d,3.61,0,1.61,.22,7.23);
      for(let i=-2;i<=2;i++)box(stone,d*3.83,4.02,i*1.01,.64,.71,.55);
      banner(2.09*d,5.75,2.29,1.01);
      for(let k=0;k<5;k++)box(k%2?stone:cap,d*2.61,4.04+.58*k,2.16,.47,.54,.5);
      for(const i of [0,1]){
        const x=d*(.43+i*.68);
        part(p,'arch',base,x,5.92,2.27,.58,1.43,.16);
        part(p,'arch',fire,x,5.92,2.37,.32,1.11,.065);
        box(iron,x,5.94,2.42,.39,.09,.052);
      }
    }
    for(const y of [4.95,6.81,7.17])box(y===6.81?base:cap,0,y,-.61,5.99,.25,6.12);
    // Broad, stepped hip roof below a lantern tower.
    for(let i=0;i<3;i++){
      const w=9.32-1.93*i;
      const h=7.38+i*.54;
      box(i?eave:gold,0,h,-.61,w*.707,.12,w*.707);
      part(p,'pyramid',i===1?tile:roof,0,h+w*.116,-.61,w,w*.232,w,0,quarter);
    }
    for(const d of sides){
      const x=d*1.53;
      box(eave,x,8.02,1.62,1.05,.94,1.04);
      part(p,'arch',gold,x,8.04,2.16,.63,.89,.105);
      part(p,'arch',iron,x,8.04,2.23,.49,.77,.08);
      part(p,'arch',fire,x,8.04,2.29,.24,.55,.058);
      part(p,'pyramid',eave,x,8.79,1.67,1.96,.81,1.96,0,quarter);
      jewel(gold,x,9.19,1.67,.19,.35);
    }
    round(base,0,9.27,-.61,3.22,.32);
    round(stone,0,9.87,-.61,2.75,1.05);
    for(let k=0;k<8;k++){
      const a=k*quarter;
      for(const [color,r,w,h] of [[iron,1.27,.66,1.01],[fire,1.34,.31,.69]]){
        box(color,Math.sin(a)*r,9.88,-.61+Math.cos(a)*r,w,h,.1,0,a);
      }
    }
    round(gold,0,10.41,-.61,3.04,.14);
    round(eave,0,10.56,-.61,3.45,.18);
    if(red){
      for(const d of sides)for(const f of sides){
        box(base,d*1.04,10.89,-.61+f*1.04,.59,.91,.59);
        part(p,'pyramid',gold,d*1.04,11.93,-.61+f*1.04,.82,1.23,.82,0,quarter);
      }
      jewel(tile,0,11.1,-.61,2.76,2.65);
      jewel(gem,0,11.65,-.61,1.61,2.32);
    }else{
      part(p,'spire',roof,0,11.64,-.61,3.84,2.04,3.84);
      round(gold,0,11.66,-.61,2.18,.09);
      part(p,'spire',tile,0,12.56,-.61,2.23,1.77,2.23);
    }
    gate();
  }

  const flags=[];
  if(damage===3){
    // The foundation and burnt timbers remain after the walls fall.
    if(small){
      round(base,0,.16,0,2.79,.32);
      breach(0,.31,0,1.19);
    }else{
      box(base,0,.18,0,9.52,.36,10.15);
      for(const d of sides)for(const e of sides)breach(d*3.34,.49,e*3.33,1.38);
      for(const d of sides)box(shade,d*1.8,1,4.56,1.01,1.88,.83,0,0,d*.21);
    }
    const radius=small?2.23:6.16;
    for(let i=0;i<(small?39:113);i++){
      const a=i*2.4,d=Math.sqrt((i*.41421)%1),w=(small?.57:1.48)*(.45+.56*Math.cos(i)**2);
      const x=Math.sin(a)*d*radius,z=Math.cos(a)*d*radius;
      const h=(1-d)**2*(small?.49:1.32)+.2;
      box([shade,base,stone,iron,eave,shade,roof][i%7],x,h,z,w,w*.73,w*1.19,i*.63,a,i*.43);
      if(i%9===0)box('#41271e',x,h+w*.3,z,w*2.16,w*.21,w*.26,0,a,-.28);
      if(i%6===0)jewel(i%12?fire:'#c54d18',x,h+w*.36,z,w*.42,w*.28);
    }
  }else if(small){
    flags.push([0,turret(0,0,4.06,1,damage)-.08,0,.62]);
  }else{
    keep();
    for(const d of sides){
      const exposed=d===(red?-1:1);
      turret(d*3.34,3.37,4.73,1.33,exposed?damage:0);
      const top=turret(d*3.34,-3.31,6.17,1.39,exposed&&damage===2?1:0);
      flags.push([d*3.34,top-.08,-3.31,.68]);
    }
    flags.push([0,red?12.58:13.23,-.61,1]);
  }
  const geometry=bake(p,({color})=>({
    metal:color===gold||color===brass?1:0,
    light:color===fire||color===flame||color===gem?1.45:0,
  }));
  return {geometry,flags};
}

const clothMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
function pennant(c){
  const group=new THREE.Group(),pole=[];
  part(pole,'cylinder',brass,0,1.25,0,.097,2.62,.097);
  part(pole,'rock',gold,0,2.67,0,.32,.54,.32);
  const mast=new THREE.Mesh(bake(pole),clothMaterial);
  group.add(mast);
  const g=new THREE.PlaneGeometry(2.19,1.18,12,6);
  g.translate(1.095,1.78,0);
  const pos=g.attributes.position,colors=[];
  for(let i=0;i<pos.count;i++){
    const x=i%13,y=Math.floor(i/13);
    const notch=Math.max(0,x-8)*.146*(1-Math.abs(y-3)/3);
    pos.setX(i,pos.getX(i)-notch);
    const trim=y===0||y===6||x===1||Math.abs(x-5)+Math.abs(y-3)<=1;
    colors.push(...new THREE.Color(trim?gold:c.tile).toArray());
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const flag=new THREE.Mesh(g,clothMaterial);
  group.add(flag);
  group.userData={flag,original:pos.array.slice()};
  return group;
}

function masonry(team,small,damage){
  const key=team+':'+small+':'+damage;
  if(!templates.has(key))templates.set(key,build(team==='player'?west:east,small,damage));
  return templates.get(key);
}

export const damageStage=({hp,maxHp})=>hp<=0?3:hp<=.25*maxHp?2:hp<=.6*maxHp?1:0;

export function makeCastle(team,small=false){
  const c=team==='player'?west:east;
  const {geometry,flags}=masonry(team,small,0);
  const root=new THREE.Group(),body=new THREE.Mesh(geometry,material);
  // The battlefield rotates structures down the lane. Keep heraldry facing the camera.
  body.rotation.y=team==='player'?-Math.PI/2:Math.PI/2;
  body.castShadow=body.receiveShadow=true;
  root.add(body);
  root.userData.flags=flags.map(([x,y,z,scale])=>{
    const flag=pennant(c);
    flag.position.set(x,y,z);
    flag.scale.setScalar(scale);
    body.add(flag);
    return flag;
  });
  Object.assign(root.userData,{team,small,height:flagHeight(flags)});
  return root;
}

const flagHeight=flags=>Math.max(...flags.map(([,y,z,s])=>y+3*s-z));

// Swap the one shared masonry mesh only at damage thresholds. During the
// final fall, one temporary shell rolls into the rubble under gravity. Its
// shadow is disabled so the sun's cached depth map need only update once.
export function showDamage(root,stage,time,animate){
  const data=root.userData,{small,team,flags}=data,body=root.children[0];
  const changed=data.stage!==stage;
  if(changed){
    if(stage===3&&data.stage!==undefined&&animate){
      const shell=new THREE.Mesh(body.geometry,material);
      if(data.detail?.parent===body)shell.add(new THREE.Mesh(data.detail.geometry,data.detail.material));
      body.add(shell);
      data.fall={shell,start:time};
    }
    const next=masonry(team,small,stage);
    body.geometry=next.geometry;
    for(const flag of flags)flag.visible=stage===0||(!small&&stage<3&&
      !(stage===2&&flag.position.x*(team==='player'?1:-1)>0));
    data.height=stage===3?0:small&&stage>0?(stage===1?4.85:2.93):flagHeight(next.flags);
    data.stage=stage;
  }
  if(data.fall){
    const {shell,start}=data.fall,t=(time-start)/(small?.62:.85);
    if(stage!==3||!animate||t>=1||t<0){
      body.remove(shell);
      delete data.fall;
    }else{
      const dir=team==='player'?-1:1;
      shell.position.set(dir*.52*t,-(small?8:15)*t*t,.18*t);
      shell.rotation.set(.21*t,.09*t,-dir*.31*t);
    }
  }
  return changed;
}
