// The boom rotates up around the rider on a steep face. Shortening the
// horizontal distance alone moves the lens dangerously close to the rider.
const {sin,cos,exp,min,max,abs,atan2,acos,ceil}=Math;
const clamp=(x,lo,hi)=>min(hi,max(lo,x));
function ease(x,a,b){
  const t=clamp((x-a)/(b-a),0,1);
  return t*t*(3-2*t);
}

// March from the rider back towards the camera, looking for ridges along
// the line of sight as well as at the lens. A ridge can be cleared either
// by looking down over it or by swinging to the rider's side of its crest.
// Query the rider's snow deck throughout, including below bridges.
function limit(track,s,dx,dz,radius,aim,pitch){
  const back=radius*cos(pitch),steps=ceil(back/.27);
  const margin=1.06;
  const origin=track.ground(s.x,s.z,s.y)-s.y;
  // On a missing span under an elevated route the only hit may be the
  // roof. Search for the rider's lower deck before testing the arm.
  const lower=min(s.y-6,s.floor??s.y);
  const roof=origin>.36&&(origin>aim+radius||track.ground(s.x,s.z,lower)<s.y-.25);
  const hint=roof?lower:s.y;
  let slope=Math.tan(pitch),reach=back,gap=!Number.isFinite(origin);
  for(let i=1;i<=steps;i++){
    const b=min(i*back/steps,reach);
    const h=track.ground(s.x+dx*b,s.z+dz*b,hint)-s.y;
    if(!Number.isFinite(h)){gap=true;continue}
    if((roof&&h>.48)||(gap&&h>aim+radius))continue;
    if(h>aim+b*slope-margin){
      const rise=h+margin-aim;
      if(b*b+rise*rise>radius*radius){
        // The lens would hit the face itself. Find the last safe point
        // on the arc continuously, even on the nearly vertical first drop.
        let lo=(i-1)*back/steps,hi=b;
        for(let k=0;k<9;k++){
          const m=(lo+hi)*.5;
          const y=track.ground(s.x+dx*m,s.z+dz*m,hint)-s.y+margin-aim;
          if(y>0&&m*m+y*y>radius*radius)hi=m;
          else lo=m;
        }
        return acos(max(.0001,lo)/radius);
      }
      slope=rise/b;
      pitch=atan2(rise,b);
      reach=radius*cos(pitch);
    }
    if(b>=reach-.0001)break;
  }
  return pitch;
}

export function chase(camera,track,s,dt,reduced){
  const arm=camera.userData;
  const reset=s.respawn||!Number.isFinite(arm.reach)||!Number.isFinite(arm.bearing);
  const smooth=(from,to,k)=>reset?to:from+(to-from)*(1-exp(-dt*k));
  const pull=ease(s.time??2,.2,1.52);
  const flight=ease(s.grounded?0:s.airtime||0,.1,1.38);
  const speed=clamp(s.speed||0,0,58);
  const grade=clamp(s.grade||0,-1.52,1.52);
  // Follow the line, independently of the rider's spin and switch stance.
  const diff=reset?0:s.heading-arm.bearing;
  arm.bearing=reset?s.heading:arm.bearing+clamp(atan2(sin(diff),cos(diff))*(1-exp(-dt*13)),-dt*4.8,dt*4.8);
  const dx=sin(arm.bearing),dz=cos(arm.bearing);
  arm.flight=smooth(arm.flight,flight,flight>arm.flight?8:4);
  // Absorb small bumps without trailing behind the board during a freefall.
  const lag=clamp(smooth(arm.focusY,s.y,18)-s.y,-.18,.25);
  arm.focusY=s.y+lag;
  const aim=1.53+arm.flight*.14+lag;
  const reach=(camera.aspect<.8?4.62:4.31)+max(0,speed-18)*.029+arm.flight*.73;
  const range=arm.range=smooth(arm.range,3.375+(reach-3.375)*pull,7);
  const natural=clamp(.304+pull*(-.026-.79*grade),.046,1.38);
  // Dampen the requested pitch first. The collision constraint is applied
  // last, so no rate limiter can put the lens underneath a cliff.
  const desired=smooth(arm.pitch,natural,natural>arm.pitch?8:5);
  const pitch=arm.pitch=limit(track,s,dx,dz,range,aim,desired);
  const back=arm.reach=range*cos(pitch);
  const up=arm.clearance=aim+range*sin(pitch);
  camera.position.set(s.x+dx*back,s.y+up,s.z+dz*back);
  const offset=(s.turn||0)*pull*(.46-.34*arm.flight)*min(speed/20,1);
  arm.lead=reduced?0:smooth(arm.lead,offset,6.2);
  const lead=arm.lead*cos(pitch);
  camera.lookAt(s.x+dz*lead,s.y+aim,s.z-dx*lead);
  if(!reduced){
    const fov=(camera.aspect<.9?69:59)+(s.boost?8:0);
    if(abs(camera.fov-fov)>.01){
      camera.fov+=(fov-camera.fov)*(1-exp(-dt*5.5));
      camera.updateProjectionMatrix();
    }
    camera.rotateZ(-lead*.044);
  }
}
