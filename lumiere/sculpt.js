import * as T from 'three';
import {grid,add} from './tailoring.js';

const smooth=T.MathUtils.smoothstep;
const {abs,exp,sign}=Math;
const bell=(v,r)=>exp(-((v/r)**2));

// Local millimetres in the unposed head. Keep the orbital rim, cornea and
// lash roots in the same deformation field, including at the inner corner.
export function orbitFit(x,y,z,v){
  const u=abs(x), d=u-29.5;
  const socket=smooth(z,94,113)*(1-smooth(abs(d),12,29))*(1-smooth(abs(y-673),6,24));
  const outer=smooth(u,20,45);
  v.x=x+sign(x)*d*.197*socket;
  const lid=smooth(u,17,27)*(1-smooth(u,33,43))*(1-smooth(y,668,673));
  v.y=y+(.205*(y-672.8)-1.16*outer-1.14*lid)*socket;
  v.z=z+socket*(2.85-.015*d*d+.05*d);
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
  v.x+=-x*jaw*(.164+.081*smooth(u,14,42))+1.71*sign(x)*cheek;
  v.y-=4.02*jaw+3.16*chin;
  v.y+=2.05*chin*smooth(u,10,27);
  v.z+=.41*jaw-.41*chin+1.64*cheek;

  const tip=bell(y-642,14)*bell(u,16)*smooth(z,119,141);
  const alar=bell(y-637,10)*bell(u-12,8)*smooth(z,107,128);
  const bridge=bell(y-662,20)*bell(u,12)*smooth(z,117,136);
  v.x-=x*(.151*tip+.082*alar+.092*bridge);
  v.y+=tip*1.29+.5*alar;
  v.z-=tip*4.1+bridge*2.9+alar*.77;

  // Broaden the corners but keep the lip seam resting and slightly open.
  const lip=bell(y-614,11)*smooth(z,103,126)*(1-smooth(u,21,36));
  const cupid=bell(y-614,5)*bell(u,10)*smooth(z,127,134);
  v.x+=x*lip*.19;
  v.y+=lip*(.6+1.14*smooth(u,10,20))+.92*cupid*Math.tanh((y-613.15)*1.86);
  v.y+=1.06*bell(y-614,3)*bell(u,8)*smooth(z,130,134);
  v.z+=lip*(.12-1.34*smooth(y,614,620));
  v.z-=1.36*bell(y-613.4,1.85)*bell(u,11)*smooth(z,127,133);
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

// A hint of upper enamel recessed behind the lower lip. The rounded lower
// corners break up the highlight between the two central incisors.
export function incisors(head){
  const pieces=[];
  for(const s of [-1,1]){
    for(let j=0;j<2;j++){
      pieces.push(grid(12,6,(u,t)=>{
        const x=(j?7.83:0)+.06+u*(j?5.9:7.7);
        const round=(u*2-1)**6;
        return [s*x,610.62+3.86*t+.33*round+.44*j,
          134.18-.022*x*x-.46*round+.38*Math.sin(t*Math.PI)];
      }));
    }
  }
  const enamel=new T.MeshStandardMaterial({color:0x92857c,emissive:0x685456,roughness:.53,side:T.DoubleSide});
  const row=add(head,enamel,pieces,'Upper incisors');
  row.castShadow=false;
  // A recessed mouth lining seals the small opening between the lips.
  const lining=grid(48,5,(u,t)=>{
    const x=46*(u-.5);
    return [x,606.7+8.7*t,130-.018*x*x];
  });
  const shade=new T.MeshBasicMaterial({color:0x361620,side:T.DoubleSide});
  add(head,shade,lining,'Mouth interior').castShadow=false;
}
