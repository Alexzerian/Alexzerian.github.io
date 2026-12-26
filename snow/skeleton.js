import * as T from 'three';
import {curlGlove} from './gloves.js?v=10';
import {boardGrip} from './grip.js?v=10';
import {solveHand} from './contacts.js?v=10';
import {pivotSpine} from './fabric.js?v=10';
import {bendJoint} from './seams.js?v=10';
import {boothTake,sampleMotion} from './takes.js?v=10';
import {ease} from './motion.js?v=5';

const V=T.Vector3,Q=T.Quaternion;
const parent=[-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,0,16,17];
// Native rig is in centimetres, upright on Z with the hips as origin.
// The clothing rig faces -Z, has a single chest and longer glove cuffs.
const rest=[0,0,23.44,23.62,8.08,23.62,19.436,30.564,24.628,23.62,19.487,
  30.564,24.629,11.761,38.597,45.651,-11.761,38.597,45.651]
  .map((x,j)=>j===13||j===16?new V(x,-13.01,4.922):new V(x,0,0));
const basis=new Q(.5,-.5,-.5,-.5),pelvis=new Q(0,1,0,0);
const neck=new Q(-.5449498,-.4505881,.5449498,-.4505882);
const bootL=new Q(-.6365086,.030464,.7343903,.2336657);
const bootR=new Q(.6954938,-.2765107,-.6631953,.0014826);
const pos=rest.map(()=>new V()),rot=rest.map(()=>new Q());
const angle=new T.Euler(),align=new Q(),tmpQ=new Q(),mat=new T.Matrix4();
const up=new V(),out=new V(),back=new V(),a=new V(),b=new V(),d=new V(),tmp=new V();
const frame=new Float32Array(89),base=new Float32Array(89),spoken=new Float32Array(89);
// The board's nose follows the native -Y axis. In the booth the camera
// faces the rider, while on the course it follows the tail of the board.
const downhill=new Q(0,Math.SQRT1_2,Math.SQRT1_2,0);
const deckAlign=new Q(0,Math.SQRT1_2,0,Math.SQRT1_2);
const origin=new V(),rollAxis=new V(0,1,0);
function bindings(board,boot,s){
  // Loose boots in an über trick can move independently. Pull an attached
  // heel to the new binding centre and open the constraint on separation.
  tmp.set(.012,.028,-s*.276).applyQuaternion(board.quaternion).add(board.position);
  const weight=1-ease(tmp.distanceTo(boot.position),.067,.178);
  if(weight<=0)return;
  boot.position.lerp(tmp,weight);
  tmpQ.setFromAxisAngle(rollAxis,Math.PI/2+s*.21).premultiply(board.quaternion);
  boot.quaternion.slerp(tmpQ,weight);
}
const toRadians=(dest,pose,k)=>dest.setFromEuler(angle.set(-pose[k],-pose[k+1],-pose[k+2],'ZYX'));
const lerp=T.MathUtils.lerp;

// Follow the base of the skull. The collar stays with the chest while
// the top rings of the throat turn and tilt with the jaw.
export function joinNeck({head,torso,throat,neutral}){
  const p=throat.geometry.attributes.position;
  const local=tmpQ.copy(torso.quaternion).invert();
  a.subVectors(head.position,torso.position).applyQuaternion(local);
  local.multiply(head.quaternion);
  for(let i=0;i<p.count;i++){
    const k=3*i,y=neutral[k+1];
    if(y<=.486)continue;
    const w=ease(y,.486,.575),r=1-.28*ease(y,.521,.607);
    b.set(neutral[k]*r,y-.548,(neutral[k+2]+.032)*r+.009).applyQuaternion(local).add(a);
    p.setXYZ(i,lerp(neutral[k],b.x,w),lerp(y,b.y,w),lerp(neutral[k+2],b.z,w));
  }
  p.needsUpdate=true;
  throat.geometry.computeVertexNormals();
}

function fit(piece,i,p,q,length){
  d.subVectors(q,p);
  piece.scale.y=d.length()/length;
  piece.position.copy(p);
  piece.quaternion.copy(rot[i]).multiply(basis);
  tmp.set(0,-1,0).applyQuaternion(piece.quaternion);
  align.setFromUnitVectors(tmp,d.normalize());
  piece.quaternion.premultiply(align);
}

