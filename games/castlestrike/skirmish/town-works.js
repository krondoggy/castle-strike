import * as THREE from '../vendor/three.module.js';
import { direction, estate, estates } from './board.js';
import { teamSize } from './lineup.js';
import { village, plots, workshops } from './homestead.js';
import { guilds } from './town-craft.js';
import { townHouses, townIndustry } from './frontier.js';
import { pavement, paving } from './town-ground.js';

// The model, its costs and its benefits change immediately. A short scaffold
// frames the finished building without hiding the gate, crew or its sign.
function scaffold(c,job,scale,high,lean){
  const t=job.age/job.life;
  const rise=Math.min(1,t*4),fade=Math.min(1,(1-t)*4);
  const wide=job.width/2,span=job.width*.19,top=high*(.52+.48*rise);
  const timber='#8d5228',cut='#dca35a';
  const beam=(x,y,u,v,w,paint)=>{
    c.beginPath();c.moveTo(x,-y);c.lineTo(u,-v);
    c.lineWidth=w+.12;c.strokeStyle='#372322';c.stroke();
    c.lineWidth=w;c.strokeStyle=paint;c.stroke();
  };
  c.globalAlpha=fade;
  const floors=job.width>10?3:2;
  const width=Math.max(.15,1.1/scale);
  for(const d of [-1,1]){
    const x=d*wide,inner=x-d*span;
    for(let i=0;i<floors;i++){
      const y=top*i/floors,h=top/floors;
      beam(i%2?x:inner,y,i%2?inner:x,y+h,width,timber);
      beam(x+d*.28,y+h,inner-d*.28,y+h,width*1.5,cut);
    }
    for(const post of [inner,x])beam(post,0,post,top+.38,width*1.3,timber);
    c.fillStyle='#f2c581';
    for(let i=1;i<=floors;i++)for(const post of [inner,x]){
      c.fillRect(post-width,-i*top/floors-width,width*2,width*2);
    }
    // Cloth banners mark a completed floor.
    if(t>.38){
      c.save();c.translate((inner+x)/2,-top);
      const length=Math.min(1,(t-.38)*6)*span;
      c.beginPath();c.moveTo(-span*.36,0);c.lineTo(span*.36,0);
      c.lineTo(span*.36,length*.8);c.lineTo(0,length);c.lineTo(-span*.36,length*.8);
      c.closePath();c.fillStyle=job.guild.roof;c.fill();
      c.strokeStyle=job.guild.trim;c.lineWidth=.1;c.stroke();c.restore();
    }
    if(lean)continue;
    for(let i=0;i<9;i++){
      const a=(t*3+i*.357+(d+1)*.25)%1;
      c.globalAlpha=(1-a)*.34*fade;
      c.fillStyle='#f6d18a';
      c.beginPath();c.arc(x-d*span*.6+Math.cos(i*7+a)*span*.7,-a*1.9,.21+a*.74,0,2*Math.PI);c.fill();
    }
    // Hammer sparks kick out from the raised plank, then arc down.
    const p=(t*5+d*.12+1)%1;
    c.globalAlpha=(1-p)*fade;c.fillStyle=job.guild.light;
    for(let j=0;j<6;j++){
      c.fillRect(inner+d*p*(.8+j*.43),-top-p*(2.1+Math.cos(j)*1.6)+p*p*3,.17,.17);
    }
    c.globalAlpha=fade;
  }
}

