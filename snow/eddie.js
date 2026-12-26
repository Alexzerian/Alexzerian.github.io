import {pivotSpine} from './fabric.js?v=14';
import {curlGlove} from './gloves.js?v=14';
import {deckProfile} from './deck.js?v=14';
import {railGrip} from './grip.js?v=14';
import {motionBank,sampleMotion} from './takes.js?v=10';
import {resetHands,joinNeck,fitPose} from './skeleton.js?v=15';
import {articulate} from './speech.js?v=11';
import {bendJoint} from './seams.js?v=12';
import * as T from 'three';
import {clothing} from './tailor.js?v=14';
import {colorsFor,riders} from './roster.js?v=8';
import {createHead} from './eddie-head.js?v=14';
import {ease} from './motion.js?v=5';
const {PI,sin,cos,min,max,abs,sqrt}=Math;
const V=T.Vector3, mix=T.MathUtils.lerp;
const pivot=new V(),axis=new V(),unit=new T.Quaternion();
// Native UT_SIG clips from each rider's own Uber bank, in roster order.
// Each hand has [first frame, last, edge/tip, mm along it, grip] windows.
// Open the fingers before Mac and Psymon spin the board away. Keeping
// their grip through the throw would torque the wrist through half a turn.
const pins=[
  [[-4,11,2,-67,3,30,40,1,513,3,54,63,2,28,3],[5,10,-1,661,3,29,39,-1,420,2,55,63,-1,661,3]],
  [[65,82,1,347,3],[9,20,-2,-67,0,68,84,-1,317,0]],
  [[6,38,-1,-76,3],[5,40,1,-105,3,51,53,-1,-399,3]],
  [[-4,10,2,32,3],[]],
  [[24,41,1,-339,3,49,73,1,-350,3],[]],
  [[-4,9,-1,661,3,12,20,1,166,3,79,81,-1,196,0],[78,82,-1,-20,1]],
  [[-4,8,2,-51,0,16,35,-1,162,0,44,58,-1,-178,0,66,76,1,229,3],[10,24,-1,-112,0,36,47,1,-191,0,58,72,-1,176,3]],
  [[-4,21,2,29,0,48,51,1,-143,0],[16,24,-1,433,0,46,60,1,35,3]],
  [[8,36,-1,124,3],[-4,9,-2,-67,3,14,27,-1,-382,3,61,64,-1,-425,3]],
  [[],[-4,10,-1,-661,3]],
  [[57,71,1,-316,0],[9,23,-2,-64,0]],
  [[],[]]
];
// Standard grabs use the same board-space grip solver as the signature
// performances. The last twelve tracks cover the grounded riding poses.
const grips=new Map([
  ['Canadian',{n:0,peak:15,windows:[[],[11,21,-1,-18,3]]}],
  ['Chicken Salad',{n:1,peak:15,windows:[[],[7,22,1,-86,0]]}],
  ['Crail',{n:2,peak:19,windows:[[],[14,21,-1,576,3]]}],
  ['Experiment',{n:3,peak:15,windows:[[6,24,-1,426,0],[]]}],
  ['Flying Squirrel',{n:4,peak:17,windows:[[13,24,1,429,0],[12,24,1,-445,3]]}],
  ['Iguana',{n:5,peak:16,windows:[[],[10,18,-1,-661,3]]}],
  ['Indy',{n:6,peak:15,windows:[[],[6,19,-1,-167,3]]}],
  ['Japan',{n:7,peak:15,windows:[[5,21,-1,571,0],[]]}],
  ['Lein',{n:8,peak:16,windows:[[5,20,1,500,0],[]]}],
  ['Melon',{n:9,peak:15,windows:[[10,17,1,-170,0],[]]}],
  ['Method',{n:10,peak:17,windows:[[7,27,1,195,0],[]]}],
  ['Mute',{n:11,peak:16,windows:[[6,26,-1,-74,0],[]]}],
  ['Nose Grab',{n:12,peak:16,windows:[[6,24,2,-45,0],[]]}],
  ['Nuclear',{n:13,peak:15,windows:[[],[11,18,1,343,0]]}],
  ['Roast Beef',{n:14,peak:15,windows:[[],[9,22,1,-11,0]]}],
  ['Rocket',{n:15,peak:15,windows:[[4,18,-1,549,0],[]]}],
  ['Seatbelt Air',{n:16,peak:13,windows:[[10,17,-2,-23,0],[]]}],
  ['Slob Air',{n:17,peak:15,windows:[[13,22,-1,633,0],[]]}],
  ['Spaghetti',{n:18,peak:15,windows:[[],[8,23,-1,132,3]]}],
  ['Stiffy',{n:19,peak:15,windows:[[8,22,-1,25,0],[]]}],
  ['Stalefish',{n:20,peak:14,windows:[[],[6,17,1,6,3]]}],
  ['Stalemasky',{n:21,peak:15,windows:[[7,20,1,-18,3],[]]}],
  ['Swiss Cheese',{n:22,peak:14,windows:[[],[10,18,1,219,0]]}],
  ['Tail Grab',{n:23,peak:17,windows:[[],[6,20,-2,-67,3]]}]
]);
let signatures,neutral,edges;
export async function loadEdges(){
  try{
    const r=await fetch('/snow/edges.bin?v=ae0f906c2f');
    if(!r.ok)throw Error('Missing riding poses');
    const bank=motionBank(await r.arrayBuffer());
    if(bank.length!==36||bank.some(clip=>clip.channels!==66))throw Error('Incomplete riding poses');
    edges=bank;
  }catch(e){console.warn('Using fallback edge poses',e)}
}
export async function loadSignatures(){
  try{
    const r=await fetch('/snow/signatures.bin?v=60cb99486e');
    if(!r.ok)throw Error('Missing trick motions');
    const bank=motionBank(await r.arrayBuffer());
    if(bank.length!==pins.length+1)throw Error('Incomplete trick motions');
    neutral=bank.pop().decode().subarray(0,66);
    signatures=bank;
  }catch(e){console.warn('Using fallback board toss',e)}
}
// These three signatures stand on the deck outside the bindings.
// Match its width and length to the new boots during the toe steps only.
// The flips on either side retain the unmodified board trajectory.
const toe=new V(),support=new V(),relative=new V(),shift=new V();
const inverse=new T.Quaternion(),bootFrame=new T.Quaternion();
// Outer lugs, toe cap and heel of the boot last in gear.js.
const tread=[[-.211,.078,.006],[-.206,.017,.048],[-.186,.012,.066],
  [-.159,.007,.075],[-.106,.003,.076],[-.018,.001,.059],[.08,.003,.066],
  [.109,.004,.052],[.114,.005,.027]];
