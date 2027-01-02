import * as T from 'three';
import {film,orbitWidth,orbitHeight} from './look.js';

const smooth=T.MathUtils.smoothstep;
const {abs,exp,sign}=Math;
const bell=(v,r)=>exp(-((v/r)**2));

export function orbitFit(x,y,z,v){
  const u=abs(x), d=u-29.5;
  const socket=smooth(z,94,113)*(1-smooth(abs(d),12,29))*(1-smooth(abs(y-673),6,24));
  const outer=smooth(u,20,45);
  v.x=x+sign(x)*d*(orbitWidth-1)*socket;
  const lid=smooth(u,17,27)*(1-smooth(u,33,43))*(1-smooth(y,668,673));
  v.y=y+((orbitHeight-1)*(y-672.8)+(film?1.03:.5)*outer-.31*lid+.29*bell(d,10))*socket;
  if(film){
    v.x-=sign(x)*socket*1.23;
    v.y+=sign(x)*socket*(.18+.31*smooth(y,672,678))-.14*lid*socket;
  }
  v.z=z+socket*(2.27-.014*d*d+.05*d);
  return v;
}

function profile(x,y,z,v){
  orbitFit(x,y,z,v);
  const u=abs(x),front=smooth(z,22,91),neck=smooth(y,491,537)*(1-smooth(y,569,609));
  v.x-=x*.173*neck*(1-smooth(z,53,98));

  // Rest-space millimetres. Keep the cheek continuous from the lower
  // orbital rim to the corner of the mouth, including the side plane.
  const face=smooth(y,522,570)*(1-smooth(y,643,664));
  const jaw=smooth(y,538,579)*(1-smooth(y,583,646))*smooth(z,18,81);
  const chin=bell(y-578,17)*smooth(z,61,104);
  const apple=bell(u-33,20)*bell(y-638,20)*smooth(z,70,113);
  const pad=bell(u-44,23)*bell(y-618,24)*smooth(z,42,98);
  const side=smooth(u,16,46)*smooth(z,12,59)*(1-smooth(u,65,77));
  v.x+=-x*jaw*((film?.111:.056)+.034*smooth(u,17,47))+sign(x)*(
    (film?1.6:2.72)*side*bell(y-621,28)+1.15*apple+.67*pad);
  v.y+=face*front*((film?.126:.086)*(670-y)+.86)+1.07*chin*smooth(u,8,23);
  v.z+=(film?3.67:3.09)*apple+3.66*pad-3.15*chin-1.73*jaw;

  // Soften the medial cheek into the bridge. Keep the nostril wings
  // wide enough to round the tip, even when the nose is shortened.
  const tip=bell(y-643,14)*bell(u,15)*smooth(z,115,149);
  const alar=bell(y-637,11)*bell(u-12,8.5)*smooth(z,105,132);
  const bridge=bell(y-662,19)*bell(u,12)*smooth(z,112,146);
  const orbit=bell(y-656,9)*bell(u-28,16)*smooth(z,96,117);
  v.x-=x*((film?.163:.117)*tip+(film?.161:.112)*alar+.03*bridge);
  v.y-=tip*(film?1.57:1.95)+.28*alar;
  v.z-=tip*(film?8.18:5.78)+bridge*(film?6.41:4.95)+alar*(film?2.43:1.54);
  v.z+=orbit*(film?1.97:1.41);
  if(film) {
    v.z+=.91*tip+1.07*bridge-.96*alar;
    v.x+=sign(x)*(.52*alar+1.27*side*bell(y-601,19));
    v.y+=1.19*chin-.53*apple;
    // Break up the mirror symmetry of the volumes, not the eye rig.
    v.z+=sign(x)*(.57*apple-.34*pad);
  }

  const line=613.06+1.04*bell(u-8.5,4.5)-1.04*smooth(u,11,21);
  const dist=y-line;
  const lip=smooth(z,106,119)*(1-smooth(u,19.6,31))*bell(dist,12);
  const seal=1-smooth(abs(dist),1.5,5.3);
  v.x+=x*(film?-.025:.017)*lip;
  // Keep the resting corners relaxed. Reserve the cheek pull for the smile
  // controls, and let the two lip rolls meet without collapsing the seam.
  const rise=film?2.63:3.79;
  const press=film?.763:.88;
  v.y+=lip*(.68+rise*smooth(u,8,24)+.48*x/20-press*dist*seal-(film?.09:.042)*dist*(1-seal));
  v.z+=lip*(.76-3.27*smooth(dist,-1.9,6.4))*(1-smooth(u,12,23));
  v.z-=((film?.14:.31)+.11*sign(x))*bell(u-27,4.5)*bell(y-616,5)*smooth(z,91,110);
  return v;
}