export class TownWorks {
  constructor(scene){
    this.scene=scene;
    this.materials=[];
    this.roads=[];
    this.previous=[];
    this.jobs=[];
  }
  road(i,level){
    if(!this.scene)return;
    let mesh=this.roads[i];
    if(level<2){
      if(mesh)mesh.visible=false;
      return;
    }
    if(!this.materials[level]){
      const map=new THREE.CanvasTexture(paving(level));
      map.colorSpace=THREE.SRGBColorSpace;
      this.materials[level]=new THREE.MeshStandardMaterial({
        color:'#dedbda',map,roughness:1,alphaTest:.4,
      });
    }
    if(!mesh){
      const {x,z,width,height}=pavement;
      this.geometry??=new THREE.PlaneGeometry(width,height);
      mesh=this.roads[i]=new THREE.Mesh(this.geometry,this.materials[level]);
      mesh.position.set(direction(i)*(x+width/2),-.075,estates[i].z+z+height/2);
      mesh.rotation.x=-Math.PI/2;
      mesh.scale.x=direction(i);
      mesh.receiveShadow=true;
      this.scene.add(mesh);
    }
    mesh.visible=true;
    mesh.material=this.materials[level];
  }
  add(i,location,width,depth,height,life){
    const x=direction(i)*location.x,z=location.z+estates[i].z+depth;
    const guild=guilds[this.previous[i].faction];
    // Multiple ranks can be bought in one visit. Only the latest needs a frame.
    const prior=this.jobs.find(j=>j.x===x&&j.z===z);
    const job={x,z,width,height,guild,life,age:0,waiting:i===0,delay:0};
    if(prior)Object.assign(prior,job);
    else this.jobs.push(job);
  }
  construction(i,l,prev){
    if(l.keep>prev.keep){
      this.add(i,estate.hall,13.5,5.4,11+l.keep,3.2);
      if(prev.keep<2)this.add(i,estate.armory,7.6,3.4,7.6,2.7);
      if(l.keep>=3)this.add(i,estate.academy,7.6,3.4,8.3,2.7);
    }
    for(let j=prev.houses;j<townHouses(l);j++){
      const [dx,dz]=plots[j];
      this.add(i,{x:village.x+dx,z:village.z+dz},5.9,2.1,5,2.1);
    }
    for(const site of workshops){
      const rank=townIndustry(l,site.job);
      if(rank>prev[site.job])this.add(i,site,7.2,2.4,rank===3?9:6.5,2.45);
    }
  }
  update(field,s,dt){
    const {leaders,tick}=s.muster;
    const fresh=this.state!==s||tick<this.tick;
    this.state=s;this.tick=tick;
    if(fresh||field.reducedMotion)this.jobs.length=0;
    const size=teamSize(s);
    for(let i=0;i<estates.length;i++){
      const l=leaders[i],active=i%3<size;
      const level=active?l.keep:0;
      const prev=this.previous[i]??={};
      if(level!==prev.keep)this.road(i,level);
      if(active&&!fresh&&!field.reducedMotion&&prev.faction===l.faction)this.construction(i,l,prev);
      prev.faction=active?l.faction:null;
      prev.keep=level;prev.houses=townHouses(l);
      prev.gold=townIndustry(l,'gold');prev.lumber=townIndustry(l,'lumber');
    }
    if(!this.jobs.length)return;
    // A purchase inside a dialog should still be visible when it closes.
    const obscured=this.jobs.some(j=>j.waiting)&&globalThis.document?.querySelector?.('dialog.building[open]');
    for(let i=this.jobs.length-1;i>=0;i--){
      const j=this.jobs[i];
      const away=field.center&&Math.abs(field.center.x-j.x)>field.width*.5;
      if(j.waiting&&(obscured||away||field.viewWidth/field.width<2.5))j.delay+=dt;
      else{j.waiting=false;j.age+=dt;}
      if(j.age>=j.life||j.delay>15)this.jobs.splice(i,1);
    }
  }
  paint(field){
    if(!this.jobs.length)return;
    const scale=field.viewWidth/field.width;
    if(scale<2.5)return;
    const c=field.ink;
    for(const job of this.jobs){
      if(job.waiting)continue;
      const {x,z,height,width}=job;
      const foot=field.project(x,z);
      if(foot.x<-width*scale||foot.x>field.viewWidth+width*scale||foot.y<0||foot.y>field.viewHeight+height*scale)continue;
      c.save();c.translate(foot.x,foot.y);c.scale(scale,scale);
      scaffold(c,job,scale,(foot.y-field.project(x,z,height).y)/scale,field.quality==='low'||scale<5);
      c.restore();
    }
  }
  destroy(){
    for(const road of this.roads)road?.removeFromParent();
    this.geometry?.dispose();
    for(const mat of this.materials)if(mat){
      mat.map.dispose();mat.dispose();
    }
    this.state=null;
    this.jobs.length=0;
  }
}
