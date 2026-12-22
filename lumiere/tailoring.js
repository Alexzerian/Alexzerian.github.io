import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const V=T.Vector3;
const {sin,cos,PI,abs,pow}=Math;

// Parametric cloth panels and hair ribbons. The rest frame is in millimetres.
export function grid(nx,ny,point) {
  const positions=[],uv=[],index=[];
  for (let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
    const u=i/nx,v=j/ny;
    positions.push(...point(u,v));
    uv.push(u,v);
    if(i&&j) {
      const c=j*(nx+1)+i,b=c-nx-1;
      index.push(b-1,b,c,c,c-1,b-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
export function add(parent,material,parts,name) {
  const geo=Array.isArray(parts)?mergeGeometries(parts):parts;
  const o=new T.Mesh(geo,material);
  o.name=name;
  o.castShadow=o.receiveShadow=true;
  parent.add(o);
  return o;
}
export function tube(pts,r,n=32){
  return new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new V(...p))),n,r,6);
}
export function oval(p,x,y,z) {
  return new T.SphereGeometry(1,20,14).scale(x,y,z).translate(...p);
}
export function blouse(torso,envMap,metal) {
  const cotton=new T.MeshStandardMaterial({color:0xf2ede4,roughness:.81,side:T.DoubleSide,envMap,envMapIntensity:.43});
  const trim=new T.MeshStandardMaterial({color:0xfff9f5,roughness:.72,side:T.DoubleSide,envMap,envMapIntensity:.49});
  const satin=new T.MeshPhysicalMaterial({color:0x161525,roughness:.47,sheen:.5,sheenColor:0x645678,
    sheenRoughness:.44,side:T.DoubleSide,envMap,envMapIntensity:.5});
  // Height, half width, front and back. Allow ease over the ribcage and armholes.
  const rows=[
    [138,109,106,-62],[165,111,113,-62],[181,113,118,-65],[195,120,123,-67],
    [209,119,121,-65],[226,116,118,-63],[250,116,121,-62],[274,119,126,-63],
    [292,125,134,-67],[310,133,147,-72],[330,140,161,-77],[345,144,166,-80],
    [360,146,165,-81],[380,147,156,-82],[400,142,142,-82],[420,137,126,-81],
    [442,131,111,-79],[462,123,98,-77],[482,114,86,-71],[495,103,75,-65],
    [510,88,71,-56],[520,72,71,-50],[528,60,70,-45]
  ];
  function cut(y) {
    let j=1;
    while(j<rows.length-1&&y>rows[j][0]) j++;
    const a=rows[j-1],b=rows[j],t=(y-a[0])/(b[0]-a[0]);
    return a.map((k,i)=>k+(b[i]-k)*t);
  }
  function panel(a,y){
    const [,w,front,back]=cut(y),mid=(front+back)/2,r=front-mid;
    const s=sin(a),c=cos(a);
    const chest=Math.exp(-(((y-345)/56)**2));
    const gather=Math.exp(-(((y-215)/55)**2));
    const side=pow(abs(s),2);
    const fold=(.38+1.13*gather+.51*side)*(sin(a*14+y*.007)+.31*sin(a*34-y*.024));
    const pull=side*(1.4*sin(y*.158+6*s)+.9*sin(y*.215-s))*gather;
    const z=mid+Math.sign(c)*r*pow(abs(c),.77-.32*T.MathUtils.smoothstep(y,322,395))+c*(fold+pull)-chest*pow(Math.max(0,c),12)*7;
    return [(w+fold+pull)*s,y,z];
  }
  function face(x,y,d) {
    const w=cut(y)[1],p=panel(Math.asin(T.MathUtils.clamp(x/w,-.97,.97)),y);
    return [x,y,p[2]+d];
  }
  const panels=[grid(104,68,(u,v)=>panel((u-.5)*2*PI,138+v*390))];
  const white=[],ink=[],studs=[];
  white.push(grid(8,52,(u,v)=>face(19*(u-.5),176+v*322,1.3+sin(u*PI)*.9)));
  for(const s of [-1,1]){
    const mirror=pts=>pts.map(([x,y,z])=>[s*x,y,z]);
    // The points of the collar curl outward above the shirt.
    white.push(grid(15,11,(u,v)=>{
      const x=s*((1-v)*(4+u*83)+v*(10+u*47));
      const y=(1-v)*(490-42*u)+v*(520+6*u);
      const z=face(x,y,6)[2]+sin(PI*u)*4+sin(PI*v)*4+(1-v)*u*9;
      return [x,y,z];
    }));
    const seam=[];
    for(let j=0;j<=20;j++) {
      const y=195+13.9*j;
      seam.push(face(s*(73+8*sin((y-221)/60)),y,.52));
    }
    panels.push(tube(seam,.89,48));
    ink.push(grid(8,36,(u,v)=>{
      const y=473-(175+3*s)*v+(u-.5)*s*5, x=s*(7+22*sin(v*1.76)+9*v)+(u-.5)*18;
      return face(x,y,11+sin(PI*u)*2.5+v*3+sin(v*10+s)*2+18*Math.max(0,(v-.8)/.2));
    }));
    ink.push(grid(8,22,(u,v)=>{
      const w=(u-.5)*(14+12*v);
      const x=s*(7+61*v+w*.67),y=473-50*v+w*.8;
      return face(x,y,24+sin(v*PI)*11+sin(u*PI*2)*2.7);
    }));
    ink.push(tube(mirror([[3,473,119],[18,474,121],[39,456,132],[62,434,143]]),3.6));
  }
  white.push(grid(56,6,(u,v)=>[66*sin(2*PI*u),511+19*v,10+61*cos(2*PI*u)]));
  for(let i=0;i<5;i++)studs.push(oval(face(0,216+52*i,4),4.8,4.8,2.4));
  ink.push(oval([0,473,118],15,12,11));
  studs.push(oval([0,493,97],7.5,7.5,3.4));
  add(torso,cotton,panels,'Ivory blouse');
  add(torso,trim,white,'Collar and button band');
  add(torso,satin,ink,'Silk bow');
  add(torso,metal,studs,'Pearl buttons');
}
