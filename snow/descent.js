// The racing splines are measuring tapes. Only the HUD, ranking and
// reset checkpoints use them. A board can cross a line in either direction.
const {abs,atan,atan2,cos,sin,hypot,max,min,exp,PI}=Math;
const clamp=(t,a=0,b=1)=>max(a,min(b,t));
const angle=t=>atan2(sin(t),cos(t));
const ease=(a,b,k)=>a+(b-a)*k;
const key=(x,z)=>Math.floor(x/32)*65536+Math.floor(z/32);

const surveys=new WeakMap();
function survey(track,main,forks){
  const bins=new Map(),trees=new Map();
  function insert(table,entry,x,z,r){
    const x1=Math.floor((x+r)/32),z1=Math.floor((z+r)/32);
    for(let i=Math.floor((x-r)/32);i<=x1;i++)for(let j=Math.floor((z-r)/32);j<=z1;j++){
      const k=i*65536+j;
      if(!table.has(k))table.set(k,[]);
      table.get(k).push(entry);
    }
  }
  for(const tree of track.trees||[])insert(trees,tree,tree.x,tree.z,tree.radius+1);
  for(const fork of [null,...forks]){
    const path=fork?fork.alt:main;
    const distance=d=>fork?ease(fork.start,fork.finish,d/path.end):d;
    for(let d=0;d<path.end;d+=5){
      const end=min(d+5,path.end),a=path.point(d),b=path.point(end);
      const x=b.x-a.x,y=(b.y-a.y)*.52,z=b.z-a.z;
      const inv=1/max(.0001,x*x+y*y+z*z);
      insert(bins,{a,x,y,z,inv,start:distance(d),length:distance(end)-distance(d),fork},
        a.x,a.z,60);
    }
  }
  const data={trees,bins};
  surveys.set(track,data);
  return data;
}

function checkpoints(track,main,forks){
  const {trees,bins}=surveys.get(track)||survey(track,main,forks);
  let branch=null,enteredAt=0,previous=null;
  const visited=new Set();
  function measure(s){
    const group=bins.get(key(s.x,s.z));
    if(!group)return false;
    let closest=Infinity,near=null,along=0;
    for(const p of group){
      const x=s.x-p.a.x,z=s.z-p.a.z,y=(s.y-p.a.y)*.52;
      const t=clamp((x*p.x+y*p.y+z*p.z)*p.inv);
      const error=(x-t*p.x)**2+(y-t*p.y)**2+(z-t*p.z)**2;
      const dist=error+(branch===p.fork?0:6);
      if(dist<closest){closest=dist;near=p;along=t}
    }
    let d=near.start+near.length*along;
    // Two splines can assign different mileage to an intersection.
    // Reconcile rank over the next few metres of *real* travel. This
    // distance never feeds back into velocity, position or steering.
    if(previous&&!s.respawn){
      const span=2.7*hypot(s.x-previous.x,s.y-previous.y,s.z-previous.z);
      d=clamp(d,previous.d-span,previous.d+span);
    }
    if(!previous)previous={};
    previous.x=s.x;previous.y=s.y;previous.z=s.z;previous.d=d;
    if(near.fork!==branch)enteredAt=s.time;
    branch=near.fork;
    // Two course lines can cross on the same piece of snow. Count a
    // split only after the rider has actually stayed on that branch.
    if(branch&&s.time-enteredAt>.8&&!visited.has(branch)){
      visited.add(branch);s.routes++;
    }
    s.onBranch=!!branch;
    s.offset=((s.z-near.a.z)*near.x-(s.x-near.a.x)*near.z)/max(.01,hypot(near.x,near.z));
    s.progress=clamp(d/track.length);
    s.finished=d>=track.length&&closest<56*56;
    s.guide='';
    if(!branch){
      const next=forks.find(f=>f.start>=d&&f.start-d<66);
      if(next)s.guide=next.side<0?'←  Split':'Split  →';
    }
    return closest<55*55;
  }
  function treeAt(x,y,z){
    const group=trees.get(key(x,z));
    if(group)for(const tree of group){
      if(y>=tree.top||y+1<tree.y)continue;
      const r=.36+max(.16,(tree.radius-1.1)*.37);
      if((tree.x-x)**2+(tree.z-z)**2<r*r)return true;
    }
    return false;
  }
  function checkpoint(s){
    const d=s.progress*track.length;
    const which=branch?branch.alt:main;
    const at=branch?clamp((d-branch.start)/(branch.finish-branch.start))*which.end:d;
    for(let i=0;i<18;i++){
      const m=max(0,at-i*3),p=which.point(m);
      const h=track.ground(p.x,p.z,p.y);
      // Reset before a steep ramp with a run-up, not halfway up it.
      if(which.basis(m+5,8).slope>.24||which.basis(m+15,8).slope>.36)continue;
      if(!Number.isFinite(h)||abs(h-p.y)>2.6||treeAt(p.x,h,p.z)||track.fence?.(p.x,h,p.z))continue;
      return {x:p.x,z:p.z,y:h,heading:which.basis(m).yaw};
    }
    return null;
  }
  return {measure,treeAt,checkpoint,reset(){branch=null;enteredAt=0;previous=null;visited.clear()}};
}

