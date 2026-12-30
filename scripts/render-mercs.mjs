// Paint the mercenary portraits from their battlefield models.
// PLAYWRIGHT_MODULE and BROWSER_EXECUTABLE work as in the browser tests.
//   node scripts/render-mercs.mjs [output.png] [full]
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('../games/castlestrike/',import.meta.url));
const [out='mercs.png',full]=process.argv.slice(2);
const page=`
import * as THREE from './vendor/three.module.js';
import { createUnitModel, animateUnit } from './src/unit-models.js';
import { MERCS } from './src/mercenaries.js';
const size=384,cols=4,ids=Object.keys(MERCS),full=${!!full};
const sheet=document.createElement('canvas');sheet.width=size*cols;sheet.height=size*3;
const c=sheet.getContext('2d');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1);renderer.setSize(size*2,size*2);
const back={reavers:['#4f7a68','#12211d'],ogres:['#a8683a','#24130f'],bears:['#6fa0b8','#101d2b'],trolls:['#7b8a34','#1c1430']};
ids.forEach((id,i)=>{
  const scene=new THREE.Scene(),root=createUnitModel(id,'player');
  scene.add(new THREE.HemisphereLight('#dbe8ff','#4c3a34',1.9));
  const sun=new THREE.DirectionalLight('#ffe2b0',3.1);sun.position.set(-4,6,6);scene.add(sun);
  const rim=new THREE.DirectionalLight('#7fb8ff',1.6);rim.position.set(5,3,-5);scene.add(rim);
  root.rotation.y=full?.5:.42;scene.add(root);root.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(root),h=root.getObjectByName('head')?.getWorldPosition(new THREE.Vector3())||box.getCenter(new THREE.Vector3());
  const cam=new THREE.PerspectiveCamera(26,1,.1,60);
  if(full){const m=box.getCenter(new THREE.Vector3());cam.position.set(m.x,m.y+1.4,m.z+9.4);cam.lookAt(m);}
  else{cam.position.set(h.x,h.y+.5,h.z+6.3);cam.lookAt(h.x+.1,h.y+.12,h.z);}
  renderer.render(scene,cam);
  const x=i%cols*size,y=Math.floor(i/cols)*size,[lit,deep]=back[MERCS[id].camp];
  const g=c.createRadialGradient(x+size*.5,y+size*.36,10,x+size*.5,y+size*.45,size*.72);
  g.addColorStop(0,lit);g.addColorStop(1,deep);
  c.fillStyle=g;c.fillRect(x,y,size,size);
  c.drawImage(renderer.domElement,x,y,size,size);
});
window.sheet=sheet.toDataURL('image/png');`;
const {outputFiles:[js]}=await build({stdin:{contents:page,resolveDir:root},bundle:true,format:'iife',write:false});
const {chromium}=(await import(process.env.PLAYWRIGHT_MODULE||'playwright')).default;
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const tab=await browser.newPage();
  tab.on('pageerror',e=>console.error(e.message));
  await tab.setContent('<body></body>');
  await tab.addScriptTag({content:js.text});
  await writeFile(out,Buffer.from((await tab.evaluate(()=>window.sheet)).split(',')[1],'base64'));
}finally{await browser.close();}
