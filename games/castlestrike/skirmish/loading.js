// A real task boundary lets the browser dispatch input and paint. Unlike
// requestAnimationFrame this also works with the simulation clock stopped.
export function yieldToBrowser(){
  return globalThis.scheduler?.yield?.()??new Promise(resolve=>setTimeout(resolve,0));
}

// The first WebGL context can synchronously start the graphics driver.
// Pay that cold-start cost in a disposable worker while the menu is open.
// A blocked worker or missing OffscreenCanvas leaves normal startup intact.
export function primeGraphics(){
  if(!globalThis.OffscreenCanvas||!globalThis.Worker)return;
  return new Promise(resolve=>{
    let worker,url,timer;
    const finish=()=>{
      clearTimeout(timer);
      worker?.terminate();
      if(url)URL.revokeObjectURL(url);
      resolve();
    };
    try{
      const source="new OffscreenCanvas(1,1).getContext('webgl2',{powerPreference:'high-performance'});postMessage(1)";
      url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
      worker=new Worker(url);
      worker.onmessage=finish;
      worker.onerror=e=>{e.preventDefault();finish();};
      timer=setTimeout(finish,2500);
    }catch{finish();}
  });
}

// Generators keep the synchronous and progressive paths in the same order.
// Only check the time between small pieces of work, not on every paint stroke.
export async function inSlices(steps,current=()=>true){
  let until=performance.now()+5;
  for(const _ of steps){
    if(performance.now()<until)continue;
    await yieldToBrowser();
    if(!current())return false;
    until=performance.now()+5;
  }
  return true;
}
