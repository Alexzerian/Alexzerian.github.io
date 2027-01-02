import * as T from 'three';
import {anime,film,human,study,orbitWidth,orbitHeight} from './look.js';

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
  if(human){
    v.x+=sign(x)*socket*1.34;
    v.y+=socket*(.147*sign(x)-.32*outer+.34*lid+.99*bell(d+1,9.26)*smooth(y,671,677));
  }else if(anime){
    // Widen the actual aperture, then spread the displacement over the
    // cheek and forehead. Cap it beyond the rim to prevent folded skin.
    const dy=y-672.8;
    const arc=smooth(z,92,113)*(1-smooth(abs(d),12,29.4))*(1-smooth(abs(dy),6,41));
    v.x=x+sign(x)*arc*(Math.max(-12,Math.min(d,12))*(orbitWidth-1)+.55);
    v.y=y+arc*(Math.max(-5.88,Math.min(dy,5.88))*(orbitHeight-1)+.42*outer-.36);
    v.z=z+arc*(2.23-.019*Math.min(d*d,180)+.042*d);
    return v;
  }else if(film){
    v.x-=sign(x)*socket*1.23;
    v.y+=sign(x)*socket*(.18+.31*smooth(y,672,678))-.14*lid*socket;
  }
  v.z=z+socket*(2.27-.014*d*d+.05*d);
  return v;
}

// Shape the two studies from the same unmorphed scan coordinates. In
// particular the lid rims, lashes and face keep a common orbital transform.
function studyFit(x,y,z,v) {
  const u=abs(x),s=sign(x);
  const neck=smooth(y,491,537)*(1-smooth(y,569,609))*(1-smooth(z,53,98));
  v.x-=x*.173*neck;
  // Leave room under the jaw as the head rotates above the neck joint.
  v.z-=(human?1.47:1.65)*smooth(y,504,558)*(1-smooth(y,568,601))
        *smooth(z,21,52)*(1-smooth(z,74,103))*bell(u,42);
  const plane=smooth(z,33,97);
  const side=smooth(z,15,67)*smooth(u,13,48)*(1-smooth(u,67,75));
  const lower=smooth(y,534,578)*(1-smooth(y,584,646));
  const jaw=lower*smooth(z,21,78);
  const chin=bell(y-580,17)*smooth(z,71,115);
  const cheek=bell(u-33,21)*bell(y-644,17)*smooth(z,73,110);
  const cushion=bell(u-42,21)*bell(y-618,23)*smooth(z,58,99);
  const tip=bell(y-644,12.3)*bell(u,14)*smooth(z,117,150);
  const ala=bell(y-637,9.5)*bell(u-12,8.1)*smooth(z,112,135);
  const bridge=bell(y-662,22)*bell(u,11)*smooth(z,113,144);
  const socket=bell(y-656,8.5)*bell(u-28,17)*smooth(z,98,118);
  const line=613.06+1.04*bell(u-8.5,4.5)-1.04*smooth(u,11,21);
  const d=y-line;
  const mouth=smooth(z,106,120)*(1-smooth(u,18,31))*bell(d,12);
  const seal=1-smooth(abs(d),1.4,5.3);
  if(human) {
    // Rest the pinna against the skull under the tucked strands.
    const ear=smooth(u,68,81)*smooth(y,612,634)*(1-smooth(y,674,695))
      *(1-smooth(z,37,59));
    v.x-=s*4.53*ear;
    // Preserve length through the midface, a round pad over the cheekbone
    // and a shallow groove leading from the tear duct into the cheek.
    const tear=bell(u-22,12)*bell(y-660+(u-21)*.29,3.6)*plane;
    const malar=bell(u-41,14)*bell(y-649,11)*plane;
    const hollow=bell(u-47,15)*bell(y-628,15)*plane;
    v.x+=s*(2.87*cheek+3.35*cushion+1.37*side*bell(y-612,27));
    v.x-=x*jaw*(.057+.066*smooth(u,12,47));
    v.y+=plane*(3.35*bell(y-610,31)+3.62*bell(y-633,17)+6.4*chin);
    v.z+=3.86*cheek+4.05*cushion+.73*malar-.23*hollow+2.05*socket-.24*tear;
    v.z-=1.84*jaw+1.69*chin;
    v.x-=x*(.137*tip+.157*ala+.038*bridge);
    v.z-=7.27*tip+7.21*bridge+2.26*ala;
    // Smooth the upper socket and nasal side wall into the malar fat pad.
    const wing=bell(y-647,10.4)*bell(u-15.5,4.66)*smooth(z,108,125);
    const upper=bell(y-683.3,6.4)*bell(u-29,15)*smooth(z,105,124);
    v.z+=1.34*wing+1.56*upper;
    v.x-=s*.56*wing;
    v.y-=.66*tip+.20*ala;
    // The upper roll leads slightly over the lower, leaving the corners
    // relaxed. Small asymmetries are anatomical, independent of expression.
    const fold=bell(u-16-.358*(636-y),3.7)*bell(y-627,12)*plane;
    v.z-=.32*fold;
    v.x-=x*.013*mouth;
    v.z+=mouth*(.94-4.05*smooth(d,-1.9,6.1))*(1-smooth(u,12,24));
    v.y+=mouth*(.11+1.77*smooth(u,8,23)+.34*x/20-.643*d*seal+.024*d);
    v.x+=.63*tip-.82*chin+.32*bridge;
    v.y+=s*(.43*cheek-.54*cushion+.26*jaw);
    v.z+=s*(.66*cheek-.27*cushion+.49*ala);
  }else{
    // A shorter lower third with a continuous sweep to the chin. Flatten
    // the muzzle and the lip rolls, retaining a small nose in silhouette.
    const lowerFace=smooth(y,520,570)*(1-smooth(y,634,662));
    v.x-=x*(.137+.046*smooth(u,14,39))*jaw;
    v.x+=s*(1.72*cheek+.58*cushion+1.92*side*bell(y-635,26));
    v.y+=plane*lowerFace*(.151*(670-y)+1.28)+.46*chin;
    v.z+=3.82*cheek+3.12*cushion+1.73*socket-2.61*chin-1.32*jaw;
    const nose=smooth(y,617,637)*(1-smooth(y,656,693));
    const surface=126.7-.0057*u*u+.93*bell(y-646,19)
      +bell(u,7.74)*(10.13*bell(y-644,7.2)+4.47*bell(y-654,18))
      +2.09*bell(y-614,7.4)*bell(u,20)-.64*bell(d,1.66)*bell(u,22)
      -2.52*bell(y-599,9.2);
    const merge=smooth(y,588,606)*(1-smooth(y,651,686))*smooth(z,99,117)
       *(1-smooth(u,15+6*bell(y-614,14),33-15*nose*smooth(y,643,665)));
    v.z+=(surface-v.z)*merge*.978;
    v.y-=1.16*tip+.45*ala;
    v.x-=x*.132*mouth;
    v.y+=mouth*(.62+2.75*(u/22)**2-(line-613.06)-.08*d*seal);
  }
  return v;
}

function profile(x,y,z,v){
  orbitFit(x,y,z,v);
  if(study)return studyFit(x,y,z,v);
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
