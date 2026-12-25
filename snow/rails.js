import * as T from 'three';
import {route} from './ride.js?v=4';

const {min,max,abs,cos,sin,hypot,atan2}=Math;
const length=30, spacing=2;
const delta=a=>atan2(sin(a),cos(a));

// Sample the actual riding surface. Skip gaps, switchbacks, and spots where a
// second deck or abrupt pitch change would run the rail through the mountain.
function candidate(track,path,start,side) {
  const points=[];
  let rough=0,turn=0,steep=0,offset=0;
  for(let d=0;d<=length;d+=spacing) {
    const at=start+d, p=path.point(at), {yaw}=path.basis(at);
    const x=p.x+side*cos(yaw),z=p.z-side*sin(yaw);
    const floor=track.ground(x,z,p.y);
    if(!Number.isFinite(floor)||abs(floor-p.y)>2.5)return;
    const node={x,z,floor,yaw,y:floor+.13+.58*min(1,d/4,(length-d)/4)};
    if(d) {
      const prev=points.at(-1);
      const step=hypot(x-prev.x,z-prev.z);
      if(step<1.4||step>2.6)return;
      node.slope=(floor-prev.floor)/step;
      steep=max(steep,abs(node.slope));
      rough=max(rough,abs(node.slope-(prev.slope??node.slope)));
      turn=max(turn,abs(delta(yaw-points[0].yaw)));
      offset=max(offset,abs(p.y-floor));
      if(steep>.88||rough>.19||turn>.24)return;
    }
    points.push(node);
  }
  return {start,side,points,cost:3*rough+2.4*turn+steep+.25*offset};
}

function placements(track) {
  const path=route(track.path),result=[];
  // One smooth stretch per sector. Let new riders discover grinds on the
  // central line, then reward carving to the alternating left and right lines.
  const lanes=[0,3.8,-4.5,4.5,-3.8];
  for(let i=0;i<25;i++) {
    const from=40+Math.floor(i*track.length/25);
    const end=min(from+155,track.length-45-length);
    let best;
    for(let d=from;d<end;d+=5) {
      if(result.length && d-result.at(-1).start<110)continue;
      const trial=candidate(track,path,d,lanes[result.length%lanes.length]);
      if(trial && (!best||trial.cost<best.cost))best=trial;
    }
    if(best)result.push(best);
  }
  return result;
}

// A single instanced batch per rail, including the split steel cap, orange
// side stripe, and planted trestles. End ramps meet the snow.
function buildBeam(points,box,material) {
  const parts=[],dummy=new T.Object3D();
  function piece(x,y,z,w,h,l,color,yaw=0,pitch=0) {
    dummy.position.set(x,y,z);
    dummy.rotation.set(pitch,yaw,0,'YXZ');
    dummy.scale.set(w,h,l);
    dummy.updateMatrix();
    parts.push({matrix:dummy.matrix.clone(),color});
  }
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i];
    const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2,z=(a.z+b.z)/2;
    const len=hypot(dx,dy,dz)+.033, yaw=atan2(-dx,-dz),pitch=atan2(dy,hypot(dx,dz));
    piece(x,y-.147,z,.28,.14,len,0x122945,yaw,pitch);
    piece(x,y-.086,z,.32,.112,len,0xff6a0d,yaw,pitch);
    piece(x,y-.023,z,.36,.046,len,0xe9f8ff,yaw,pitch);
    if(i%2===0&&i<points.length-1) {
      piece(b.x,b.floor+.235,b.z,.16,.59,.18,0x243f5a,yaw);
      piece(b.x,b.floor+.04,b.z,.58,.14,.32,0xff7c22,yaw);
      piece(b.x,b.floor+.39,b.z,.19,.07,.21,0xf2fbff,yaw);
    }
  }
  const beam=new T.InstancedMesh(box,material,parts.length);
  const color=new T.Color();
  parts.forEach(({matrix,color:hex},i)=>{
    beam.setMatrixAt(i,matrix);
    beam.setColorAt(i,color.setHex(hex));
  });
  beam.castShadow=beam.receiveShadow=true;
  beam.computeBoundingSphere();
  beam.name='Grind rail';
  return beam;
}

