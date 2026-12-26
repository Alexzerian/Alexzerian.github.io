import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {route} from './ride.js?v=15';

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
    const node={x,z,floor,yaw,arc:0,y:floor+.13+.58*min(1,d/4,(length-d)/4)};
    if(d) {
      const prev=points.at(-1);
      const step=hypot(x-prev.x,z-prev.z);
      if(step<1.4||step>2.6)return;
      node.slope=(floor-prev.floor)/step;
      node.arc=prev.arc+hypot(step,node.y-prev.y);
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
    [90,4],[294,-3.8],[488,-4.5],[687,-3.35],[852,3.35],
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

// Project the moving board onto the same line segments as the visible
// steel cap. The nearest course marker can be on an entirely different
// deck in a switchback. Neither rank nor lateral lane determines contact.
function nearestCap(rails,s) {
  let best=null,dist=.42**2;
  for(const rail of rails) {
    const path=rail.points,mid=path[path.length>>1];
    // Eight spans on either side, each at most 2.6 horizontal metres.
    if(abs(s.x-mid.x)>22||abs(s.z-mid.z)>22)continue;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z;
      const k=((s.x-a.x)*dx+(s.z-a.z)*dz)/(dx*dx+dz*dz);
      if((k<0&&i===1)||(k>1&&i===path.length-1))continue;
      const t=Math.max(0,min(1,k)),x=a.x+t*dx,z=a.z+t*dz;
      const d=(s.x-x)**2+(s.z-z)**2;
      if(d>dist)continue;
      const y=a.y+t*(b.y-a.y);
      if(abs(s.y-y)>1.25)continue;
      dist=d;
      best={rail,x,y,z,d,at:a.arc+t*(b.arc-a.arc),end:path.at(-1).arc,
        yaw:atan2(-dx,-dz),pitch:atan2(b.y-a.y,hypot(dx,dz))};
    }
  }
  return best;
}

// One independent contact state per rider, one set of rails for the field.
export function makeGrinder(track) {
  const rails=placements(track);
  let held,entered,points,slide,reward;
  let riding,ignored,direction;
  function reset() {
    held=0;
    riding=ignored=null;
  }
  reset();
  // Any rider can approach either end or miss a rail completely. Lock
  // only when the board overlaps the cap and is moving along its length.
  function step(dt,s,input,clear=true){
    s.grind=0;s.railOffset=undefined;
    const cap=nearestCap(rails,s);
    if(ignored!==cap?.rail)ignored=null;
    // Controller input has already passed its dead zone.
    const turn=input.turn||input.stick||0,steering=abs(turn)>.01;
    if(riding&&(cap?.rail!==riding||!s.grounded||input.brake||steering||
      input.reset||s.finished||s.fall||s.impact||s.speed<3)){
      // Point into the exit, then leave all subsequent steering to the
      // rider. Don't catch the same cap again before clearing its edge.
      if(s.grounded&&!s.impact&&!s.fall&&!input.reset&&steering)
        s.heading-=turn*.14;
      ignored=riding;riding=null;
      return;
    }
    if(!cap||cap.rail===ignored)return;
    if(!riding){
      if(!clear||input.reset||input.brake||steering||s.impact||s.fall||
        s.finished||s.speed<3)return;
      const aim=cos(s.heading-cap.yaw);
      const board=cos(s.yaw+(s.spin||0)-cap.yaw);
      // Half of the 36 cm cap plus the contact patch of the board.
      // A deliberate boardslide can catch at a broader angle.
      if(!input.grab&&abs(board)<.90)return;
      if(abs(aim)<(input.grab ? .79 : .98)||cap.d>(input.grab ? .36 : .28)**2)return;
      direction=aim<0?-1:1;
      const fromNose=direction>0?cap.at:cap.end-cap.at;
      if(cap.end-fromNose<1)return;
      const gap=s.y-cap.y;
      if(s.grounded){
        // The low ends meet the snow. Riding past a raised span on
        // the ground, even with Grab down, cannot snap the board up.
        if(abs(gap)>.27||fromNose>1.25&&!(s.land>.93||input.grab))return;
      }else{
        // Only cross from above. Include the closing distance during
        // this tick to catch a fast descent between physics samples.
        const closing=direction*sin(cap.pitch)*s.speed-s.vy;
        if(!s.landOnRail||!(s.vy<0&&closing>0)||gap>.045||gap< -min(.56,closing*dt+.06))return;
        s.landOnRail(cap.y);
        if(!s.grounded||s.fall||s.impact){ignored=cap.rail;return}
      }
      riding=cap.rail;entered=cap.at;
      points=reward=slide=held=0;
    }
    const remaining=direction>0?cap.end-cap.at:cap.at;
    const yaw=cap.yaw+(direction<0?Math.PI:0);
    held+=dt;
    s.grind=min(1,held*12,remaining*.9);
    // Let an edge contact settle across the steel instead of shifting
    // the entire rider to the centre of the beam in a single tick.
    const seat=1-Math.exp(-dt*18);
    const dx=(cap.x-s.x)*seat,dz=(cap.z-s.z)*seat;
    s.offset+=dx*cos(cap.yaw)-dz*sin(cap.yaw);
    s.x+=dx;s.y=cap.y;s.z+=dz;
    s.heading+=delta(yaw-s.heading);
    s.pitch=direction*cap.pitch;
    slide+=(Number(!!input.grab)-slide)*(1-Math.exp(-dt*15));
    const facing=yaw+slide*s.grind*Math.PI*.5;
    s.yaw+=delta(facing-s.yaw)*min(1,held*16);
    bank(s,Math.floor(direction*(cap.at-entered)));
  }
  function bank(s,metres){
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