// Every rider has a position, velocity and edge angle in world space.
// Rivals choose their own inputs in race.js and use the same dynamics.
export function descent(track,main,forks){
  const {ground}=track;
  const markers=checkpoints(track,main,forks);
  let heading,edge,vertical,carry,slide,atLip,miss,off,save,start,settle,grace;
  let slope=0,grade=0;
  function reset(s){
    markers.reset();
    heading=s.heading;edge=vertical=carry=slide=atLip=miss=off=settle=grace=0;
    start=save={x:s.x,y:s.y,z:s.z,heading};
    grade=s.grade;slope=Math.tan(grade);
    s.freeRide=true;s.vy=0;s.respawn=false;
  }
  function recover(s,lost=false){
    const p=(lost?save:markers.checkpoint(s))||save||start;
    const routes=s.routes;
    // Leave enough kinetic energy to crest an uphill ramp after a reset.
    const rise=ground(p.x-24*sin(p.heading),p.z-24*cos(p.heading),p.y)-p.y;
    const speed=rise>3?15:clamp(s.speed,8,12);
    Object.assign(s,p,{grounded:true,yaw:p.heading,pitch:0,grade:0,turn:0,offset:0,switch:false,
      speed,grind:0,railOffset:undefined,shove:0,shovePose:0,grab:0,air:0,
      braking:0,spin:0,flip:0,crouch:0,land:0,fall:0,impact:0,boost:false,banked:0,bigAir:0,
      squirrel:0,nuclear:0,combo:0,comboTime:0,message:lost?'Off course':'Reset',messageTime:.9,
      floor:p.y,vy:0,respawn:true});
    heading=p.heading;edge=vertical=carry=slide=atLip=miss=off=settle=grade=slope=0;
    grace=.6;
    markers.measure(s);s.routes=routes;
  }
  function mount(s,y){
    s.grounded=true;s.y=y;s.vy=vertical=0;
    settle=.14;
  }
  function step(dt,s,cmd){
    const {steer,turn,impulse,tucked,edging,paceFactor,recovering,braked}=cmd;
    const onRail=s.grind>0;
    grace=max(0,grace-dt);
    settle=max(0,settle-dt);
    heading=s.heading;
    if(onRail){vertical=s.speed*sin(s.pitch);slope=Math.tan(s.pitch)}
    const pressure=1-exp(-dt*(s.grounded?10.5:5));
    edge=ease(edge,steer,pressure);
    if(s.grounded&&!onRail){
      // Edge pressure steers an arc. Releasing it preserves the new
      // heading. A bank can still pull the board down its fall line.
      const carve=1.72*edging/(1+.019*s.speed);
      const reverse=braked?1.26:tucked?.9:1;
      heading-=dt*edge*carve*reverse;
      const dx=cos(heading),dz=-sin(heading);
      const left=ground(s.x-.56*dx,s.z-.56*dz,s.y);
      const right=ground(s.x+.56*dx,s.z+.56*dz,s.y);
      if(Number.isFinite(left+right)&&abs(left-right)<2.7){
        const side=(right-left)/1.12;
        const force=side/hypot(1,side,slope);
        heading+=dt*force*(1-abs(edge)*.67)*min(2.9,14/max(3,s.speed));
      }
    }
    if(s.grounded){
      const incline=-slope/hypot(1,slope);
      const push=19.6*exp(-1.96*s.time);
      const drag=.028*max(.53,1-max(0,s.speed-19)*.034)*(tucked?.91:1);
      const decel=braked?23+max(0,incline)*18:0;
      // Pump down a face. Climbing a bank spends kinetic energy
      // against gravity without the extra downhill acceleration.
      const force=push+(incline<0?9.81:24)*incline+3.8-(drag*s.speed*s.speed)/(paceFactor*paceFactor)
        -abs(edge)**2*s.speed*.104-decel+(s.boost?29:0);
      s.speed=clamp(s.speed+dt*force,0,(s.boost?50:35.5)*paceFactor);
      if(!braked&&s.speed<.5&&incline<-.2&&!recovering){
        // An uphill board stalls and starts running back down tail first.
        heading+=PI;s.switch=!s.switch;s.spin=s.switch?PI:0;s.speed=1;
        slope=-slope;
      }
      carry=s.speed/hypot(1,slope);
      if(impulse>0){
        vertical=clamp(vertical,-s.speed*.92,11)+impulse;
        s.grounded=false;
      }
    }
    if(!s.grounded){
      const angleChange=clamp(steer*dt*(1.16/max(3,carry)),-.02,.02);
      heading-=angleChange;
      carry=carry*exp(-.17*dt)+(s.boost?dt*10:0);
      vertical=max(-44,vertical-24*dt);
      s.speed=min(max(s.speed,hypot(carry,vertical)),(s.boost?50:33.08)*paceFactor);
    }
    if(recovering){
      s.speed=min(s.speed,3.8);
      carry=min(carry,3.8);
    }
    slide+=clamp(s.shove||0,-5,5);s.shove=0;
    slide*=exp(-dt*5.2);
    const dx=sin(heading),dz=cos(heading);
    const x=s.x+(slide*dz-carry*dx)*dt,z=s.z+(-slide*dx-carry*dz)*dt;
    const y=s.y+vertical*dt;
    const h=ground(x,z,y);
    const distance=hypot(x-s.x,z-s.z);
    let wall=false,landed=false;
    if(s.grounded&&onRail){
      // Rails apply their transverse constraint after this integration.
      s.y=y;
    }else if(s.grounded){
      const step=h-s.y;
      const gradeHere=step/max(.0001,distance);
      const ahead=ground(x-dx*.87,z-dz*.87,h);
      const aheadGrade=Number.isFinite(ahead)?(ahead-h)/.87:gradeHere;
      const crest=vertical-gradeHere*carry;
      if(step>max(.45,2.2*distance))wall=true;
      else if(!Number.isFinite(h)||step<-.98||(!settle&&carry>5&&
        (crest>5.2&&aheadGrade<slope-.24||gradeHere<-.79&&aheadGrade<gradeHere-.23&&slope>-.76))){
        s.grounded=false;s.y=y;
      }else{
        s.y=h;
        if(distance>.00001){
          slope=ease(slope,clamp(gradeHere,-5,2),1-exp(-dt*25));
          vertical=slope*s.speed/hypot(1,slope);
        }else vertical=0;
      }
    }else{
      // Stop at the surface crossed in this step. A second snow deck
      // several metres above a tunnel is not a landing surface.
      const contact=Number.isFinite(h)&&h>=y&&h<=s.y+max(.46,1.8*distance);
      if(contact){
        const ahead=ground(x-dx*.65,z-dz*.65,h);
        slope=Number.isFinite(ahead)?clamp((ahead-h)/.65,-6,1.5):0;
        const tangent=(carry+slope*vertical)/hypot(1,slope);
        const scrub=1-.34*clamp((-vertical-19)/23);
        s.speed=clamp(max(tangent,carry*.68)*scrub,1,43*paceFactor);
        s.y=h;s.grounded=true;
        vertical=s.speed*slope/hypot(1,slope);
        settle=.14;landed=true;
      }else s.y=y;
    }
    const solid=markers.treeAt(x,s.y,z)||track.fence?.(x,s.y,z);
    let crash=false;
    if((wall||solid)&&!grace){
      // Slide back from a glancing contact. Wipe out on a hard impact.
      const hard=s.speed>8&&!s.impact;
      crash=hard;
      const sign=Math.sign(edge)||1;
      heading+=sign*(wall?1.97:1.63);
      slide=-sign*1.2;s.speed*=hard?.34:.52;
      if(!s.grounded)carry*=.37;
      grace=.28;
      if(wall&&s.grounded)vertical=slope=0;
    }else if(!wall){
      s.x=x;s.z=z;
    }
    s.vy=vertical;s.heading=heading=angle(heading);
    s.floor=Number.isFinite(h)?h:s.y-50;
    const onMap=markers.measure(s);
    miss=!Number.isFinite(h)?miss+dt:0;
    off=onMap?0:off+dt;
    if(s.grounded&&onMap&&!onRail&&!wall&&!solid&&abs(slope)<.7&&
      !s.fall&&!grace&&s.speed>5&&s.time-atLip>.55){
      save={x:s.x,y:s.y,z:s.z,heading};atLip=s.time;
    }
    const lost=miss>.86||off>2.25;
    const a=1-exp(-dt*10);
    grade=ease(grade,s.grounded?atan(slope):atan2(vertical,max(carry,7)),1-exp(-dt*4.8));
    s.grade=clamp(grade,-1.16,.55);
    s.yaw+=angle(heading+.98*s.braking-s.yaw)*a;
    s.pitch=ease(s.pitch,s.grounded?clamp(atan(slope),-1.32,.89):clamp(vertical*.012,-.5,.28),a);
    return {landed,crash,lost};
  }
  return {reset,recover,mount,step};
}
