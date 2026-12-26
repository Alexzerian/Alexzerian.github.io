import * as T from 'three';
import {curlGlove} from './gloves.js?v=11';

const V=T.Vector3,Q=T.Quaternion;
const {smoothstep:smooth,lerp,clamp}=T.MathUtils;
const {max,min,sqrt,abs}=Math;
const wrist=new V(),palm=new V(),point=new V(),axis=new V(),pole=new V();
const space=new Q(),hand=new Q(),toe=new Q().setFromEuler(new T.Euler(.335,-Math.PI/2+.225,0));
const natural=new V(),fingers=new T.Euler(),reach=new V(),turn=new Q(),identity=new Q();

// Move the hand as one rigid object. Keep the pads of the thumb and
// fingertips outside the torso, seat and raised thighs. The elbow follows
// this change through an analytic two-link solve using the original pole.
function clear(hip,rotation,s,width,depth,bottom,top,radius=0){
  space.copy(rotation).invert();
  palm.set(.003*s,-.066,0).applyQuaternion(hand).add(wrist).sub(hip).applyQuaternion(space);
  const h=clamp(palm.y,bottom,top);
  const w=width+.048,d=depth+.048;
  const x=palm.x/w,z=palm.z/d;
  const fade=1-smooth(max(abs(x),abs(z),abs(h-palm.y)*10),1.45,1.76);
  if(!fade)return;
  // The hand can approach the waist tangentially. Use the anatomical
  // side when the center of a palm lies well inside the contact volume.
  axis.set(x+.37*s*(1-smooth(abs(x),.21,.91)),(palm.y-h)/d,z);
  if(axis.lengthSq()<.008)axis.x=s*.23;
  axis.normalize();
  const edge=sqrt((width*axis.x)**2+(depth*axis.z)**2+((radius||depth)*axis.y)**2);
  const gap=axis.dot(palm)-axis.y*h-edge;
  if(gap>.128)return;
  const overlap=(x,y,z,size)=>{
    point.set(x*s,y,z).applyQuaternion(hand).add(wrist).sub(hip).applyQuaternion(space);
    return size-(axis.dot(point)-axis.y*h-edge);
  };
  const push=max(0,.039-gap,overlap(-.056,-.087,-.046,.012),overlap(-.049,-.14,-.024,.014),
    overlap(-.051,-.133,.033,.013),overlap(.006,-.095,.038,.018));
  wrist.addScaledVector(axis.applyQuaternion(rotation),min(push,.105)*fade*(1-smooth(gap,.047,.128)));
}
function holdOpen(wrist,shoulder){
  // Spread the balancing hand out on a reach. At rest the fingers
  // curl back toward the palm instead of holding a fixed paddle shape.
  const reach=smooth(wrist.distanceTo(shoulder),.31,.555);
  const up=smooth(wrist.y-shoulder.y,-.465,.08);
  return .351-.214*reach*up;
}
export function solveHand(actor,limb,shoulder,elbow,end,rotation,pin,t,contact,gesture){
  const {hips,torso,girth}=actor,{s,boot}=limb;
  hand.copy(rotation);
  const ratio=.275/.299;
  const l1=shoulder.distanceTo(elbow),l2=elbow.distanceTo(end)*ratio;
  wrist.lerpVectors(elbow,end,ratio);
  natural.subVectors(wrist,shoulder).normalize();
  clear(hips.position,hips.quaternion,s,.189*min(girth,1.27),.138*girth,-.089,-.021,.103);
  clear(torso.position,torso.quaternion,s,.15*girth,.112*girth,.108,.361);
  for(const leg of actor.limbs){
    const a=leg.thigh;
    clear(a.position,a.quaternion,s,.103*girth,.111*girth,-.368*a.scale.y,-.089*a.scale.y);
  }
  // In the four stretch takes the left hand cups the toe of the raised
  // boot. Lock the point of contact in boot space through the extension,
  // then release it during the downswing. The other hand rests on the hip.
  let rest=0,curl=gesture??holdOpen(wrist,shoulder);
  if(contact){
    wrist.lerp(contact.point,contact.weight);
    // Use one sign throughout the entry/exit. A shortest-arc test on
    // every sample flips by 180 degrees when the board passes the hand.
    const q=contact.rotation,t=contact.weight*contact.hemisphere;
    const inv=1-contact.weight;
    hand.set(hand.x*inv+q.x*t,hand.y*inv+q.y*t,hand.z*inv+q.z*t,hand.w*inv+q.w*t).normalize();
  }
  if(actor.profileId===1&&t!=null){
    if(s<0){
      const grip=1-smooth(t,50.25,58.9);
      curl=lerp(curl,.455,grip);
      point.set(.01,.163,-.221).applyQuaternion(boot.quaternion).add(boot.position);
      wrist.lerp(point,grip);
      hand.slerp(space.copy(boot.quaternion).multiply(toe),grip);
      // Release over the cuff, then sweep behind the turning knee.
      // Direct interpolation from the boot to the hip cuts through the shin.
      const lift=smooth(t,48.01,54.8)*(1-smooth(t,55,64));
      const sweep=smooth(t,49.3,57)*(1-smooth(t,60,69));
      wrist.y+=lift*.12+.032*smooth(t,48,52)*(1-smooth(t,52,56));
      wrist.z+=sweep*.228;
      wrist.x-=smooth(t,75,82)*(1-smooth(t,83,92))*.085;
    }
    if(s>0){
      wrist.y+=.055*(1-smooth(t,0,7))+.115*smooth(t,0,6)*(1-smooth(t,14,20))*
        smooth(actor.limbs[0].calf.position.y,.88,.932);
      // Keep the cuff in front of the jacket when this arm crosses
      // the body. Ease out before the hand comes to rest on the hip.
      if(t>6&&t<22){
        point.subVectors(wrist,torso.position).applyQuaternion(space.copy(torso.quaternion).invert());
        const across=smooth(t,6,13)*(1-smooth(t,17,22))*smooth(-point.x,.09,.2);
        const lift=across*max(0,point.z+.213);
        wrist.addScaledVector(point.set(0,0,-1).applyQuaternion(torso.quaternion),lift);
      }
      const relaxed=smooth(t,74,84);
      const hip=limb.thigh.position;
      // Keep the trailing cuff outside the widest part of the jeans
      // as the hips swing under the shoulder.
      wrist.x+=relaxed*max(0,hip.x+.201+.045*smooth(t,117,128)-wrist.x);
    }
    rest=s>0?smooth(t,21,31)*(1-smooth(t,62,76)):smooth(t,81,94);
    curl=lerp(curl,.249,rest);
    if(rest){
      point.set(s*.187,.063+.006*Math.sin(.14*t),s>0?-.094:-.117).applyQuaternion(hips.quaternion).add(hips.position);
      wrist.lerp(point,rest);
      const angle=fingers.set(1.34+.057*Math.cos(.13*t),s*1.013,-s*.04,'YXZ');
      hand.slerp(space.setFromEuler(angle).multiply(turn.setFromAxisAngle(axis.set(0,1,0),-s*.062)).premultiply(hips.quaternion),rest);
    }
  }
  {
    axis.subVectors(wrist,shoulder);
    const span=l1+l2,d=max(.001,axis.length());
    axis.divideScalar(d);
    // Preserve the anatomical hinge plane even when the original arm
    // is straight and its elbow alone cannot define a bending direction.
    // Parallel-transport the original pole onto the constrained reach.
    // Projecting the hinge afresh can invert when a board spins overhead.
    pole.crossVectors(natural,pin).applyQuaternion(turn.setFromUnitVectors(natural,axis));
    if(pole.lengthSq()<1e-5)pole.subVectors(elbow,shoulder);
    else pole.setLength(l1);
    if(actor.profileId===1&&s<0&&t!=null){
      const clearance=(1-smooth(t,14,32))+.81*smooth(t,43,52)*(1-smooth(t,55,65));
      pole.y+=.119*clearance;
      pole.z+=.155*clearance;
    }
    if(actor.profileId===1&&s>0&&t!=null){
      pole.x+=.034*smooth(t,74,84);
    }
    if(rest){
      // A hand resting on the waist braces the elbow out and slightly
      // behind the rib cage. Do not carry over the reach across the body.
      point.set(s*.232,.006,.091+.028*Math.sin(.13*t)).applyQuaternion(hips.quaternion);
      if(s>0)point.lerp(reach.set(.269,.02,.006),.75*(1-smooth(t,42,61)));
      pole.lerp(point,rest);
    }
    pole.addScaledVector(axis,-pole.dot(axis));
    if(pole.lengthSq()<1e-8)pole.set(s,0,0);
    pole.normalize();
    // Let the shoulder follow a long reach, with a smooth stop before
    // the wrist could fold straight through the upper arm on a close grab.
    const extend=clamp(d-span+.016,0,.069);
    const follow=extend*smooth(extend,0,.026);
    shoulder.addScaledVector(axis,follow);
    const distance=clamp(d-follow,.32*span,1.028*span);
    wrist.copy(shoulder).addScaledVector(axis,distance);
    const scale=max(1,distance/span);
    const along=clamp((scale*scale*(l1*l1-l2*l2)+distance*distance)/(2*distance),0,distance);
    const out=sqrt(max(0,l1*l1*scale*scale-along*along));
    if(contact&&out>.0001){
      // Rotate the elbow around the shoulder-to-wrist axis when the
      // original pole forces an impossible bend across the glove.
      point.set(0,-1,0).applyQuaternion(hand);
      reach.copy(axis).multiplyScalar(distance-along).addScaledVector(pole,-out);
      const tilt=reach.angleTo(point);
      if(tilt>.72){
        reach.copy(point).negate().addScaledVector(axis,point.dot(axis));
        const h=reach.length();
        if(h>.0001){
          reach.divideScalar(h);
          const arc=Math.atan2(axis.dot(palm.crossVectors(pole,reach)),clamp(pole.dot(reach),-1,1));
          const spin=smooth(tilt,.72,1.49)*smooth(out,.005,.047)*smooth(h,.03,.22);
          pole.applyAxisAngle(axis,arc*spin*contact.weight);
        }
      }
    }

    // Near opposition there are two valid elbow branches. Transport the
    // last bend plane through a continuous take to avoid an instant swap.
    // A seek, cut or change of grip track starts from the authored pole.
    if(contact){
      const dt=contact.frame-limb.gripFrame;
      const prior=limb.gripPole??=new V();
      if(contact.track===limb.gripTrack&&dt>0&&dt<=2&&out>.02){
        prior.addScaledVector(axis,-prior.dot(axis));
        if(prior.lengthSq()>.1){
          prior.normalize();
          const turn=Math.atan2(axis.dot(palm.crossVectors(prior,pole)),prior.dot(pole));
          const step=dt*(.96+.34*smooth(.19-out,0,.14));
          if(abs(turn)>step)pole.copy(prior).applyAxisAngle(axis,clamp(turn,-step,step));
        }
      }
      prior.copy(pole);
      limb.gripFrame=contact.frame;limb.gripTrack=contact.track;
    }else limb.gripTrack=null;
    elbow.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,out);
    end.lerpVectors(elbow,wrist,1/ratio);
    // Separate rotation about the forearm from bending at the wrist.
    // Keep pronation but soften extreme wrist angles in the older takes.
    point.set(0,-1,0).applyQuaternion(hand);
    reach.subVectors(wrist,elbow).normalize();
    const flex=point.angleTo(reach);
    if(flex>.73){
      const limit=.73+.317*Math.tanh((flex-.73)/.317);
      space.setFromUnitVectors(point,reach).slerp(identity,limit/flex);
      if(contact)space.slerp(identity,contact.weight);
      hand.premultiply(space);
    }
  }
  curlGlove(limb.mitt,curl,contact?.weight,contact?.angle);
  return hand;
}
