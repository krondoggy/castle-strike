import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../skirmish/armies.js';
import { LESSONS, SPECIALS } from '../skirmish/specials.js';
import { DEBRIS, LOOKS, CAST_LIFE, LESSON_LIFE, groundMarks, paintCast, paintWindup } from '../skirmish/ability-effects.js';
import { SHAPES } from '../skirmish/ability-shapes.js';
import { signatureBuffer } from '../skirmish/signatures.js';

const audio={createBuffer:(_,n)=>{const a=new Float32Array(n);return {getChannelData:()=>a};}};
// Record every number a painter sends to the canvas.
function recorder(){
  const calls=[],stack=[];
  const state={globalAlpha:1};
  const c=new Proxy(state,{
    get(s,key){
      if(key in s)return s[key];
      return (...args)=>{
        if(key==='save')stack.push({...s});
        if(key==='restore'){for(const k of Object.keys(s))delete s[k];Object.assign(s,stack.pop());}
        calls.push([key,...args.filter(a=>typeof a!=='object')]);
        return {addColorStop(){}};
      };
    },
    set(s,key,value){s[key]=value;calls.push([key,value]);return true;},
  });
  return {c,calls,stack};
}
const project=p=>({x:p.x*20,y:p.z*15-(p.y||0)*12});
const cast=(id,more={})=>({unitId:id,source:{x:0,z:0,y:1.2},targets:[{x:4,z:0,y:1.2},{x:5,z:2,y:1.2}],
  allies:[{x:0,z:0,y:1.2},{x:-1,z:1,y:1.2}],...more});

globalThis.Path2D??=class{constructor(path){this.path=path;}};

test('all 102 main abilities have a painter, and no two share a silhouette and material',()=>{
  const pairs=new Set(),drawn=new Set();
  for(const id of Object.keys(CARDS)){
    const look=LOOKS[id];
    assert.ok(look,id);
    assert.ok(SHAPES[look.e]&&DEBRIS[look.m],id);
    pairs.add(look.e+look.m);
    const frames=[];
    for(const compact of [false,true])for(const age of [0,.05,.2,.5,.9,CAST_LIFE-.01]){
      const {c,calls,stack}=recorder();
      paintCast(c,cast(id),age,18,project,false,compact);
      assert.equal(stack.length,0,id+' leaves the canvas saved');
      if(age===.2)assert.ok(calls.length>8,id);
      for(const [name,...args] of calls)for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),id+' '+name);
      if(!compact)frames.push(calls);
    }
    drawn.add(JSON.stringify(frames));
    const {c,calls}=recorder();
    paintWindup(c,id,.8,{x:0,z:0,y:1.2},{x:4,z:0,y:1.2},18,project);
    assert.ok(calls.length>4,id);
  }
  assert.equal(Object.keys(CARDS).length,102);
  assert.equal(pairs.size,102);
  assert.equal(drawn.size,102);
});

test('every follow-up paints its unit and has its own sound, and all ability sounds stay level',()=>{
  const heard=new Set();let count=0;
  const listen=(id,style,level)=>{
    const out=signatureBuffer(audio,id,style,level).getChannelData(0);
    let hash=0,power=0;
    for(const v of out){assert.ok(Math.abs(v)<.93,id);hash=(hash*31+Math.round(v*1e4))|0;power+=v*v;}
    const rms=Math.sqrt(power/out.length);
    assert.ok(rms>.05&&rms<.15,id+' '+rms);
    heard.add(hash);count++;
  };
  for(const id of Object.keys(CARDS))listen(id);
  for(const [id,list] of Object.entries(LESSONS))list.forEach(({style},i)=>{
    listen(id,style,i+1);
    const {c,calls}=recorder();
    paintCast(c,cast(id,{lesson:i+1,tier:i+1,style}),.2,18,project);
    assert.ok(calls.length>8,id+' '+style);
    const {c:late,calls:none}=recorder();
    paintCast(late,cast(id,{lesson:i+1,style}),LESSON_LIFE,18,project);
    assert.equal(none.length,0);
  });
  assert.equal(count,354);
  assert.equal(heard.size,count);
});

test('ground marks land where the cast did and never outstay the fight',()=>{
  for(const id of Object.keys(CARDS))for(const m of groundMarks(cast(id))){
    assert.ok(Number.isFinite(m.x+m.z+m.size),id);
    assert.ok(m.life<=8,'an ability mark must be expendable');
    assert.ok(m.tint===undefined||m.tint===SPECIALS[id].color);
  }
  assert.deepEqual(groundMarks(cast('mage')).map(m=>[m.type,m.x]),[['crater',4]]);
  assert.deepEqual(groundMarks({...cast('mage'),targets:[]}),[]);
});
