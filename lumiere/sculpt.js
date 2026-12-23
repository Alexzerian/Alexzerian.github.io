import * as T from 'three';

const smooth=T.MathUtils.smoothstep;
const {abs,exp,sign}=Math;
const bell=(v,r)=>exp(-((v/r)**2));

// Local millimetres in the unposed head. Keep the orbital rim, cornea and
// lash roots in the same deformation field, including at the inner corner.
export function orbitFit(x,y,z,v){
  const u=abs(x), d=u-29.5;
  const socket=smooth(z,94,113)*(1-smooth(abs(d),12,29))*(1-smooth(abs(y-673),6,24));
  const outer=smooth(u,20,45);
  v.x=x+sign(x)*d*.22*socket;
  const lid=smooth(u,17,27)*(1-smooth(u,33,43))*(1-smooth(y,668,673));
  v.y=y+(.175*(y-672.8)+.88*outer-.48*lid)*socket;
  v.z=z+socket*(2.27-.014*d*d+.05*d);
  return v;
}

function profile(x,y,z,v){
  orbitFit(x,y,z,v);
  const neck=smooth(y,496,536)*(1-smooth(y,566,600))*(1-smooth(z,62,96));
  v.x-=x*.118*neck;
  const u=abs(x), lower=smooth(y,540,577)*(1-smooth(y,596,662));
  // Keep the neck and head pivot in place. Taper the back of the jaw
  // into the cheeks separately from the small rounded pad of the chin.
  const jaw=lower*smooth(z,27,82);
  const chin=bell(y-576,22)*smooth(z,70,111);
  const cheek=bell(u-43,19)*bell(y-641,20)*smooth(z,70,110);
  v.x+=-x*jaw*(.124+.062*smooth(u,14,42))+3.55*sign(x)*cheek;
  v.y-=2.25*jaw+1.16*chin;
  v.y+=2.05*chin*smooth(u,10,27);
  v.z+=.41*jaw-.41*chin+1.64*cheek;

  const tip=bell(y-642,14)*bell(u,16)*smooth(z,119,141);
  const alar=bell(y-637,10)*bell(u-12,8)*smooth(z,107,128);
  const bridge=bell(y-662,20)*bell(u,12)*smooth(z,117,136);
  v.x-=x*(.151*tip+.082*alar+.092*bridge);
  v.y-=tip*.86+.28*alar;
  v.z-=tip*3.46+bridge*1.94+alar*.77;

  // Bring both inner lip rims together along a shallow double curve.
  // Taper the compression away from contact so the pads keep their volume.
  const line=613.06+1.04*bell(u-8.5,4.5)-1.04*smooth(u,11,21);
  const dist=y-line;
  const lip=smooth(z,106,119)*(1-smooth(u,19.6,31))*bell(dist,12);
  const seal=1-smooth(abs(dist),1.5,5.3);
  v.x+=x*.103*lip;
  v.y+=lip*(.66+3.24*smooth(u,12,24)+.31*x/20-.966*dist*seal);
  v.z+=lip*(.86-3.46*smooth(dist,-1.9,6.4))*(1-smooth(u,12,23));
  // A soft hollow just beyond the corner where the cheek meets the lip.
  v.z-=(.78+.38*sign(x))*bell(u-28,3.9)*bell(y-615,5)*smooth(z,91,110);
  return v;
}

// Shape the actual neutral mesh once. Transform each rest normal by the
// local inverse transpose so light follows the sculpt at every camera angle.
// The original fitting coordinates remain available for makeup and blinks.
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