function footwork(index,f,board,limbs){
  const solo=index===9,slide=index===3;
  const amount=solo?ease(f,11,16)*(1-ease(f,50,54)):
    slide?ease(f,29,33)*(1-ease(f,56,60)):
    index===11?ease(f,17,21)*(1-ease(f,40,43)):0;
  if(!amount)return;
  inverse.copy(board.quaternion).invert();
  const count=solo?1:2;
  shift.set(0,0,0);
  for(let i=0;i<count;i++){
    const boot=limbs[i].boot;
    toe.set(0,0,slide||solo?-.165:-.04).applyQuaternion(boot.quaternion).add(boot.position);
    shift.add(toe);
  }
  shift.divideScalar(count).sub(board.position).applyQuaternion(inverse);
  // Keep Seeiah's longitudinal slide. Kaori pivots on one foot while
  // Brodi walks both feet to the tip before he kicks into the backflip.
  shift.z-=slide?T.MathUtils.clamp(shift.z,-.4,.4):solo?.595:.565;
  const {rise}=deckProfile(board.userData.model||0);
  let gap=Infinity;
  for(let i=0;i<2;i++){
    const boot=limbs[i].boot;
    relative.subVectors(boot.position,board.position).applyQuaternion(inverse);
    bootFrame.multiplyQuaternions(inverse,boot.quaternion);
    for(const [z,h,w] of tread)for(let x=-w;x<=w;x+=w){
      support.set(x,h,z).applyQuaternion(bootFrame).add(relative);
      const d=support.z-shift.z;
      if(abs(d)<.792&&abs(support.x-shift.x)<.128){
        gap=min(gap,support.y-.015-.001*rise(1000*d));
      }
    }
  }
  if(Number.isFinite(gap)){
    shift.y=gap-.002;
    board.position.addScaledVector(shift.applyQuaternion(board.quaternion),amount);
  }
}
// Targets stay in board coordinates while the whole rider spins.
// Hip position, chest attitude, and the rail or tip for each glove.
// A signed 1 denotes an edge, a signed 2 the rounded nose or tail.
const grabs={
  Indy:               [[-.088,.456,-.01],[.132,2.348,1.323],null,[-1,-38],[-.789,.229,.16]],
  Melon:              [[.163,.474,-.178],[1.03,2.34,-.56],[1,25],null,[.84,-.2,-.21]],
  'Tail Grab':        [[.091,.493,.284],[1.12,.85,-.478],[2,10],null,[.14,-.24,-.79]],
  'Flying Squirrel':  [[.26,.49,0],[0,1.57,-2.23],[1,455],[1,-455],[.67,-.17,-.64]],
  Nuclear:            [[.262,.442,-.08],[-1.11,-.141,-.914],null,[1,-456],[1.011,-1.168,.2]]
};
// Wrist and elbow control offsets for the approach, in board space.
const tossGrip=[-1,0];
const passes={
  Indy:[-0.542,0.216,-0.349,0.156,-0.587,0.511],
  Melon:[0.223,0.066,0.063,0.008,0.05,0.132],
  toss:[0.205,-0.032,-0.13,-0.048,0.122,-0.059]
};
// Settle onto the edge before pressing back up off the snow.
const skid=t=>ease(1-t,0,.21)*ease(t,.04,.41);
// The centre of rotation follows the mass of the rider, not the deck.
// Both the close rig and its distant counterpart use the same pivot.
export function orientRider(root,s){
  const down=s.impact?skid(s.impact):0;
  const swing=down*(.49+1.85*ease(1-(s.impact||0),.025,.68));
  root.rotation.set(s.pitch*(1-down),s.yaw+swing,-.21*s.turn-(s.impact?1.31*down:.91*s.fall),'YXZ');
  if(s.freeRide&&s.grind){
    root.rotation.set(s.pitch,s.heading,0,'YXZ');
    root.rotateY(s.yaw-s.heading);
  }
  if(down)root.position.y+=down*(.235+.19*sin(PI*ease(1-s.impact,.08,.42)));
  const arch=edges?0:s.squirrel||0,cross=edges?0:s.nuclear||0;
  if(s.spin||s.flip||arch>.001||cross>.001){
    pivot.set(.22*arch,.72-.335*arch-.24*cross,-.12*cross);
    root.position.add(axis.copy(pivot).applyQuaternion(root.quaternion));
    root.rotateY(s.spin+arch*1.31);root.rotateX(s.flip+.88*cross);
    if(arch>.001)root.rotateZ(2.67*arch);
    if(cross>.001)root.rotateZ(-.49*cross);
    root.position.sub(axis.copy(pivot).applyQuaternion(root.quaternion));
  }
}