export function sculpt(mesh,frame,isEye=false){
  const {position,normal,fitting}=mesh.geometry.attributes;
  const world=new T.Matrix3().setFromMatrix4(frame).multiplyScalar(1000);
  const local=world.clone().invert(), J=new T.Matrix3();
  const p=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  const fit=isEye?orbitFit:profile;
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(fitting,i);
    if(p.y<490 || (p.y>604 && p.z<22) || abs(p.x)>88)continue;
    const {x,y,z}=p;
    fit(x,y,z,v).sub(p);
    if(v.lengthSq()<1e-9)continue;
    v.applyMatrix3(local).add(a.fromBufferAttribute(position,i));
    position.setXYZ(i,v.x,v.y,v.z);
    for(let j=0;j<3;j++){
      const dx=j===0?.2:0,dy=j===1?.2:0,dz=j===2?.2:0;
      fit(x+dx,y+dy,z+dz,a);
      fit(x-dx,y-dy,z-dz,b);
      a.sub(b).multiplyScalar(2.5).toArray(J.elements,j*3);
    }
    J.premultiply(local).multiply(world).invert().transpose();
    n.fromBufferAttribute(normal,i).applyMatrix3(J).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  position.needsUpdate=normal.needsUpdate=true;
  mesh.geometry.computeBoundingSphere();
}

// Relax the elbow bend and the jaw silhouette in the seated pose. Weld UV
// splits for the fit, then transform the corrections back into bind space
// once. Breathing and facial expressions still use ordinary GPU skinning.
export function settleContours(mesh){
  const g=mesh.geometry, idx=g.index.array;
  const {position,normal,fitting}=g.attributes;
  const verts=[],joints=new Map(),faces=[];
  const delta=new T.Vector3(),edge=new T.Vector3(),n=new T.Vector3();
  for(let i=0;i<position.count;i++){
    const x=abs(fitting.getX(i)),y=fitting.getY(i),z=fitting.getZ(i);
    const jaw=film&&x<81&&y>537&&y<645&&z>22;
    if(!jaw&&(x<226||x>536))continue;
    const key=delta.fromBufferAttribute(fitting,i).toArray().map(a=>Math.round(a*100)).join('/');
    let v=joints.get(key);
    if(!v){
      const point=mesh.applyBoneTransform(i,new T.Vector3().fromBufferAttribute(position,i));
      const contour=smooth(y,546,567)*(1-smooth(y,601,632))*smooth(z,34,58);
      const mouth=smooth(y,578,603)*(1-smooth(x,19,39));
      v={point,rest:point.clone(),next:point.clone(),neighbors:new Set(),normal:new T.Vector3(),
         weight:jaw?.82*contour*(1-mouth):smooth(x,264,352)*(1-smooth(x,418,496))};
      joints.set(key,v);
    }
    verts[i]=v;
  }
  for(let i=0;i<idx.length;i+=3){
    const a=verts[idx[i]],b=verts[idx[i+1]],c=verts[idx[i+2]];
    if(!a||!b||!c)continue;
    a.neighbors.add(b).add(c); b.neighbors.add(c).add(a); c.neighbors.add(a).add(b);
    faces.push([a,b,c]);
  }
  for(let pass=0;pass<4;pass++){
    for(const v of joints.values()){
      if(!v.weight||!v.neighbors.size)continue;
      delta.setScalar(0);
      for(const w of v.neighbors)delta.add(w.point);
      v.next.copy(v.point).lerp(delta.divideScalar(v.neighbors.size),.49*v.weight);
    }
    for(const v of joints.values())v.point.copy(v.next);
  }
  for(const [a,b,c] of faces){
    n.subVectors(b.point,a.point).cross(edge.subVectors(c.point,a.point)).normalize();
    a.normal.add(n); b.normal.add(n); c.normal.add(n);
  }
  const M=new T.Matrix3(),p=new T.Vector3();
  verts.forEach((v,i)=>{
    if(!v.weight)return;
    p.fromBufferAttribute(position,i);
    for(let j=0;j<3;j++){
      edge.copy(p).setComponent(j,p.getComponent(j)+1);
      mesh.applyBoneTransform(i,edge).sub(v.rest).toArray(M.elements,j*3);
    }
    M.invert();
    delta.subVectors(v.point,v.rest).applyMatrix3(M).add(p);
    position.setXYZ(i,delta.x,delta.y,delta.z);
    n.fromBufferAttribute(normal,i).lerp(edge.copy(v.normal).applyMatrix3(M).normalize(),v.weight).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  });
  position.needsUpdate=normal.needsUpdate=true;
}
