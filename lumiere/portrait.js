import * as T from 'three';
import {hasComplexion,complexion} from './complexion.js';
import {skinResponse} from './optics.js';
import {lidMakeup,eyeSurface,lashLine} from './eyes.js';
import {blouse,grid,add} from './tailoring.js';
import {outfit} from './outfit.js';
import {sculpt} from './sculpt.js';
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
function tint(mesh,id,vertex,fragment,blink,gaze) {
  const mat=mesh.material=mesh.material.clone();
  mat.customProgramCacheKey=()=>id;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.blink=blink;
    if(gaze)shader.uniforms.gaze=gaze;
    shader.vertexShader='attribute vec3 fitting; varying vec3 p; uniform float blink;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        p=fitting;
        ${vertex}`);
    shader.fragmentShader=(gaze?'uniform vec2 gaze;\n':'')+'varying vec3 p;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        ${fragment}`);
    if(id==='complexion'){
      skinResponse(shader);
      complexion(shader);
      shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',lidMakeup+'\n#include <alphamap_fragment>');
    }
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

function face(root,head,frame,eyeFrame,blink) {
  softenNormals(root.getObjectByName('body').geometry);
  sculpt(root.getObjectByName('body'),frame);
  sculpt(root.getObjectByName('eyes'),eyeFrame,true);
  // A narrow fold just inside the contact line backs the two staggered
  // rings of lip vertices, preventing light leaks at grazing angles.
  const fold=grid(24,1,(u,v)=>{
    const x=(u-.5)*48;
    return [x,610.9+3.8*v+.0022*x*x,129-.0215*x*x];
  });
  add(head,new T.MeshBasicMaterial({color:0x57252b,side:T.DoubleSide}),fold,'Inner lip fold').castShadow=false;
  // Map lid travel back through the original mesh's bind transform.
  const inv=frame.clone().invert();
  const step=new V(0,.001,0).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const push=new V(0,0,.001).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const literal=v=>'vec3('+v.toArray().map(n=>n.toFixed(10)).join(',')+')';
  const skin=tint(root.getObjectByName('body'),'complexion',`
    float x=abs(p.x);
    float span=smoothstep(10.,28.,x)*(1.-smoothstep(31.,47.,x));
    float area=span*smoothstep(105.,117.,p.z)*(1.-smoothstep(679.,688.,p.y));
    float upper=smoothstep(671.,675.,p.y);
    float lower=smoothstep(658.,668.,p.y)*(1.-smoothstep(670.,672.,p.y));
    transformed+=area*blink*(${literal(step)}*(2.64*lower-11.12*upper)+${literal(push)}*(2.2*lower+3.35*upper));`,`
    vec3 tone=diffuseColor.rgb*vec3(1.13,1.16,1.15);
    if(p.y>575.&&p.z>80.) {
      vec2 a=vec2(abs(p.x),p.y);
      vec2 cheek=(a-vec2(41.,649.))/vec2(23.,13.);
      vec2 eyes=(a-vec2(32.,675.))/vec2(21.,10.);
      vec2 lip=(a-vec2(0.,615.))/vec2(22.,7.);
      float rouge=exp(-dot(cheek,cheek));
      float shadow=exp(-dot(eyes,eyes));
      tone=mix(tone,vec3(.79,.49,.467),.52*shadow);
      float pigment=exp(-dot(lip,lip));
      tone=mix(tone,tone*vec3(1.13,.52,.53),rouge*.59);
      tone*=1.-shadow*vec3(.05,.14,.11);
      vec2 lid=(a-vec2(32.,667.))/vec2(16.,2.45);
      tone*=1.-vec3(.10,.21,.16)*exp(-dot(lid,lid));
      tone=mix(tone,vec3(.68,.305,.281),pigment*.82);
    }
    diffuseColor.rgb=tone;`,blink);
  skin.roughness=.505;
  skin.emissive.setHex(0x14090a);
  skin.envMapIntensity=.12;
  const eyes=root.getObjectByName('eyes');
  const skull=new T.Matrix3();
  const eyeball=eyes.material=new T.MeshPhysicalMaterial({
    envMap:skin.envMap,envMapIntensity:.083,roughness:.33,
    clearcoat:.32,clearcoatRoughness:.136,ior:1.376
  });
  const gaze={value:new T.Vector2()};
  eyeball.onBeforeCompile=shader=>{
    shader.uniforms.gaze=gaze;
    shader.vertexShader='attribute vec3 fitting; varying vec3 p;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n p=fitting;');
    shader.fragmentShader='varying vec3 p; uniform vec2 gaze;\n'+shader.fragmentShader;
    eyeSurface(shader,skull);
  };
  const moveLashes=lashLine(head,skull);
  const ink=new T.MeshStandardMaterial({color:0x472d34,roughness:.74,side:T.DoubleSide});
  const brows=[];
  for(const s of [-1,1]) {
    brows.push(grid(26,5,(u,v)=>{
      const x=12+41*u,y=693+4.1*sin(PI*u)-5*u;
      const z=137.8-.14*(x-12)-.008*(x-12)**2-.00123*Math.max(x-29,0)**3;
      return [s*x,y+(v-.5)*(.35+3.35*sin(PI*(.25+u*.75)))*(1-u**4)*Math.min(1,u*16+.3),z+sin(PI*v)*.55];
    }));
  }
  if(!hasComplexion())add(head,ink,brows,'Brows');
  return t=>{
    const close=(time,centre)=>Math.exp(-(((time-centre)/(time<centre?.069:.114))**2));
    const phase=t%13.4;
    const k=.101+Math.max(close(phase,1.85),close(phase,5.63),close(phase,6.08),close(phase,10.71))*.899;
    blink.value=k;
    // Keep the resting gaze ahead, with tiny involuntary corrections.
    // Hold still between small changes of fixation. Most of the travel
    // happens behind the lids, with a lighter correction between blinks.
    const drift=T.MathUtils.smoothstep;
    const shift=drift(phase,1.80,1.92)-drift(phase,5.58,5.70);
    const refocus=drift(phase,8.02,8.12)-drift(phase,10.65,10.76);
    gaze.value.set(-.24*shift+.16*refocus+.027*sin(2.83*t),
                   .61-.105*shift-.14*refocus+.024*sin(2.61*t));
    moveLashes(k);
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
  const eyeFrame=measured(root.getObjectByName('eyes'),world);
  let stitch=outfit(root,B,attach,torso,envMap);
  const animate=face(root,head,frame,eyeFrame,blink);
  const hairDetail=styleHair(head,envMap,metal);
  blouse(torso,envMap,metal);
  return {head,hairDetail,animate(t){ if(stitch){stitch(); stitch=null;} animate(t); }};
}