function bootPose(boot,i,ground){
  boot.quaternion.copy(rot[i]).multiply(i===15?bootL:bootR);
  boot.position.set(0,-.108,-.024).applyQuaternion(boot.quaternion).add(pos[i]);
  // The ankle is above the heel. Keep both ends of the new, thicker sole clear.
  if(ground){
    tmp.set(0,1,0).applyQuaternion(tmpQ.copy(boot.quaternion).invert());
    const floor=.06*Math.abs(tmp.x)+Math.max(.176*tmp.z,-.094*tmp.z);
    boot.position.y=Math.max(boot.position.y,floor);
  }
}

const pin=new V(),lean=new V(),shift=new V(),targets=[null,null];
function solveReach(limbs,board,torso,girth,hold,power){
  // A stockier rider and a slim rider share the motion but not the same
  // shoulder width. Move the center of mass into a long reach, sharing
  // the adjustment across the bent legs, spine and collarbones.
  let sum=0;
  lean.set(0,0,0);
  for(const limb of limbs){
    const {s}=limb,i=s<0?6:10;
    a.set(s*.159*girth,.403,0).applyQuaternion(torso.quaternion).add(torso.position);
    a.lerp(pos[i],.36);
    const g=boardGrip(board,limb,a,hold,power);
    targets[s<0?0:1]=g;
    if(!g)continue;
    shift.subVectors(g.point,a);
    const distance=shift.length();
    const excess=T.MathUtils.clamp(distance-.591,0,.152);
    sum+=g.weight;
    lean.addScaledVector(shift,excess*g.weight/(distance||1));
  }
  if(!sum)return;
  lean.divideScalar(Math.max(1,sum));
  for(let i=0;i<13;i++)pos[i].add(lean);
  pos[14].addScaledVector(lean,.43);
  pos[17].addScaledVector(lean,.43);
}
export function fitPose(actor,pose,{prior=null,mix=1,ground=true,portrait=0,scale=.00952,location=null,riding=false,stretch=null,hold=null,power=1,gesture=null}={}){
  const {hips,torso,head,limbs,girth,board}=actor;
  const value=k=>prior?lerp(prior[k],pose[k],mix):pose[k];
  if(riding){
    board.visible=true;
    toRadians(board.quaternion,pose,63);
    if(prior&&mix<1)board.quaternion.slerp(toRadians(tmpQ,prior,63),1-mix);
    board.quaternion.premultiply(downhill).multiply(deckAlign);
    board.position.set(.086,-.031,0).applyQuaternion(board.quaternion);
    board.position.add(tmp.set(-value(60),value(62),value(61)).multiplyScalar(scale));
    // Place the bottom edge on the terrain. In flight the board may swing
    // well above the rider, so keep the origin at the centre of mass.
    if(ground){
      tmp.set(0,1,0).applyQuaternion(tmpQ.copy(board.quaternion).invert());
      const floor=Math.max(.135*Math.abs(tmp.x)+.625*Math.abs(tmp.z),.755*Math.abs(tmp.z)-.025);
      origin.copy(board.position).negate();origin.y+=floor;
    }else origin.set(-.086,.012,0);
    board.position.add(origin);
  }
  // Interpolate rotations across poses in quaternion space. Some selection
  // moves pass through several complete turns before the final stance.
  for(let i=0;i<19;i++){
    const k=3+i*3,j=parent[i];
    const r=toRadians(rot[i],pose,k);
    if(prior&&mix<1)r.slerp(toRadians(tmpQ,prior,k),1-mix);
    if(i===0){
      r.premultiply(riding?downhill:basis);
      if(location)pos[0].copy(location);
      else if(riding)pos[0].set(-value(0),value(2),value(1)).multiplyScalar(scale).add(origin);
      else{
        pos[0].set(-value(1)*.00758,.014+value(2)*scale,
          -value(0)*.0071-.104);
      }
    }else{
      r.premultiply(rot[j]);
      pos[i].copy(rest[i]).multiplyScalar(scale).applyQuaternion(rot[j]).add(pos[j]);
    }
  }
  hips.position.copy(pos[0]);hips.quaternion.copy(rot[0]).multiply(pelvis);
  up.subVectors(pos[3],pos[0]).normalize();
  out.set(0,0,-1).applyQuaternion(rot[2]);
  back.crossVectors(out,up).normalize();out.crossVectors(up,back);
  torso.quaternion.setFromRotationMatrix(mat.makeBasis(out,up,back));
  pivotSpine(actor);
  if(riding&&hold){
    solveReach(limbs,board,torso,girth,hold,power);
    hips.position.add(lean);torso.position.add(lean);
  }
  head.position.set(0,.541,-.041).applyQuaternion(torso.quaternion).add(torso.position);
  head.position.lerp(pos[4],.47);
  head.quaternion.copy(rot[4]).multiply(neck);
  if(portrait)head.quaternion.slerp(tmpQ.identity(),portrait*.96);
  head.scale.setScalar(1.11);
  for(const {s,thigh,calf,boot} of limbs){
    const leg=s<0?13:16;
    bootPose(boot,leg+2,ground&&!riding);
    if(riding)bindings(board,boot,s);
    a.set(s*.104,-.076,.016).applyQuaternion(hips.quaternion).add(hips.position);
    b.set(0,.137,.024).applyQuaternion(boot.quaternion).add(boot.position);
    fit(thigh,leg,a,pos[leg+1],.424);
    fit(calf,leg+1,pos[leg+1],b,.427);
  }
  for(const limb of limbs){
    const {s,upper,lower,mitt}=limb;
    const arm=s<0?6:10;
    a.set(s*.159*girth,.403,0).applyQuaternion(torso.quaternion).add(torso.position);
    b.copy(pos[arm+1]).addScaledVector(tmp.subVectors(a,pos[arm]),.64);
    // Carry the native collarbone translation into the sleeve. Using it
    // only at the elbow changes arm length whenever the shoulder rolls.
    a.lerp(pos[arm],.36);
    const hand=solveHand(actor,limb,a,b,out.copy(pos[arm+2]).sub(pos[arm+1]).multiplyScalar(1.19).add(b),
      tmpQ.copy(rot[arm+2]).multiply(basis),pin.set(1,0,0).applyQuaternion(basis).applyQuaternion(rot[arm]),stretch,riding&&hold?targets[s<0?0:1]:null,gesture?.[s<0?0:1]);
    fit(upper,arm,a,b,.309);
    fit(lower,arm+1,b,out,.299);
    if(actor.root.visible)bendJoint(upper,lower);
    // Rotate about the wrist inside the cuff rather than the forearm origin.
    const inv=1/lower.scale.y;
    mitt.parent.scale.y=inv;mitt.parent.position.y=.275*(inv-1);
    mitt.quaternion.copy(lower.quaternion).invert().multiply(hand);
    mitt.position.set(0,.275,0).applyQuaternion(mitt.quaternion);mitt.position.y-=.275;
  }
  if(actor.root.visible){joinNeck(actor);actor.drape()}
}
export function stagePose(actor,i,time,act,portrait=0,speech=null){
  const idle=boothTake(i,0);
  if(!idle)return null;
  sampleMotion(idle,time+i*.453,true,base);
  let mix=0;
  if(act){
    const clip=boothTake(i,2+act.take),sec=act.time;
    if(sec<=clip.duration)sampleMotion(clip,sec,false,frame);
    else sampleMotion(boothTake(i,1),sec-clip.duration,true,frame);
    mix=ease(sec,0,.18)*act.weight;
  }
  actor.board.visible=false;
  fitPose(actor,mix?frame:base,{prior:mix?base:null,mix,portrait,stretch:i===1?(act?.time||0)*30:null});
  // The voice can start late on a cold audio cache. Follow the actual
  // playback clock for the syllables without delaying the body animation.
  const face=actor.expression;
  for(let k=0;k<23;k++)face[k]=base[66+k]+mix*(frame[66+k]-base[66+k]);
  if(speech?.actor===i&&speech.selection!=null){
    const clip=boothTake(i,2+speech.selection);
    sampleMotion(clip,(clip.cue||0)+speech.t,false,spoken);
    for(let k=0;k<14;k++)face[k]=spoken[66+k];
  }
  actor.talk(speech,face);
  return mix?frame:null;
}
export function resetHands(limbs){
  for(const {mitt} of limbs){
    curlGlove(mitt);
    mitt.parent.scale.y=1;mitt.parent.position.y=0;
    mitt.position.set(0,0,0);mitt.quaternion.identity();
  }
}
