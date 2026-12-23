// The duel camera stays close to the fighters. It opens on the whole bridge,
// closes in as the fight starts and makes room again when they separate.
// Everything on screen, including the pointer, is measured from the view it
// updates, so aiming stays exact while the camera moves.
const lerp=(a,b,t)=>a+(b-a)*t;
export function createCamera(){
  let x=0,z=0,scale=0,shake=0,time=0;
  return {
    kick(power){shake=Math.min(1,Math.max(shake,power));},
    frame(v,poses,dt,{entrance,winner,still}){
      const wide=v.fit*lerp(.715,1,entrance);
      const living=poses.filter(p=>p.f.hp>0),group=winner||living.length<2?poses.filter(p=>p.f.hp>0||p.death<1):living;
      let tx=0,tz=0,goal=wide;
      if(!still&&group.length){
        const xs=group.map(p=>p.x),zs=group.map(p=>p.z);
        const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...zs),south=Math.max(...zs);
        tx=(west+east)/2;tz=(north+south)/2;
        // Leave room to read a dash or a spell on every side of the pair.
        const across=(v.portrait?south-north:east-west)/2+(v.portrait?3.4:winner?5:6.2);
        const deep=(v.portrait?east-west:south-north)/2+(winner?2.6:3.6);
        const close=Math.min(v.width/(2*across),v.room/(2*deep*v.sin+v.rise));
        goal=lerp(wide,Math.max(v.fit,Math.min(close,v.fit*3.2)),entrance);
        tx*=entrance;tz*=entrance;
      }
      if(!scale||still){x=tx;z=tz;scale=goal;}
      else{
        const follow=1-Math.exp(-dt*5.5);
        x=lerp(x,tx,follow);z=lerp(z,tz,follow);
        // Back away faster than closing in, so nobody leaves the screen.
        scale=lerp(scale,goal,1-Math.exp(-dt*(goal<scale?5:2.2)));
      }
      time+=dt;shake=Math.max(0,shake-dt*3.6);
      const sway=still?0:shake*shake*v.height*.013;
      v.scale=scale;
      v.cx=v.width/2-(v.portrait?z:x)*scale+sway*Math.sin(time*71);
      v.cy=lerp(v.cy0,v.middle,still?0:entrance)-(v.portrait?-x:z)*scale*v.sin+sway*Math.cos(time*83);
    },
  };
}
