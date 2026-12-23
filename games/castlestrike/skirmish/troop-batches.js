import * as THREE from '../vendor/three.module.js';

const MIN_TROOPS=8, RETIRE_AFTER=600;
// Each joint matrix takes three texels, and a row holds whole matrices.
const JOINTS_PER_ROW=256, ROW=JOINTS_PER_ROW*3*4;

// Pose a merged figure in the vertex shader. Every vertex knows its joint and
// every soldier knows where its joints start in the shared pose texture.
function crowdMaterial(source,poses){
  const material=source.clone();
  material.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer);
    shader.uniforms.poses=poses;
    shader.vertexShader='uniform highp sampler2D poses; attribute float joint; attribute float pose;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        int slot=int(pose+joint+.5);
        ivec2 texel=ivec2(slot%${JOINTS_PER_ROW}*3,slot/${JOINTS_PER_ROW});
        mat4 bone=transpose(mat4(texelFetch(poses,texel,0),texelFetch(poses,texel+ivec2(1,0),0),
          texelFetch(poses,texel+ivec2(2,0),0),vec4(0.,0.,0.,1.)));
        mat3 turn=mat3(bone);
        objectNormal=turn*(objectNormal/max(vec3(dot(turn[0],turn[0]),dot(turn[1],turn[1]),dot(turn[2],turn[2])),vec3(1e-9)));`)
      .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed=(bone*vec4(transformed,1.)).xyz;');
  };
  material.customProgramCacheKey=()=>'crowd:'+source.customProgramCacheKey();
  return material;
}

// Join the parts of one figure. A mirrored wing is reflected here instead, so
// the whole figure keeps a single winding order.
function merge(nodes,mirrored,capacity){
  let count=0;
  for(const {geometry} of nodes)count+=geometry.attributes.position.count;
  const merged=new THREE.InstancedBufferGeometry(),joint=new Float32Array(count);
  for(const name of ['position','normal','color','finish']){
    const size=nodes[0].geometry.attributes[name]?.itemSize;
    if(!size)continue;
    const data=new Float32Array(count*size);
    let at=0;
    nodes.forEach(({geometry},i)=>{
      const {array,count:n}=geometry.attributes[name];
      data.set(array,at*size);
      if(mirrored[i]){
        for(let v=at;v<at+n;v++){
          // Swap the last two corners of each triangle.
          const from=v%3===at%3?v:v%3===(at+1)%3?v+1:v-1;
          for(let k=0;k<size;k++)data[v*size+k]=array[(from-at)*size+k];
          if(name==='position'||name==='normal')data[v*size]*=-1;
        }
      }
      if(name==='position')joint.fill(i,at,at+n);
      at+=n;
    });
    merged.setAttribute(name,new THREE.BufferAttribute(data,size));
  }
  merged.setAttribute('joint',new THREE.BufferAttribute(joint,1));
  merged.setAttribute('pose',new THREE.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
  merged.instanceCount=0;
  return merged;
}

// Soldiers of one model, team, rank and detail level share a single draw.
// Keep every soldier's own animated skeleton for picking and footsteps, and
// send only its joint matrices to the graphics card.
export class TroopBatches {
  constructor(scene,unitGroup,capacity=1024){
    this.scene=scene;
    this.rigs=unitGroup;
    this.capacity=capacity;
    this.draws=new THREE.Group();
    this.batches=new Map();
    this.known=new WeakMap();
    this.materials=new Map();
    this.poses={value:null};
    this.nodes=[];this.shown=[];
  }

  // List the meshes of a figure in a fixed order, hidden ones included.
  collect(node,visible){
    visible&&=node.visible;
    if(node.isMesh&&node.geometry.attributes.position.count){
      this.nodes.push(node);
      this.shown.push(visible);
    }
    for(const child of node.children)this.collect(child,visible);
  }

  // One soldier drawn both ways, to compile their shaders before a battle.
  sample(root){
    this.nodes.length=this.shown.length=0;
    this.collect(root,true);
    const {mesh}=this.batchFor(root);
    this.nodes.length=this.shown.length=0;
    this.reserve(1);
    return mesh;
  }

  batchFor(root){
    const {nodes}=this;
    let batch=this.known.get(root);
    if(batch&&!batch.retired&&batch.parts.length===nodes.length){
      let same=true;
      for(let i=0;same&&i<nodes.length;i++)same=batch.parts[i]===nodes[i].geometry;
      if(same)return batch;
    }
    const source=nodes[0].material;
    let key=String(source.id);
    for(const node of nodes)key+=','+node.geometry.id;
    batch=this.batches.get(key);
    if(!batch){
      const mirrored=nodes.map(node=>{
        let sign=1;
        for(let n=node;n&&n!==this.rigs;n=n.parent)sign*=Math.sign(n.scale.x*n.scale.y*n.scale.z)||1;
        return sign<0;
      });
      if(!this.materials.has(source))this.materials.set(source,crowdMaterial(source,this.poses));
      const mesh=new THREE.Mesh(merge(nodes,mirrored,this.capacity),this.materials.get(source));
      mesh.receiveShadow=nodes[0].receiveShadow;
      mesh.castShadow=nodes[0].castShadow;
      // WarField already culls troops against the camera.
      mesh.frustumCulled=false;
      batch={parts:nodes.map(n=>n.geometry),mirrored,mesh,count:0,idle:0,retired:false};
      this.batches.set(key,batch);
      this.draws.add(mesh);
    }
    this.known.set(root,batch);
    return batch;
  }

  reserve(joints){
    const rows=Math.ceil(joints/JOINTS_PER_ROW),old=this.poses.value;
    if(old&&old.image.height>=rows)return old.image.data;
    old?.dispose();
    const height=Math.max(16,THREE.MathUtils.ceilPowerOfTwo(rows)),data=new Float32Array(ROW*height);
    if(old)data.set(old.image.data);
    this.poses.value=new THREE.DataTexture(data,JOINTS_PER_ROW*3,height,THREE.RGBAFormat,THREE.FloatType);
    return data;
  }

  // Write one soldier into the next free stretch of the pose texture.
  pose(batch,start){
    const {nodes,shown}=this,data=this.reserve(start+nodes.length);
    for(let i=0,k=start*12;i<nodes.length;i++,k+=12){
      if(!shown[i]){data.fill(0,k,k+12);continue;}
      const m=nodes[i].matrixWorld.elements,flip=batch.mirrored[i]?-1:1;
      data[k]=m[0]*flip;data[k+1]=m[4];data[k+2]=m[8];data[k+3]=m[12];
      data[k+4]=m[1]*flip;data[k+5]=m[5];data[k+6]=m[9];data[k+7]=m[13];
      data[k+8]=m[2]*flip;data[k+9]=m[6];data[k+10]=m[10];data[k+11]=m[14];
    }
    const slots=batch.mesh.geometry.attributes.pose,index=batch.count++;
    if(slots.array[index]!==start){
      slots.array[index]=start;
      batch.moved=true;
    }
  }

  sync(){
    let visible=0;
    for(const root of this.rigs.children)if(root.visible&&++visible===MIN_TROOPS)break;
    for(const batch of this.batches.values())batch.count=0;
    if(visible>=MIN_TROOPS){
      // Detach the source hierarchy so Three won't update every joint twice.
      // It stays intact for raycasts against the original unitGroup.children.
      if(!this.draws.parent){
        this.scene.remove(this.rigs);
        this.scene.add(this.draws);
      }
      this.rigs.updateMatrixWorld();
      let start=0;
      for(const root of this.rigs.children){
        if(!root.visible)continue;
        this.nodes.length=this.shown.length=0;
        this.collect(root,true);
        if(!this.nodes.length)continue;
        const batch=this.batchFor(root);
        if(batch.count>=this.capacity)continue;
        this.pose(batch,start);
        start+=this.nodes.length;
      }
      this.nodes.length=this.shown.length=0; // never keep a soldier or match alive
      if(start)this.poses.value.needsUpdate=true;
    }else if(this.draws.parent){
      this.scene.remove(this.draws);
      this.scene.add(this.rigs);
    }
    for(const [key,batch] of this.batches){
      const {mesh,count}=batch;
      mesh.visible=count>0;
      mesh.geometry.instanceCount=count;
      if(count){
        batch.idle=0;
        if(batch.moved){
          const slots=mesh.geometry.attributes.pose;
          slots.clearUpdateRanges();
          slots.addUpdateRange(0,count);
          slots.needsUpdate=true;
          batch.moved=false;
        }
      }else if(++batch.idle>RETIRE_AFTER)this.retire(key,batch); // reuse across pans and zooms first
    }
  }

  retire(key,batch){
    batch.retired=true;
    this.draws.remove(batch.mesh);
    batch.mesh.geometry.dispose();
    this.batches.delete(key);
  }

  destroy(){
    if(this.draws.parent){
      this.scene.remove(this.draws);
      this.scene.add(this.rigs);
    }
    for(const [key,batch] of this.batches)this.retire(key,batch);
    for(const material of this.materials.values())material.dispose();
    this.materials.clear();
    this.poses.value?.dispose();
    this.poses.value=null;
  }
}