export function createAthlete(index=0,alternate=0) {
  const profile=colorsFor(riders[index],alternate);
  const rig=clothing(profile,alternate);
  const {root,hips,board,limbs,torso}=rig;
  const head=createHead(index);
  head.name='Head';root.add(head);rig.head=head;
  // Riders with uncovered eyes blink independently. The two intervals
  // have different lengths and the upper lid closes faster than it opens.
  const expression=new Float32Array(23),weights=head.children[0].morphTargetInfluences;
  const glance=3.62+.216*((index*7)%8);
  function blink(time){
    if(!root.visible)return;
    const t=(time+index*3.173)%(glance*1.93);
    const phase=t>glance?t-glance:t;
    weights[0]=weights[1]=phase<.18?ease(phase,0,.068)*(1-ease(phase,.086,.18)):0;
  }
  root.name=profile.name;
  root.scale.setScalar(profile.height);
  // Solve both segments in the local space of the feet or torso. Keeping a
  // preferred pole direction prevents knee pops at full extension.
  const down=new V(0,-1,0),along=new V(),pole=new V(),dir=new V(),mid=new V(),a=new V(),b=new V();
  const frame=new T.Quaternion(),inv=new T.Quaternion(),vertical=new V(0,1,0);
  function segment(mesh,p,q,len) {
    dir.subVectors(q,p);
    mesh.position.copy(p);
    mesh.scale.y=dir.length()/len;
    mesh.quaternion.setFromUnitVectors(down,dir.normalize().applyQuaternion(inv)).premultiply(frame);
  }
  function chain(top,low,l,m,yaw) {
    frame.setFromAxisAngle(vertical,yaw);inv.copy(frame).invert();
    along.subVectors(b,a);
    const length=along.length(),isArm=l<.4;
    const d=min(l+m,max(isArm?(l+m)*.32:.18,length));
    if(length<1e-6)along.set(0,-1,0);
    else along.divideScalar(length);
    if(isArm)b.copy(a).addScaledVector(along,d);
    pole.addScaledVector(along,-pole.dot(along)).normalize();
    const forward=(l*l-m*m+d*d)/(2*d);
    mid.copy(a).addScaledVector(along,forward).addScaledVector(pole,sqrt(max(0,l*l-forward*forward)));
    segment(top,a,mid,l);segment(low,mid,b,m);
  }
  const presentHand=new V(),tucked=new V(),offset=new V(),gripPoint=new V();
  const stance=[.273,.214,.165,.256,.36,.235,.153,.263,.282,.164,.25,.29][index];
  function idle(time,focus=1,present=0,portrait=0) {
    resetHands(limbs);
    board.visible=false;
    board.position.set(0,0,0);board.rotation.set(0,0,0);
    const t=time+index*2.55,a1=sin(t*2.26),a2=cos(t*2.26);
    const groove=sin(t*4.52+.6),beat=.5+.5*groove;
    const sits= [1,4,6].includes(index)?1:0;
    const low= [8,11].includes(index)?1:0;
    const sit=sits*(1-ease(focus,.06,.74))*(1-present);
    const rest=low*(1-ease(focus,.1,.83))*(1-present);
    const bob=(index===0?.057:.025)*mix(beat,.5,.73*portrait);
    const sway=(1-present)*(.04+focus*.07)*a1;
    const turn=(.17*a2-.39)*focus+.14*a1;
    const salute=focus*(1-portrait)*(.5+.5*sin(t*2.08-.5))**4;
    hips.position.set(sway+.04*present,.976-bob-.351*sit-.725*rest,.036+.425*sit+.13*rest);
    hips.rotation.set(0,.42*turn-.45*present,0);
    torso.rotation.set(.03-.14*sit-.15*rest-.045*beat+.265*present,
      turn*.94-.31*present,-.066*a1+.16*present,'ZXY');
    pivotSpine(rig);
    head.position.set(0,.541,-.041).applyQuaternion(torso.quaternion).add(torso.position);
    head.rotation.set(.045+.045*sin(t*4.52)+.047*present,.14*a2+.07*turn+.22*present,.047*sin(t*2.26+.5)-.05*present,'ZXY');
    if(index){
      head.rotation.x-=.052+.022*present;
      head.rotation.y+=.037*sin(t*1.27)*focus;
      blink(time);
    }
    head.scale.setScalar(1.11);
    for(const {s,thigh,calf,boot,upper,lower,mitt} of limbs){
      const wide=mix(stance,.285,present);
      const shift=rest?-.3*rest:0;
      boot.position.set(s*(wide-.125*rest),.005,s*.091-.12*sit+shift);
      boot.rotation.set(-sit*.14,-s*.245+s*.032*a1,s*.14*rest);
      a.set(s*.102,-.066,0).applyQuaternion(hips.quaternion).add(hips.position);
      b.copy(boot.position);b.y+=.138;
      pole.set(s*(.34+rest*6),0,-1);
      chain(thigh,calf,.424,.427,-s*.155);
      a.set(s*.159*profile.girth,.403,0).applyQuaternion(torso.quaternion).add(torso.position);
      const wave=max(0,s*a1), side=wave*.19*focus;
      let dx=.116+side,dy=-.502+.12*wave-.012*a2,dz=-.124-.105*wave;
      if(index===0) {
        dx=.125+.133*wave;
        dy=-.457+.232*wave+.058*groove;
        dz=-.184-.135*a2-.196*wave;
        if(s<0) {dy+=.64*salute;dx+=.066*salute;dz-=.08*salute}
      }else if(index===2||index===3||index===9) {
        if(s===1){dx=.055;dy=-.355;dz=-.035}
        else {dx=.192+.136*a2;dy+=.85*salute;dz=-.24}
      }else if(index===7||index===10){
        dx+=.084;dy+=.14*salute;dz=-.152-.15*salute;
      }else if(index===5){dy=-.155+.09*a2;dz=-.354;dx=-.09}
      b.copy(a).add(offset.set(s*dx,dy,dz));
      if(sit)b.lerp(tucked.set(.19*s,.785,-.022),sit);
      if(rest)b.lerp(tucked.set(.26*s,.375,-.285),rest);
      presentHand.copy(a).add(offset.set(s*(s<0?.452:.32),s<0?-.098:-.322,s<0?-.286:.05));
      b.lerp(presentHand,present);
      pole.set(s*.64,-.78,.24);
      chain(upper,lower,.309,.299,torso.rotation.y);
      curlGlove(mitt,.315+.048*groove-.18*salute-.11*present);
      if(root.visible)bendJoint(upper,lower);
    }
    if(root.visible){joinNeck(rig);rig.drape()}
  }
  const sample=new Float32Array(66),hold={windows:pins[index],frame:0};
  // The game can enter a special from any turn or airborne stance. Carry
  // that pose into the opening beats instead of jumping to a canned idle.
  let transition;
  const layer=new Float32Array(66);
  function overlay(track,seconds,loop,weight){
    if(weight<=0)return;
    sampleMotion(edges[track],seconds,loop,layer);
    for(let i=0;i<66;i++){
      let d=layer[i]-sample[i];
      if(i>=3&&(i<60||i>=63))d-=2*PI*Math.round(d/(2*PI));
      sample[i]+=weight*d;
    }
  }
  function edgeCycle(time,turn,crouch,land,shove){
    sampleMotion(edges[24],time,true,sample);
    const flex=min(1,crouch+land*.97);
    overlay(25,time,true,flex);
    // Bend into the edge as pressure builds. Sample the actual turn
    // transition instead of replaying its release on a held direction.
    const side=turn>0?1:0,edge=ease(abs(turn),0,.94);
    const t=.09+.30*edge;
    overlay(26+side,t,false,edge*(1-flex));
    overlay(28+side,t,false,edge*flex);
    overlay(shove<0?34:35,.355*abs(shove),false,abs(shove));
  }
  function signature(clip,amount,ground=false){
    const f=hold.frame;
    if(!ground)sampleMotion(clip,f/30,false,sample);
    const grip=ground?null:hold;
    // HeadSpin 2 Poseur includes an extra turn in each ankle-local X
    // curve during the spin. Keep the pelvis rotation, unwind just the
    // boots so both soles continue to follow their respective shins.
    if(!ground&&index===5&&f>66){
      const wrap=2*PI*min(1,(f-66)/6);
      sample[48]-=wrap;sample[57]-=wrap;
    }
    if(amount===1){
      fitPose(rig,sample,{ground,riding:true,hold:grip});
      return;
    }
    if(!transition){
      const pieces=[hips,torso,head,board];
      for(const l of limbs)pieces.push(l.thigh,l.calf,l.boot,l.upper,l.lower);
      transition=pieces.map(piece=>({piece,p:new V(),q:new T.Quaternion(),y:1}));
    }
    for(const t of transition){
      t.p.copy(t.piece.position);t.q.copy(t.piece.quaternion);t.y=t.piece.scale.y;
    }
    // Delay sleeve/waist deformation until the final joint positions.
    const visible=root.visible;
    root.visible=false;
    fitPose(rig,sample,{prior:ground?null:neutral,mix:amount,ground,riding:true,hold:grip,power:amount});
    root.visible=visible;
    for(const {piece,p,q,y} of transition){
      piece.position.lerp(p,1-amount);
      // Finish turning before opposing upper-arm rotations can cross
      // the 180-degree boundary and select the other elbow arc.
      piece.quaternion.slerp(q,1-ease(amount,0,.8));
      piece.scale.y=mix(y,piece.scale.y,amount);
    }
    pivotSpine(rig);
    for(const {s,thigh,calf,boot,upper,lower,mitt} of limbs){
      if(!boot.userData.free){
        boot.position.set(.012,.028,-s*.276).applyQuaternion(board.quaternion).add(board.position);
        boot.quaternion.setFromAxisAngle(vertical,PI/2+s*.21).premultiply(board.quaternion);
      }
      // Reconnect the elbow and knee after rotating each segment.
      lower.position.set(0,-.309*upper.scale.y,0).applyQuaternion(upper.quaternion).add(upper.position);
      calf.position.set(0,-.424*thigh.scale.y,0).applyQuaternion(thigh.quaternion).add(thigh.position);
      dir.set(0,.137,.024).applyQuaternion(boot.quaternion).add(boot.position).sub(calf.position);
      calf.scale.y=dir.length()/.427;
      along.copy(down).applyQuaternion(calf.quaternion);
      calf.quaternion.premultiply(frame.setFromUnitVectors(along,dir.normalize()));
      const inv=1/lower.scale.y;
      mitt.parent.scale.y=inv;mitt.parent.position.y=.275*(inv-1);
      mitt.quaternion.slerp(unit,1-amount);
      mitt.position.set(0,.275,0).applyQuaternion(mitt.quaternion);mitt.position.y-=.275;
      if(visible)bendJoint(upper,lower);
    }
    if(visible){joinNeck(rig);rig.drape()}
  }
  let lastTime=-1,lastType,handWeight=0;
  function pose({time=0,turn=0,crouch=0,air=0,grab=0,land=0,speed=0,grind=0,
    grabType='Indy',shovePose=0,brace=0,fall=0,impact=0,release=0,braking=0,squirrel=0,nuclear=0}={}) {
    // Release an old edge before crossing to a new one. Slow or
    // discontinuous samples (including a restart) reset the transfer.
    const dt=time-lastTime;
    if(dt<=0||dt>.24||grab<.001)handWeight=grab;
    else if(grabType!==lastType&&handWeight>.001){
      grabType=lastType;
      handWeight=max(0,min(grab,handWeight-10.6*dt));
    }else handWeight=min(grab,handWeight+7.3*dt);
    lastType=grabType;lastTime=time;grab=handWeight;
    resetHands(limbs);
    blink(time);
    head.scale.setScalar(1.11);
    board.visible=true;
    let clip=release>0&&release<1&&signatures?.[index],amount=0;
    const grip=edges&&!release&&grab>.001&&air>.02&&!impact&&grips.get(grabType);
    const snow=edges&&!release&&!grip&&!impact&&!grind?
      ease(speed,2,8)*(1-ease(air,.005,.63))*(1-brace)*(1-fall)*(1-braking):0;
    if(edges)squirrel=nuclear=0;
    if(grip){
      clip=edges[grip.n];
      hold.frame=grip.peak*ease(grab,0,.94);
      hold.windows=grip.windows;
      // Experiment kicks a single boot off. All other standard grabs
      // retain both bindings, even while blending in from the tuck.
      hold.freeSide=grabType==='Experiment'?1:0;
      amount=ease(grab,.01,.74)*ease(air,.035,.45);
      if(amount===1){signature(clip,1);return}
      grab=0;
    }else if(clip){
      hold.windows=pins[index];
      hold.freeSide=null;
      const end=clip.frames-1,f=hold.frame=release*end;
      amount=ease(f,0,4)*(1-ease(f,end-6,end));
      if(amount===1){
        signature(clip,amount);
        footwork(index,f,board,limbs);
        return;
      }
      release=0;
    }
    if(snow>.999){
      edgeCycle(time,turn,crouch,land,shovePose);
      signature(null,1,true);
      return;
    }
    const pace=min(1,speed/23),rock=.016*sin(time*3.6)*pace;
    const toss=ease(release,0,.24)*(1-ease(release,.754,.995));
    // The hips stay across the bindings. On a straight run the shoulders
    // square up down the hill and the wrists fold behind the waist. A carve,
    // takeoff or hard check brings both arms back out for balance.
    const carving=ease(abs(turn),.055,.71),skidding=impact?skid(impact):0;
    const riding=pace*(1-air)*(1-brace)*(1-grind)*(1-fall);
    const tuck=ease(speed,6.4,15.4)*(1-air)*(1-carving)*(1-brace)*
      (1-grind)*(1-fall)*(1-braking)*(1-land);
    const cross=turn*riding,check=braking*(1-air);
    const bend=min(1,.57*tuck+.42*crouch+.36*air+.72*grab+.91*land+.46*carving+
      .37*check+.25*grind+brace*.68+toss*.71+skidding);
    const tail=grabType==='Tail Grab';
    const arch=squirrel>.001,reach=nuclear>.001;
    hips.position.set(.074+.083*turn+.077*bend-.14*toss-.06*tuck,.942-.268*bend-.129*grab+.015*sin(time*2.6)+.1*toss,
      -.046*pace+rock+.141*grab*(tail?1:-.6)-.038*tuck+.075*check);
    hips.rotation.set(0,1.48-.15*turn-.13*tuck,0);
    if(skidding)hips.position.lerp(tucked.set(.188,.757,0),skidding);
    if(arch)hips.position.lerp(tucked.set(.274,.556,0),squirrel);
    if(reach)hips.position.lerp(tucked.set(.103,.558,-.15),nuclear);
    torso.rotation.set(-.12-.13*pace-.28*bend+.12*grab+.29*toss-.56*tuck-.096*brace+.23*check,
      .973-.29*turn-.13*air+.035*sin(time*2.8)-.57*brace+.38*grab-.54*tuck-.25*carving+.22*check,
      .14-.42*turn*(1-grab)+.52*grab+.046*pace+.32*toss-.088*tuck-.21*cross,'ZXY');
    if(skidding){
      torso.rotation.x=mix(torso.rotation.x,-.09,skidding);
      torso.rotation.y=mix(torso.rotation.y,1.5,skidding);
      torso.rotation.z=mix(torso.rotation.z,.84+.35*ease(1-impact,.18,.46),skidding);
    }
    if(arch){
      torso.rotation.x=mix(torso.rotation.x,0,squirrel);
      torso.rotation.y=mix(torso.rotation.y,1.55,squirrel);
      torso.rotation.z=mix(torso.rotation.z,-1.68,squirrel);
    }
    if(reach){
      torso.rotation.x=mix(torso.rotation.x,-1.06,nuclear);
      torso.rotation.y=mix(torso.rotation.y,.42,nuclear);
      torso.rotation.z=mix(torso.rotation.z,-.26,nuclear);
    }
    // Set the weight over the grasp before the hand closes. Keeping the
    // knees fitted to both planted heels prevents a stretched forearm
    // when the snowboarder reaches for a tip.
    const target=grabs[grabType],crouching=target?ease(grab,.006,.63)*(1-toss):0;
    if(crouching){
      hips.position.lerp(offset.fromArray(target[0]),crouching);
      hips.rotation.y=mix(hips.rotation.y,1.48,crouching);
      tucked.fromArray(target[1]);
      torso.rotation.set(mix(torso.rotation.x,tucked.x,crouching),
        mix(torso.rotation.y,tucked.y,crouching),mix(torso.rotation.z,tucked.z,crouching),'ZXY');
    }
    pivotSpine(rig);
    head.position.set(0,.54,-.051).applyQuaternion(torso.quaternion).add(torso.position);
    head.rotation.set(-.026-.12*pace+.038*sin(time*1.9)-.36*toss-.19*tuck,
      .13-.55*turn+.67*grab+.91*toss+.13*cross,.052-.19*turn+.28*grab,'ZXY');
    if(skidding){
      head.rotation.x=mix(head.rotation.x,-.16,skidding);
      head.rotation.y=mix(head.rotation.y,1.26,skidding);
      head.rotation.z=mix(head.rotation.z,1.2,skidding);
    }
    if(arch){
      head.rotation.x=mix(head.rotation.x,.03,squirrel);
      head.rotation.y=mix(head.rotation.y,1.44,squirrel);
      head.rotation.z=mix(head.rotation.z,-2.1,squirrel);
    }
    if(reach){
      head.rotation.y=mix(head.rotation.y,.27,nuclear);
      head.rotation.x=mix(head.rotation.x,-.8,nuclear);
      head.rotation.z=mix(head.rotation.z,.32,nuclear);
    }
    if(crouching){
      frame.setFromAxisAngle(vertical,-.58).premultiply(torso.quaternion);
      head.quaternion.slerp(frame,crouching*.68);
    }
    // Boots leave the bindings. The hand tracks a point on the moving deck,
    // so the same motion works under every spin, flip and camera angle.
    const style=index%3,rotation=(index%2?1:-1)*2*PI*ease(release,.294,.714);
    const arc=sin(PI*release);
    const rise=ease(release,.047,.235)*(1-ease(release,.765,.957));
    const catching=ease(release,.115,.233)*(1-ease(release,.29,.37))+
      ease(release,.63,.711)*(1-ease(release,.765,.885));
    const roll=style===0?-1.8:style===1?-1.38:-1.55;
    const offsetZ=style===0?-.238-.29*sin(rotation):style===1?-.322:-.214;
    board.rotation.set(style===2?-rotation:rotation,
      (style===0?.115:style===1?.035:-.115)*toss,roll*rise,'YXZ');
    board.position.set(-.625*toss,(.715+arc*.22+(style===1?.035:-.087)*cos(rotation))*rise,offsetZ*toss);
    gripPoint.set(0.01,0.198,-0.004).applyQuaternion(board.quaternion).add(board.position);
    if(toss)gripPoint.add(tucked.set(0.106,0.141,-0.49));
    for(const {s,thigh,calf,boot,upper,lower,mitt} of limbs){
      const kick=style===0?.313:.235;
      boot.position.set(.012+(.077-.04*s)*toss,.028+(kick+.094*s)*toss,-s*(.276+.097*toss));
      boot.rotation.set(s*.42*toss,PI/2+s*.21-.32*toss,.33*toss);
      a.set(s*.104,-.076,.016).applyQuaternion(hips.quaternion).add(hips.position);
      b.set(0,.137,.024).applyQuaternion(boot.quaternion).add(boot.position);
      pole.set(-1,.49*crouching,-s*.29);
      chain(thigh,calf,.424,.427,PI/2+s*.19);
      a.set(s*.164*profile.girth,.404,0).applyQuaternion(torso.quaternion).add(torso.position);
      const balance=max(air,grind,carving*.83,check*.86);
      const lift=balance*.274-s*turn*.12+land*.13;
      b.copy(a).add(offset.set(-.105+s*(.14+.19*balance),-.481+lift,-s*(.213+.183*balance)));
      if(tuck){
        tucked.set(s*.097,.117+s*.049,.197+.016*s).applyQuaternion(torso.quaternion).add(torso.position);
        b.lerp(tucked,tuck);
      }
      if(brace)b.lerp(tucked.set(s*.33,.97,-.615),brace);
      if(skidding){
        const spread=1-ease(1-impact,.26,.486);
        b.lerp(tucked.set(.318-.49*spread,1.04,-s*(.32+.29*spread)),skidding);
      }
      if(toss){
        if(s===1)b.lerp(gripPoint,toss);
        else b.lerp(tucked.set(.141,1.22+.095*arc,.414),toss);
      }
      pole.set(s*.49,-.38,.27-s*.485);
      if(tuck)pole.lerp(tucked.set(s*.77,-.32,.21).applyQuaternion(torso.quaternion),tuck);
      // In a board toss, catch the near rail before and after the free
      // spin. During regular grabs both boots stay in their bindings.
      const pinch=s>0&&catching?tossGrip:crouching&&target[s<0?2:3];
      const pressure=s>0&&catching?catching:ease(grab,.21,.697)*(1-toss);
      const close=ease(pressure,0,catching?.775:.81);
      const socket=pinch&&close?railGrip(board,mitt,s,a,pinch[0],pinch[1],close):null;
      if(socket){
        b.lerp(socket.point,close);
        // Sweep around the knee and binding as the hand enters or
        // releases a centre grab. The offset vanishes at contact.
        const swing=4*close*(1-close);
        const route=catching?passes.toss:passes[grabType];
        if(route)b.addScaledVector(offset.fromArray(route),swing*(catching?.2:1));
        if(catching){
          const releaseArc=1-ease(catching,.63,1);
          b.addScaledVector(offset.set(-1,0,0).applyQuaternion(board.quaternion),.101*releaseArc*close);
          pole.lerp(offset.set(.01,-.34,-.58),close);
        }else{
          const away=.163*close*(1-ease(pressure,.71,1));
          if(abs(pinch[0])===1)b.x+=pinch[0]*away;
          else{b.z+=pinch[0]*.5*away;b.y+=.565*away}
          offset.fromArray(target[4]);offset.z*=s;
          pole.lerp(offset,close);
        }
        if(route)pole.addScaledVector(offset.fromArray(route,3),swing);
      }else if(crouching&&!pinch){
        // Let the free arm balance the reach on the opposite side.
        b.lerp(offset.set(s*.404,.06,-.356).applyQuaternion(torso.quaternion).add(a),crouching);
        pole.lerp(offset.set(s*.43,-.33,.33).applyQuaternion(torso.quaternion),crouching);
      }
      // The glove pivots inside the forearm cuff, 24 mm above its end.
      chain(upper,lower,.309,.275,torso.rotation.y);
      if(socket){
        mitt.quaternion.copy(lower.quaternion).invert().multiply(socket.rotation).slerp(unit,1-close);
        mitt.position.set(0,.275,0).applyQuaternion(mitt.quaternion);mitt.position.y-=.275;
      }
      curlGlove(mitt,.31-.23*balance+.16*tuck,socket?.weight,socket?.angle);
      if(root.visible&&!clip)bendJoint(upper,lower);
    }
    if(clip)signature(clip,amount);
    else if(snow>.001){
      edgeCycle(time,turn,crouch,land,shovePose);
      signature(null,snow,true);
    }else if(root.visible){joinNeck(rig);rig.drape()}
  }
  // Stage dialogue uses the existing two-bone chains. Feet stay planted
  // while the weight shifts, one hand leads, and the eyes follow the reply.
  function perform(time,side,mood,beat,intensity,speech){
    idle(time,.88,0,1);
    const t=time+index*.63,h=sin(2.7*t),j=sin(4.8*t);
    const answer=side!==0,up=mood==='win',down=mood==='lose',jab=mood==='foe';
    const rise=up?ease(beat,.12,.64)*(1-ease(beat,.75,1.05)):0;
    const slump=down?ease(beat,.04,.49):0;
    const syllable=speech?.actor===index?speech.jaw:0;
    const accent=intensity*(.62+.27*j+.11*syllable);
    const driver=side||(index%2?1:-1);
    hips.position.x=.025*h+driver*.033*intensity;
    torso.rotation.set(.038+.22*slump-.11*rise+.08*accent,
      side*(.08+.13*accent)+.047*h,-.061*driver*accent+.022*h,'YXZ');
    pivotSpine(rig);
    head.position.set(0,.541,-.041).applyQuaternion(torso.quaternion).add(torso.position);
    head.rotation.set(-.06+.062*j*intensity-.32*slump+.145*rise-.065*syllable,
      side*(.39+.063*h)+.04*h,-.03*h+driver*(jab?.085:-.05)*accent,'YXZ');
    head.scale.setScalar(1.035);
    for(const {s,thigh,calf,boot,upper,lower,mitt} of limbs){
      a.set(s*.102,-.066,0).applyQuaternion(hips.quaternion).add(hips.position);
      b.copy(boot.position);b.y+=.138;
      pole.set(s*.38,0,-1);chain(thigh,calf,.424,.427,-s*.155);
      a.set(s*.159*profile.girth,.403,0).applyQuaternion(torso.quaternion).add(torso.position);
      const lead=s===driver;
      const lift=rise*(lead?1:.68+.2*h);
      const gesture=lead&&!down?accent:accent*.21;
      const extend=gesture*(jab?.39:answer?.27:.19);
      const x=.115+.028*h+.15*lift+(jab?-.17:.065)*gesture;
      const y=-.47+.034*j+1.02*lift+gesture*(jab?.46:.39)*(1-lift);
      const z=-.14-.11*lift-extend*(1-lift)-slump*.14;
      b.copy(a).add(offset.set(x*s,y,z).applyQuaternion(torso.quaternion));
      pole.set(s*(.65+.4*lift),-.84,.16+.48*lift);
      chain(upper,lower,.309,.299,torso.rotation.y);
      curlGlove(mitt,.32+.57*lift+(jab?.51:-.31)*gesture+.07*slump);
      bendJoint(upper,lower);
    }
    talk(speech);
    joinNeck(rig);rig.drape();
  }
  function dispose(){
    const materials=new Set();
    root.traverse(o=>{if(o.isMesh&&!o.userData.deckShared){o.geometry.dispose();materials.add(o.material)}});
    for(const m of materials)m.dispose();
    root.removeFromParent();
  }
  function talk(clip,face=null){articulate(head,clip?.actor===index?clip:null,face)}
  function wear(variant=0){
    rig.wear(variant);
    head.userData.changeBand?.(variant);
  }
  wear(alternate);
  idle(0);
  return {...rig,head,expression,blink,idle,pose,perform,talk,wear,dispose};
}