function contactSparks(group) {
  const n=18, geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(n*6),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',pos);
  const sparks=new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xffbc45}));
  sparks.frustumCulled=false;
  group.add(sparks);
  sparks.visible=false;
  return {sparks,draw(s){
    sparks.visible=s.grind>.6;
    if(!sparks.visible)return;
    sparks.position.set(s.x,s.y+.025,s.z);
    sparks.rotation.set(s.pitch,s.yaw,0,'YXZ');
    for(let i=0;i<n;i++) {
      const t=(s.time*(5+i%4)+i*.27)%1;
      const x=(i%2?1:-1)*(.1+t*(.29+.025*i));
      const y=.025+(i%5+1)*.21*t*(1-t);
      const z=.12+(.9+.055*i)*t;
      pos.setXYZ(i*2,x,y,z);
      pos.setXYZ(i*2+1,x*1.11,y+.02,z+.19*(1-t));
    }
    pos.needsUpdate=true;
  }};
}

export function createRails(group,track) {
  const rails=placements(track);
  const box=new T.BoxGeometry(),material=new T.MeshStandardMaterial({metalness:.28,roughness:.37});
  for(const rail of rails) {
    rail.mesh=buildBeam(rail.points,box,material);
    group.add(rail.mesh);
  }
  const effects=contactSparks(group);
  let index,active,locked,held,entered,points,release;
  function reset() {
    index=0;active=false;locked=false;held=0;
    effects.sparks.visible=false;
  }
  reset();
  function step(dt,s,input) {
    const d=track.length*s.progress;
    while(index<rails.length && d>=rails[index].start+length) {
      index++;active=false;locked=false;
    }
    const rail=rails[index];
    s.grind=0;
    s.railOffset=undefined;
    if(!rail||d<rail.start||locked)return;
    const at=d-rail.start;
    if(s.onBranch||!s.grounded||s.finished) {
      if(active)locked=true;
      active=false;return;
    }
    const gap=s.offset-rail.side;
    if(!active) {
      if(abs(gap)>1.4 || gap*input.turn>.14 || at>length-5)return;
      active=true;held=0;entered=at;points=0;release=1;
    }
    const i=Math.floor(at/spacing),a=rail.points[i],b=rail.points[i+1],t=at/spacing-i;
    const height=a.y+t*(b.y-a.y);
    if(abs(s.floor-height)>1.8) {active=false;locked=true;return}
    // The ride integrator takes the corrected lateral offset on the next tick.
    // A deliberate turn exits the grind. A jump inherits the takeoff height.
    held+=dt;
    if(release<1 || (abs(input.turn)>.5 && held>.16))release-=dt*9;
    const blend=min(1,held*10,(length-at)*.45,release);
    if(blend<=0){active=false;locked=true;return}
    s.grind=blend;
    s.railOffset=s.offset-gap*blend;
    s.x+=(a.x+t*(b.x-a.x)-s.x)*blend;
    s.z+=(a.z+t*(b.z-a.z)-s.z)*blend;
    s.y+=(height-s.y)*blend;
    s.pitch+=(atan2(b.y-a.y,hypot(b.x-a.x,b.z-a.z))-s.pitch)*blend;
    s.yaw+=delta(atan2(a.x-b.x,a.z-b.z)-s.yaw)*blend;
    const reward=Math.floor(at-entered)*10;
    if(reward>points) {
      const multiplier=max(1,s.combo);
      s.score+=(reward-points)*multiplier;
      s.charge=min(1,s.charge+(reward-points)*.0008);
      points=reward;
      s.message='50-50  +'+points*multiplier;
      s.messageTime=.85;
    }
  }
  function draw(s) {
    for(const rail of rails) {
      const a=rail.points[0];
      rail.mesh.visible=(a.x-s.x)**2+(a.y-s.y)**2+(a.z-s.z)**2<250**2;
    }
    effects.draw(s);
  }
  return {reset,step,draw};
}
