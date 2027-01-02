import {brows as growBrows} from './brows.js';
import * as T from 'three';
import {hasComplexion,complexion} from './complexion.js';
import {skinResponse} from './optics.js';
import {lidMakeup,lashLine,lidMotion} from './eyes.js?v=6';
import {companionPerformance,headMotion} from './expressions.js';
import {eyeOptics} from './cornea.js';
import {blouse,grid,add} from './tailoring.js';
import {outfit} from './outfit.js';
import {sculpt,settleContours} from './sculpt.js';
import {film,anime,human,study} from './look.js';
import {styleHair,bend} from './hair.js?v=8';

const [performanceRig,paint]=study?await Promise.all([
  import('./performance.js?v=1'),anime?import('./ink.js?v=1'):null
]):[null,null];
const V=T.Vector3;
const {sin,PI}=Math;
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
function tint(mesh,vertex,fragment,blink,expression) {
  const mat=mesh.material=mesh.material.clone();
  mat.customProgramCacheKey=()=>anime?'ink-wash':'complexion';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.blink=blink;
    shader.vertexShader=lidMotion+'attribute vec3 fitting; varying vec3 p; uniform vec4 expression;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        p=fitting;
        ${vertex}`);
    if(anime)return paint.skin(shader,expression);
    shader.fragmentShader='varying vec3 p;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        ${fragment}`);
    skinResponse(shader,expression);
    complexion(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',lidMakeup+'\n#include <alphamap_fragment>');
  };
  return mat;
}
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

function face(root,head,frame,blink,sway) {
  softenNormals(root.getObjectByName('body').geometry);
  sculpt(root.getObjectByName('body'),frame);
  root.getObjectByName('eyes').visible=false;
  if(study)for(const name of ['teeth_front','tongue01']){
    const part=root.getObjectByName(name);
    if(part)part.visible=false;
  }
  const fold=grid(24,1,(u,v)=>{
    const x=(u-.5)*(anime?33:human?43:film?40:46);
    return [x,(anime?621.1:human?611.7:film?618.5:616.5)+(human?6.2:3.8)*v+.0034*x*x,
            (anime?119.4:126.8)-.0215*x*x];
  });
  add(head,new T.MeshBasicMaterial({color:0x57252b,side:T.DoubleSide}),fold,'Inner lip fold').castShadow=false;
  const inv=frame.clone().invert();
  const step=new V(0,.001,0).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const push=new V(0,0,.001).applyMatrix4(inv).sub(new V().applyMatrix4(inv));
  const literal=v=>'vec3('+v.toArray().map(n=>n.toFixed(10)).join(',')+')';
  const expression=new T.Vector4();
  const skin=tint(root.getObjectByName('body'),`
    vec2 lidStep=closeLid(p);
    transformed+=${literal(step)}*lidStep.x+${literal(push)}*lidStep.y;
    ${film&&!anime?`
    if(p.y<616. && p.y>555. && p.z>76.){
      // The chin follows the lower lip through a small relaxed opening.
      float u=abs(p.x);
      float seam=613.06+1.04*exp(-pow(abs(u-8.5)/4.5,2.))-1.04*smoothstep(11.,21.,u);
      float lowerLip=1.-smoothstep(seam-.38,seam+.22,p.y);
      float jaw=smoothstep(555.,584.,p.y)*(1.-smoothstep(0.,18.+.45*(616.-p.y),u));
      float relax=expression.w*lowerLip*jaw*smoothstep(76.,115.,p.z);
      transformed-=(${literal(step)}+.23*${literal(push)})*relax;
    }`:''}`,`
    vec3 tone=diffuseColor.rgb*vec3(1.13,1.16,1.15);
    if(p.y>575.&&p.z>80.) {
      vec2 a=vec2(abs(p.x),p.y);
      vec2 cheek=(a-vec2(41.,649.))/vec2(23.,13.);
      vec2 eyes=(a-vec2(32.,675.))/vec2(21.,10.);
      vec2 lip=(a-vec2(0.,615.))/vec2(22.,7.);
      float rouge=exp(-dot(cheek,cheek));
      float shadow=exp(-dot(eyes,eyes));
      tone=mix(tone,vec3(.81,.507,.467),.52*shadow);
      float pigment=exp(-dot(lip,lip));
      tone=mix(tone,tone*vec3(1.12,.69,.67),rouge*.38);
      tone*=1.-shadow*vec3(.04,.092,.085);
      vec2 lid=(a-vec2(32.,667.))/vec2(16.,2.45);
      tone*=1.-vec3(.05,.13,.11)*exp(-dot(lid,lid));
      tone=mix(tone,vec3(.68,.305,.281),pigment*.82);
    }
    diffuseColor.rgb=tone;`,blink,expression);
  const key=new V(),inverseHead=new T.Matrix4();
  const compile=skin.onBeforeCompile;
  const body=root.getObjectByName('body'),prior=body.onBeforeRender;
  body.onBeforeRender=function(...args){
    prior.apply(this,args);
    key.set(-.843,.578,.491).transformDirection(inverseHead.copy(head.matrixWorld).invert());
  };
  skin.onBeforeCompile=shader=>{
    compile(shader);
    shader.uniforms.hairToLight={value:key};
    shader.uniforms.forelock={value:sway};
    shader.fragmentShader='uniform vec3 hairToLight, forelock;\n'+shader.fragmentShader;
  };
  skin.roughness=.505;
  skin.emissive.setHex(0x14090a);
  skin.envMapIntensity=.12;
  if(anime)return performanceRig.act(body,paint.eyes(head,blink),blink,head,expression);
  const gaze=eyeOptics(head,skin.envMap,blink);
  lashLine(head,blink);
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
  const act=performanceRig?.act??companionPerformance;
  return act(body,gaze,blink,head,expression);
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
  const blink={value:new T.Vector4()};
  const frame=measured(root.getObjectByName('body'),world);
  let stitch=outfit(root,B,attach,torso,envMap);
  const sway=new T.Vector3();
  const animate=face(root,head,frame,blink,sway);
  const groom=anime?null:growBrows(root.getObjectByName('body'),head,frame);
  const showStrands=anime?paint.hair(head,sway,bend):styleHair(head,envMap,sway);
  blouse(torso,envMap,metal);
  return {
    head,
    hairDetail(show){if(groom)groom.visible=show;showStrands?.(show);},
    posture:performanceRig?.posture,
    turn(t){headMotion(t,B.head,head.quaternion,sway,performanceRig?.pose);},
    animate(t,otherEyes){
      if(stitch){
        settleContours(root.getObjectByName('body'));
        stitch();
        paint?.costume(root);
        stitch=null;
      }
      animate(t,otherEyes);
    }
  };
}
