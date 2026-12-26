import * as T from 'three';
import {deckProfile} from './deck.js?v=10';

const V=T.Vector3,Q=T.Quaternion;
const {clamp,smoothstep,lerp}=T.MathUtils;
const {abs}=Math;
const inv=new Q(),arm=new V(),matrix=new T.Matrix4();
const rim=new V(),normal=new V(),up=new V(),tangent=new V(),rel=new V();
const offset=new V(),incline=new Q(),roll=new V(0,0,1);
const sockets=[-1,1].map(()=>({weight:0,angle:0,point:new V(),rotation:new Q()}));

// Cues are measured in the board's local space. They identify the
// contact interval and side for each hand. Keep that side throughout
// the grip, even as a spinning deck crosses the original wrist track.
// Evaluate the same sidecut and rocker as the printed laminate, in mm.
function edge(model,side,x,z){
  const {rows,rise}=deckProfile(model);
  const tip=abs(side)===2;
  let X,Z,nx,nz;
  if(tip){
    const sign=side/2;
    X=clamp(x,-67,67);
    const i=side>0?rows.length-1:0,di=-sign;
    let j=i;
    while(abs(X)>rows[j+di][0]&&abs(j-i)<10)j+=di;
    const a=rows[j],b=rows[j+di],t=clamp((abs(X)-a[0])/(b[0]-a[0]),0,1);
    Z=lerp(a[1],b[1],t);
    nz=sign;nx=model===1&&sign===1?0:X*.0071;
  }else{
    Z=clamp(z,-665,665);
    let i=1;
    while(rows[i][1]<Z)i++;
    const a=rows[i-1],b=rows[i],s=(b[0]-a[0])/(b[1]-a[1]);
    X=side*(a[0]+s*(Z-a[1]));nx=side;nz=-s;
  }
  rim.set(X,rise(Z)+7.5,Z).multiplyScalar(.001);
  up.set(0,1,(rise(Z-2)-rise(Z+2))*.25).normalize();
  normal.set(nx,0,nz);
  normal.addScaledVector(up,-normal.dot(up)).normalize();
  tangent.crossVectors(normal,up).normalize();
}

export function boardGrip(board,limb,shoulder,grasp,weight){
  const {s,mitt}=limb;
  const socket=sockets[s<0?0:1];
  const cues=grasp.windows[s<0?0:1],t=grasp.frame;
  let follow=0,side,key,hemisphere;
  for(let i=0;i<cues.length;i+=5){
    const start=cues[i],end=cues[i+1],middle=(start+end)*.5;
    // During a transfer, both hands may travel past the centre. The
    // old lock must reach zero before the next edge can take over.
    const a=i?Math.max(start-3.5,(start+cues[i-4])*.5):start-3.5;
    const b=i+5<cues.length?Math.min(end+3.5,(end+cues[i+5])*.5):end+3.5;
    const w=smoothstep(t,a,Math.min(middle,start+1))*
      (1-smoothstep(t,Math.max(middle,end-1),b));
    if(w>follow){
      side=cues[i+2];key=cues[i+3];follow=w;
      hemisphere=cues[i+4]&(t<middle?1:2)?-1:1;
    }
  }
  follow*=weight;
  if(follow<.0001)return null;
  inv.copy(board.quaternion).invert();
  arm.subVectors(shoulder,board.position).applyQuaternion(inv);
  edge(board.userData.model||0,side,key,key);
  rel.subVectors(arm,rim);
  const angle=clamp(Math.atan2(rel.dot(normal),Math.max(.092,rel.dot(up))),-.31,.97);
  // Rotate around the pinch between thumb and fingers, not the wrist.
  // Side sign preserves handedness when the hand switches board edge.
  const q=socket.rotation.setFromRotationMatrix(matrix.makeBasis(
    normal.multiplyScalar(s),up,tangent.multiplyScalar(s)));
  // Matrix conversion can choose opposite quaternion signs on a
  // rounded tip and a square tip. Keep the same arc on both.
  if((side*s===-1?q.y:q.w)<0)q.set(-q.x,-q.y,-q.z,-q.w);
  q.multiply(incline.setFromAxisAngle(roll,-s*angle));
  offset.set(.032*s,.092,0).multiplyScalar(mitt.userData.fit).applyQuaternion(q);
  socket.point.copy(rim).add(offset).applyQuaternion(board.quaternion).add(board.position);
  q.premultiply(board.quaternion);
  socket.weight=follow;socket.hemisphere=hemisphere;
  socket.angle=angle;
  return socket;
}
