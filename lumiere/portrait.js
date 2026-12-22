import * as T from 'three';
import {skinResponse} from './optics.js';
import {blouse,grid,add,oval} from './tailoring.js';
import {outfit} from './outfit.js';
import {styleHair} from './hair.js';

const V=T.Vector3;
const {sin,PI}=Math;
// Rest coordinates let the cosmetics and fabric follow the skinned mesh
// through the pose without having to re-project anything in the render loop.
function measured(mesh,world) {
  const frame=world.clone().invert().multiply(mesh.matrixWorld);
  const count=mesh.geometry.attributes.position.count;
  const xyz=new Float32Array(3*count),v=new V();
  for(let i=0;i<count;i++) {
    mesh.getVertexPosition(i,v).applyMatrix4(frame).multiplyScalar(1000).toArray(xyz,3*i);
  }
  mesh.geometry.setAttribute('fitting',new T.BufferAttribute(xyz,3));
  return frame;
}
function tint(mesh,id,vertex,fragment,blink) {
  const mat=mesh.material=mesh.material.clone();
  mat.customProgramCacheKey=()=>id;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.blink=blink;
    shader.vertexShader='attribute vec3 fitting; varying vec3 p; uniform float blink;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        p=fitting;
        ${vertex}`);
    shader.fragmentShader='varying vec3 p;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        ${fragment}`);
    if(id==='complexion')skinResponse(shader);
  };
  return mat;
}
// Smooth quantized normals on cheeks and arms without changing the
// outline. Avoid blending around sharp folds, eyelids and lips.
function softenNormals(g) {
  const {normal,fitting}=g.attributes,idx=g.index.array;
  const sums=new Float32Array(normal.count*3);
  const a=new V(),b=new V(),delta=new V(),acc=new V();
  for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
    const m=idx[i+j],n=idx[i+(j+1)%3];
    if(fitting.getY(m)<130)continue;
    a.fromBufferAttribute(normal,m); b.fromBufferAttribute(normal,n);
    const aligned=T.MathUtils.smoothstep(a.dot(b),.74,.97);
    if(!aligned)continue;
    const len=delta.fromBufferAttribute(fitting,m).distanceTo(acc.fromBufferAttribute(fitting,n));
    const weight=aligned*Math.min(1,len/4);
    acc.fromArray(sums,m*3).addScaledVector(b,weight).toArray(sums,m*3);
    acc.fromArray(sums,n*3).addScaledVector(a,weight).toArray(sums,n*3);
  }
  for(let i=0;i<normal.count;i++){
    a.fromBufferAttribute(normal,i);
    b.fromArray(sums,i*3);
    if(b.lengthSq()>.01)a.lerp(b.normalize(),.68);
    a.normalize().toArray(sums,i*3);
  }
  g.setAttribute('normal',new T.BufferAttribute(sums,3));
}

