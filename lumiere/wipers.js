import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// BNR32, right-hand drive. Both conventional frames park towards the left.
// Nissan R32 manual EL-8/9, standard semi-concealed arms. Dimensions in metres.
export function fitWipers(root,M,envMap) {
  let old,glass;
  root.traverse(o=>{
    if(o.name==='screen_wipers001') old=o;
    if(Array.isArray(o.material)&&o.material.includes(M.glass)) glass=o;
  });
  if(!old||!glass) return;
  const V=T.Vector3, up=new V(.53,.848,0).normalize();
  const vertex=(o,i)=>new V().fromBufferAttribute(o.geometry.attributes.position,i).applyMatrix4(o.matrixWorld);

  // Front and rear assemblies share one indexed mesh in the GLB. Keep the rear.
  const indices=old.geometry.index.array, rear=[];
  for(let i=0;i<indices.length;i+=3) {
    if(vertex(old,indices[i]).x<0) rear.push(indices[i],indices[i+1],indices[i+2]);
  }

  // Trace the lower strip of the actual glass, including its curved corners.
  const strip=[], ids=glass.geometry.index.array;
  for(let i=0;i<ids.length;i+=3) {
    const tri=[vertex(glass,ids[i]),vertex(glass,ids[i+1]),vertex(glass,ids[i+2])];
    if(tri.every(v=>v.x>.53 && v.x<.89 && v.y>.855 && v.y<.96)) strip.push(tri);
  }
  const ray=new T.Ray(new V(),new V(-1,0,0));
  function contact(z,offset) {
    ray.origin.set(1,.8577+offset*.536,z);
    const hit=new V();
    for(const tri of strip) if(ray.intersectTriangle(...tri,false,hit)) return hit;
    return null;
  }
  const steel=[], rubber=[];
  const between=(a,b,t)=>a.clone().lerp(b,t);
  const lift=(p,h)=>p.clone().addScaledVector(up,h);
  function bar(a,b,w,h,batch=steel) {
    const along=b.clone().sub(a).normalize();
    const across=new V().crossVectors(up,along).normalize();
    const basis=new T.Matrix4().makeBasis(across,new V().crossVectors(along,across),along);
    const len=a.distanceTo(b)+.0005;
    const g=w>=.011 && len>.05 ? new RoundedBoxGeometry(w,h,len,1,.002) : new T.BoxGeometry(w,h,len);
    batch.push(g.applyMatrix4(basis.setPosition(between(a,b,.5))));
  }
  function pin(p,r,h,batch=steel) {
    const g=new T.CylinderGeometry(r,r*1.08,h,12);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0,1,0),up));
    batch.push(g.translate(p.x,p.y,p.z));
  }
  function assembly(pivot,endZ,length,near,tip) {
    // Keep each specified blade length along the curve, not its projection.
    const steps=16;
    let span=length, points;
    for(let k=0;k<4;k++) {
      points=Array.from({length:steps+1},(_,i)=>{
        const t=i/steps;
        return contact(endZ+(1-t)*span,near+(tip-near)*t);
      });
      if(points.includes(null)) return false;
      let arc=0;
      for(let i=1;i<=steps;i++) arc+=points[i-1].distanceTo(points[i]);
      span*=length/arc;
    }
    const at=(i,h)=>lift(points[i],h);
    for(let i=0;i<steps;i++) {
      bar(at(i,.0035),at(i+1,.0035),.004,.007,rubber);
      bar(at(i,.008),at(i+1,.008),.009,.0035);
    }
    // Six clips and nested articulated bridges distribute spring pressure.
    for(const side of [-1,1]) {
      const arm=(i,h)=>at(8+side*i,h);
      bar(arm(0,.029),arm(1,.029),.012,.006);
      bar(arm(1,.029),arm(4,.019),.011,.006);
      bar(arm(2,.010),arm(4,.018),.009,.005);
      bar(arm(4,.018),arm(6,.015),.009,.005);
      bar(arm(5,.010),arm(6,.014),.008,.004);
      bar(arm(6,.014),arm(7,.010),.008,.004);
      for(const i of [2,5,7]) pin(arm(i,.009),.0055,.007);
    }
    // Pivot cap, sprung arm, stepped link and hooked centre attachment.
    pin(lift(pivot,-.015),.014,.031,rubber);
    pin(pivot,.017,.012);
    pin(lift(pivot,.007),.011,.006,rubber);
    const hub=at(8,.034), joint=between(pivot,hub,.195);
    joint.x+=.012; joint.y+=.009;
    const neck=between(joint,hub,.8);
    neck.x+=.018; neck.y-=.005;
    bar(pivot,joint,.025,.013);
    pin(joint,.012,.016);
    bar(joint,neck,.013,.008);
    bar(neck,hub,.011,.006);
    bar(at(7,.034),at(9,.034),.014,.007);
    bar(between(at(7,.023),hub,.6),between(at(9,.023),hub,.6),.016,.016,rubber);
    return true;
  }
  // Keep the source mesh if a replacement car has a different screen.
  if(!assembly(new V(.794,.857,.577),-.084,.500,.044,.032)) return;
  if(!assembly(new V(.905,.866,.038),-.632,.475,.023,.036)) return;
  old.geometry=old.geometry.clone();
  old.geometry.setIndex(rear);
  const graphite=new T.MeshStandardMaterial({color:0x4c515d,metalness:.52,roughness:.24,envMap,envMapIntensity:2.2});
  M.detailMaterials.push(graphite);
  for(const [parts,material] of [[steel,graphite],[rubber,M.black]]) {
    const mesh=new T.Mesh(mergeGeometries(parts.map(g=>g.index?g.toNonIndexed():g)),material);
    mesh.name='Parked front wipers';
    root.add(mesh);
  }
}
