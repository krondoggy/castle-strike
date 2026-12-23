// Paint once, then use the same inlaid war table in both renderers.
export function* paintTable(canvas){
  const s=canvas.width=canvas.height=1024,c=canvas.getContext('2d',{willReadFrequently:true});
  let seed=973;
  const roll=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const dye=c.createRadialGradient(478,410,42,536,505,695);
  dye.addColorStop(0,'#345353');dye.addColorStop(.65,'#233e41');dye.addColorStop(1,'#10272c');
  c.fillStyle=dye;c.fillRect(0,0,s,s);
  // Uneven pigment and fine crosshatching in the painted leather.
  for(let i=0;i<4100;i++){
    if(i%256===0)yield;
    const x=roll()*s,y=roll()*s;
    c.fillStyle=i%2?'#8d987513':'#00132014';
    c.beginPath();c.ellipse(x,y,roll()*31,roll()*9,roll()*3,0,2*Math.PI);c.fill();
  }
  for(let i=0;i<55000;i++){
    if(i%1024===0)yield;
    c.fillStyle=i%2?'#edd88d19':'#00091725';
    c.fillRect(roll()*s,roll()*s,1+roll()*4,1+roll()*1.2);
  }
  function circle(r){c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();}
  function path(d,fill){
    const p=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(p);}
    c.stroke(p);
  }
  c.save();c.translate(512,512);
  c.strokeStyle='#e0ba734d';c.lineWidth=2;
  for(const r of [44,54,139,195,206,215])circle(r);
  for(let i=0;i<64;i++){
    c.rotate(Math.PI/32);
    c.fillStyle=i%8?'#edc47e47':'#f3ce8778';
    c.fillRect(-1.7,195,3.4,i%8?10:20);
  }
  for(let i=0;i<8;i++){
    c.save();c.rotate(i*Math.PI/4);
    if(i%2)c.scale(.65,.65);
    path('M0 -279 37 -59 0 -90 -37 -59Z','#0e191a55');
    path('M0 -279 37 -59 0 -90Z',i===2?'#eac58070':'#d6b67840');
    path('M0 -58 6 -67 0 -76 -6 -67Z','#eac68c99');
    c.restore();
  }
  c.lineWidth=3;c.strokeStyle='#e9c98585';
  path('M-30 -19 -14 -9 0 -27 14 -9 30 -19 22 12 -22 12Z M-21 21H21','#d5b36666');
  c.restore();
  for(const x of [1,-1])for(const y of [1,-1]){
    c.save();c.translate(x<0?s:0,y<0?s:0);c.scale(x,y);
    c.strokeStyle='#d3b270a3';c.lineWidth=2;
    path('M16 500V90L35 70V35H70L90 16H500 M25 310V100L100 25H310');
    path('M11 11H75L51 25H25V51L11 75Z','#be8f475a');
    path('M45 45H66L45 66Z M53 94Q104 99 94 53Q83 80 53 94Z','#ddbc7a55');
    for(let i=1;i<8;i++){
      c.fillStyle='#e0ba73a1';c.fillRect(i*64,11,2,i%2?9:15);c.fillRect(11,i*64,i%2?9:15,2);
    }
    c.restore();
  }
}