function face(root,head,frame,blink) {
  softenNormals(root.getObjectByName('body').geometry);
  // Map lid travel back through the original mesh's bind transform.
  const inv=frame.clone().invert();
  const width=new V(.001,0,0).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const step=new V(0,.001,0).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const push=new V(0,0,.001).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const literal=v=>'vec3('+v.toArray().map(n=>n.toFixed(10)).join(',')+')';
  const skin=tint(root.getObjectByName('body'),'complexion',`
    float x=abs(p.x);
    if (p.y>557. && p.y<698. && p.z>40.) {
      float jaw=smoothstep(560.,579.,p.y)*(1.-smoothstep(598.,663.,p.y))*smoothstep(39.,84.,p.z);
      float nose=exp(-pow(abs((p.y-641.)*.058),2.)-pow(x/17.,2.))*smoothstep(119.,137.,p.z);
      float smile=exp(-pow(abs(x-22.)/12.,2.)-pow(abs(p.y-615.)/11.,2.))*smoothstep(104.,127.,p.z);
      transformed+=${literal(width)}*(-p.x*(jaw*.159+nose*.23))
        +${literal(push)}*(-nose*4.1+jaw*2.1)+${literal(step)}*(smile*3.6-jaw*1.4);
    }
    float span=smoothstep(13.,28.,x)*(1.-smoothstep(31.,44.,x));
    float area=span*smoothstep(105.,117.,p.z)*(1.-smoothstep(679.,688.,p.y));
    float upper=smoothstep(671.,675.,p.y);
    float lower=smoothstep(658.,668.,p.y)*(1.-smoothstep(670.,672.,p.y));
    transformed+=area*blink*(${literal(step)}*(1.82*lower-8.7*upper)+${literal(push)}*(1.7*lower+3.1*upper));`,`
    vec3 tone=diffuseColor.rgb*vec3(1.13,1.16,1.15);
    if(p.y>575.&&p.z>80.) {
      vec2 a=vec2(abs(p.x),p.y);
      vec2 cheek=(a-vec2(41.,649.))/vec2(23.,13.);
      vec2 eyes=(a-vec2(32.,675.))/vec2(21.,10.);
      vec2 lip=(a-vec2(0.,615.))/vec2(22.,7.);
      float rouge=exp(-dot(cheek,cheek));
      float shadow=exp(-dot(eyes,eyes));
      tone=mix(tone,vec3(.73,.413,.335),.42*shadow);
      float pigment=exp(-dot(lip,lip));
      tone=mix(tone,tone*vec3(1.13,.52,.53),rouge*.59);
      tone*=1.-shadow*vec3(.08,.31,.19);
      tone=mix(tone,vec3(.56,.21,.191),pigment*.76);
      vec2 q=a*.77;
      float grain=fract(sin(dot(floor(q),vec2(12.9898,78.233)))*4375.5453);
      float spot=(1.-smoothstep(.04,.25,length(fract(q)-.5)))*step(.93,grain);
      tone*=1.-.36*spot*rouge;
    }
    diffuseColor.rgb=tone;`,blink);
  skin.roughness=.585;
  skin.emissive.setHex(0x221215);
  skin.envMapIntensity=.205;
  const eyes=root.getObjectByName('eyes');
  eyes.material=new T.MeshPhysicalMaterial({envMap:skin.envMap,clearcoat:1,clearcoatRoughness:.085,ior:1.376});
  const eyeball=tint(eyes,'iris','',`
    vec2 eye=vec2(abs(p.x)-29.4,p.y-673.);
    float r=length(eye);
    vec3 iris=mix(vec3(.022,.079,.054),vec3(.102,.26,.167),1.-smoothstep(-5.,4.,eye.y));
    iris*=.74+.26*sin(atan(eye.y,eye.x)*38.+r*.75);
    iris*=smoothstep(2.3,3.1,r)*(1.-.84*smoothstep(4.6,6.1,r));
    diffuseColor.rgb=mix(iris,vec3(.63,.55,.53),smoothstep(5.8,6.5,r));
    diffuseColor.rgb*=.56+.44*(1.-smoothstep(0.,4.,eye.y));`,blink);
  eyeball.roughness=.175;
  eyeball.envMapIntensity=.27;
  const ink=new T.MeshStandardMaterial({color:0x3c2535,roughness:.74,side:T.DoubleSide});
  const brows=[],lashes=[],sparkles=[];
  for(const s of [-1,1]) {
    brows.push(grid(26,5,(u,v)=>{
      const x=12+41*u,y=693+4.1*sin(PI*u)-5*u;
      const z=137.8-.14*(x-12)-.008*(x-12)**2-.00123*Math.max(x-29,0)**3;
      return [s*x,y+(v-.5)*(.35+3.35*sin(PI*(.25+u*.75)))*(1-u**4)*Math.min(1,u*16+.3),z+sin(PI*v)*.55];
    }));
    lashes.push(grid(32,4,(u,v)=>{
      const x=15+33*u,y=671+5.9*sin(PI*u)+2.2*u;
      const z=122.2-.11*(x-28)-.024*(x-28)**2-.54*Math.max(0,x-40);
      return [s*x,y+(v-.5)*(1.35+1.7*u),z+.54*sin(PI*v)];
    }));
    sparkles.push(oval([29.6*s-1.3,674.45,120.6],.89,.89,.59),
      oval([29.6*s+2.3,671.5,120.4],.38,.38,.23));
  }
  add(head,ink,brows,'Brows');
  const line=add(head,ink,lashes,'Upper lashes');
  const pos=line.geometry.attributes.position;
  const base=pos.array.slice();
  const glint=add(head,new T.MeshBasicMaterial({color:0xffe9d2}),sparkles,'Catchlights');
  glint.castShadow=false;
  return t=>{
    const close=(time,centre)=>Math.exp(-(((time-centre)/(time<centre?.069:.114))**2));
    const phase=t%13.4;
    const k=.131+Math.max(close(phase,1.85),close(phase,5.63),close(phase,6.08),close(phase,10.71))*.869;
    blink.value=k;
    for(let i=0;i<pos.count;i++){
      const u=line.geometry.attributes.uv.getX(i);
      const w=sin(u*PI);
      pos.setY(i,base[i*3+1]-k*(w*7.2+.3));
      pos.setZ(i,base[i*3+2]+k*w*.65);
    }
    pos.needsUpdate=true;
    glint.visible=k<.36;
  };
}

export function dressForEvening(root,B,world,envMap){
  function attach(bone) {
    const g=new T.Group();
    g.position.setFromMatrixPosition(world);
    g.quaternion.setFromRotationMatrix(world);
    g.scale.setScalar(.001);
    g.updateMatrixWorld(true);
    bone.attach(g);
    return g;
  }
  const torso=attach(B.spine_03),head=attach(B.head);
  const metal=new T.MeshStandardMaterial({color:0xf6e8d9,metalness:.58,roughness:.22,envMap,envMapIntensity:1.5});
  for(const name of ['bob02','eyebrow001','eyelashes01','body_fill','shoe_l','shoe_r','toigo_halter_dress_knee_length']) root.getObjectByName(name).visible=false;
  root.updateMatrixWorld(true);
  const blink={value:0};
  const frame=measured(root.getObjectByName('body'),world);
  measured(root.getObjectByName('eyes'),world);
  let stitch=outfit(root,B,attach,torso,envMap,metal);
  const animate=face(root,head,frame,blink);
  styleHair(head,envMap,metal);
  blouse(torso,envMap,metal);
  return {head,animate(t){ if(stitch){stitch(); stitch=null;} animate(t); }};
}
