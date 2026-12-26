import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {route} from './ride.js?v=14';

const {min,abs,cos,sin,hypot,atan2}=Math;
const length=30, spacing=2;
const delta=a=>atan2(sin(a),cos(a));

// Sample the actual riding surface. Skip gaps, switchbacks, and spots where a
// second deck or abrupt pitch change would run the rail through the mountain.
function candidate(track,path,start,side) {
  const points=[];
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
      if(abs(node.slope)>.88||abs(node.slope-(prev.slope??node.slope))>.19||
         abs(delta(yaw-points[0].yaw))>.24)return;
    }
    points.push(node);
  }
  return {start,side,points};
}

const layouts=new WeakMap();
function placements(track) {
  if(layouts.has(track))return layouts.get(track);
  // Garibaldi placements in course metres and lateral offset. Keep an open
  // centre line and place the approach after a landing, before the next lip.
  // Still sample every cap from the snow so its pitch matches the surface.
  const lines=[
    [90,4],[294,-3.8],[488,4.5],[687,-3.35],[852,3.35],
    [1111,-3.35],[1245,4],[1465,-2.25],[1594,-3.8],[1763,4.5],
    [1987,-4.5],[2167,3.35],[2401,-3.35],[2580,4],[2760,-3.8],
    [2988,-3.35],[3258,-4.5],[3432,3.35],[3571,-3.35],[4020,4],
    [4149,-3.8],[4288,-3.35],[4468,-4.5]
  ];
  const path=route(track.path);
  const rails=lines.map(([d,side])=>candidate(track,path,d,side)).filter(Boolean);
  layouts.set(track,rails);
  return rails;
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

// One independent contact state per rider, one set of rails for the field.
export function makeGrinder(track) {
  const rails=placements(track);
  let index,active,locked,held,entered,points,release,slide,reward;
  function reset() {
    index=0;active=false;locked=false;held=0;
  }
  reset();
  function step(dt,s,input,clear=true) {
    const d=track.length*s.progress;
    while(index<rails.length && d>=rails[index].start+length) {
      index++;active=false;locked=false;
    }
    const rail=rails[index];
    s.grind=0;
    s.railOffset=undefined;
    if(!rail||locked)return;
    if(d<rail.start) {
      if(!s.guide&&!s.onBranch&&d>rail.start-38&&abs(s.offset-rail.side)>1.3)
        s.guide=s.offset>rail.side?'←  Rail':'Rail  →';
      return;
    }
    const at=d-rail.start;
    if(s.onBranch||!s.grounded||s.finished) {
      if(active)locked=true;
      active=false;return;
    }
    const gap=s.offset-rail.side;
    if(!active) {
      if(!clear||abs(gap)>1.4 || gap*input.turn>.14 || at>length-5)return;
      active=true;held=0;entered=at;points=0;release=1;slide=0;reward=0;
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
    // Holding grab turns the board across the cap. Discount partial metres
    // when switching stance so toggling Grab can never farm extra points.
    slide+=(Number(!!input.grab)-slide)*(1-Math.exp(-dt*15));
    const yaw=atan2(a.x-b.x,a.z-b.z);
    s.yaw+=delta(yaw+slide*blend*Math.PI*.5-s.yaw)*blend;
    const metres=Math.floor(at-entered);
    if(metres>points) {
      if(!points)s.combo=min(s.combo+1,5);
      const bonus=(metres-points)*(slide>.5?15:10);
      s.score+=bonus*s.combo;
      s.charge=min(1,s.charge+bonus*.0008);
      reward+=bonus*s.combo;
      points=metres;
      s.comboTime=3.8;
      s.message=(slide>.5?'Boardslide':'50-50')+'  +'+reward;
      s.messageTime=.85;
    }
  }
  return {reset,step};
}

export function createRails(group,track) {
  const box=new RoundedBoxGeometry(1,1,1,1,.075);
  const material=new T.MeshStandardMaterial({metalness:.49,roughness:.32});
  const beams=placements(track).map(({points})=>{
    const mesh=buildBeam(points,box,material);
    group.add(mesh);
    return {mesh,start:points[0]};
  });
  // Let the nearest beam participate in the first shadow pass. Compiling
  // its instanced depth shader at the lip caused a hitch during takeoff.
  const first=beams[0]?.mesh;
  if(first){
    first.frustumCulled=false;
    first.onAfterShadow=function(){
      this.frustumCulled=true;
      delete this.onAfterShadow;
    };
  }
  const effects=contactSparks(group),grinder=makeGrinder(track);
  function reset() {
    effects.sparks.visible=false;
    grinder.reset();
  }
  function draw(s) {
    for(const {mesh,start:a} of beams) {
      mesh.visible=(a.x-s.x)**2+(a.y-s.y)**2+(a.z-s.z)**2<250**2;
    }
    effects.draw(s);
  }
  return {reset,step:grinder.step,draw};
}
