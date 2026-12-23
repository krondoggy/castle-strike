// A battle in the built game carries on while the real server process is
// stopped and started again, first with the same code and then with an update.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:'playwright');
const root=fileURLToPath(new URL('../../../',import.meta.url));
const dir=await mkdtemp(path.join(tmpdir(),'castle-restart-'));
// Work on a copy of the site, so the update can change it.
await cp(path.join(root,'dist/site'),path.join(dir,'dist/site'),{recursive:true});
await symlink(path.join(root,'scripts'),path.join(dir,'scripts'));
let server,port='0';
async function serve(){
  server=spawn(process.execPath,[path.join(root,'scripts/serve.mjs'),'--site'],{cwd:dir,stdio:['ignore','pipe','inherit'],
    env:{...process.env,ARENA_FILE:path.join(dir,'arena.json'),HOST:'127.0.0.1',PORT:port}});
  const [line]=await once(server.stdout,'data');
  port=/:(\d+)\//.exec(line)[1];
}
async function stop(){
  const closed=once(server,'exit');
  server.kill('SIGTERM');
  assert.deepEqual(await closed,[0,null]);
}
const errors=[];
let browser;
try{
  await serve();
  browser=await chromium.launch({
    headless:true,...(process.env.BROWSER_EXECUTABLE&&{executablePath:process.env.BROWSER_EXECUTABLE}),
    args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  const p=await browser.newPage({viewport:{width:1000,height:700},reducedMotion:'reduce'});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+port+'/games/castlestrike/skirmish/');
  await p.click('#mode-online');
  await p.fill('#commander-name','Amber');
  await p.click('#commander .gold');
  await p.waitForSelector('#lobby[open] #identity');
  await p.click('[data-panel="solo"]');
  await p.click('#solo-start');
  await p.click('#begin');
  await p.click('#pregame-start');
  const tick=()=>p.evaluate(()=>window.castleStrike?.game?.online?castleStrike.state.muster.tick:0);
  const past=n=>p.waitForFunction(n=>window.castleStrike?.game?.online&&castleStrike.state.muster.tick>n,n,{timeout:90000});
  await past(20);
  await p.evaluate(()=>{window.samePage=true;});
  const rival=await p.evaluate(()=>castleStrike.state.enemyFaction);

  await stop();
  await p.waitForSelector('#connection:not([hidden])');
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/reconnecting.png'});
  let before=await tick();
  await serve();
  await past(before+20);
  assert.ok(await p.isHidden('#connection'));
  assert.ok(await p.evaluate(()=>window.samePage));
  console.log('The open page kept playing after a restart.');

  await stop();
  const game=path.join(dir,'dist/site/games/castlestrike/skirmish'),page=path.join(game,'index.html');
  const html=await readFile(page,'utf8'),bundle=/war-\w+\.js/.exec(html)[0];
  await rename(path.join(game,bundle),path.join(game,'war-UPDATED.js'));
  await writeFile(page,html.replace(bundle,'war-UPDATED.js'));
  before=await tick();
  await serve();
  await p.waitForFunction(()=>!window.samePage&&/updated/.test(document.querySelector('#message')?.textContent),null,{timeout:90000});
  if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/updated.png'});
  await past(before+20);
  assert.equal(await p.evaluate(()=>castleStrike.state.enemyFaction),rival);
  assert.ok(await p.isHidden('#result'));
  console.log('The page loaded the update and the battle continued.');
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  // A stopping server still writes its battles.
  if(server?.exitCode===null&&server.kill('SIGKILL'))await once(server,'exit');
  await rm(dir,{recursive:true,force:true});
}
