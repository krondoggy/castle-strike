// Draw every unit once as a separate figure and once through the shared
// crowd draws, and compare the two pictures. Needs no build.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const root=fileURLToPath(new URL('../',import.meta.url));
const server=http.createServer(async(q,r)=>{
  if(q.url==='/'){r.setHeader('content-type','text/html');r.end('<!doctype html><title>Crowd</title>');return;}
  try{
    const body=await readFile(root+decodeURIComponent(q.url.slice(1)));
    r.setHeader('content-type','text/javascript');r.end(body);
  }catch{r.statusCode=404;r.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({
  headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{channel:'chrome'}),
  args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
try{
  const page=await browser.newPage({viewport:{width:400,height:300}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/favicon|404/.test(m.text()))errors.push(m.text());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const views=await page.evaluate(async()=>{
    const THREE=await import('/vendor/three.module.js');
    const {createUnitModel,animateUnit}=await import('/src/unit-models.js');
    const {CARDS}=await import('/skirmish/armies.js');
    const {equip}=await import('/skirmish/regalia.js');
    const {TroopBatches}=await import('/skirmish/troop-batches.js');
    const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
    renderer.setSize(1500,1000,false);renderer.shadowMap.enabled=true;
    const scene=new THREE.Scene(),rigs=new THREE.Group();
    scene.background=new THREE.Color('#677');
    const sun=new THREE.DirectionalLight('#ffd8a8',2.4);
    sun.position.set(-30,40,20);sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60});
    const wall=new THREE.Mesh(new THREE.BoxGeometry(3,14,50),new THREE.MeshLambertMaterial());
    wall.position.set(-6,0,0);wall.castShadow=true;
    scene.add(new THREE.HemisphereLight('#abd','#543',1.4),sun,wall,rigs);
    const camera=new THREE.OrthographicCamera(-39,39,26,-26,.1,300);
    camera.position.set(0,74,63);camera.lookAt(0,0,0);
    const gl=renderer.getContext(),size=1500*1000*4;
    const shot=()=>{
      renderer.render(scene,camera);
      const pixels=new Uint8Array(size);
      gl.readPixels(0,0,1500,1000,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    };
    const ids=Object.keys(CARDS),result=[];
    for(const [team,compact,rank,action] of [['player',false,1,'walk'],['enemy',true,2,'attack'],['player','distant',3,'attack'],['enemy',false,3,'dead']]){
      rigs.clear();
      ids.forEach((id,i)=>{
        const figure=createUnitModel(CARDS[id].model||id,team,compact);
        // The battlefield uses contact shadows under moving troops.
        for(const joint of figure.userData.joints)joint.castShadow=false;
        equip(figure,{rank,branch:rank===3?1+i%2:0,heroStage:CARDS[id].role==='hero'?rank:1});
        figure.position.set((i%13-6)*5.8,0,(Math.floor(i/13)-3)*8.4);
        figure.rotation.y=i;
        animateUnit(figure,{id:'u'+i,unitId:id,heading:i,attacks:i,hp:1,action,
          motion:{delta:.016,distance:.1,travel:i*.37,turn:.1,ready:.6,walk:+(action==='walk'),speed:2,spawn:1,
            attack:action==='attack'?(i%11)/11:Infinity,hit:i%3?0:.6,death:action==='dead'?(i%9)/12:0,attackIndex:i}},3+i*.1);
        rigs.add(figure);
      });
      scene.updateMatrixWorld(true);
      const plain=shot(),batches=new TroopBatches(scene,rigs);
      batches.sync();
      const crowd=shot(),draws=renderer.info.render.calls;
      batches.destroy();
      let different=0,figures=0;
      const ground=plain.slice(0,3);
      for(let i=0;i<size;i+=4){
        if(Math.abs(plain[i]-ground[0])+Math.abs(plain[i+1]-ground[1])>6)figures++;
        if(Math.max(Math.abs(plain[i]-crowd[i]),Math.abs(plain[i+1]-crowd[i+1]),Math.abs(plain[i+2]-crowd[i+2]))>6)different++;
      }
      result.push({team,rank,action,draws,figures,different,errors:gl.getError()});
    }
    return result;
  });
  for(const view of views){
    console.log(JSON.stringify(view));
    assert.equal(view.errors,0);
    assert.ok(view.figures>150000,'the figures fill the picture');
    assert.ok(view.different<view.figures*.001,'crowd and separate figures must match');
    assert.ok(view.draws<=95,'one draw per kind of soldier');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
