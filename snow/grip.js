import * as T from 'three';
import {deckProfile} from './deck.js?v=11';

const V=T.Vector3,Q=T.Quaternion;
const {clamp,smoothstep,lerp}=T.MathUtils;
const {abs}=Math;
const inv=new Q(),arm=new V(),matrix=new T.Matrix4();
const rim=new V(),normal=new V(),up=new V(),tangent=new V(),rel=new V();
const offset=new V(),incline=new Q(),roll=new V(0,0,1);
const sockets=[-1,1].map(()=>({weight:0,angle:0,point:new V(),rotation:new Q()}));

// Find the bottom of the real thumb pad on this glove size. Its three
// grip shapes interpolate in wrist space, so a fixed offset would float
// above the laminate on some hands and cut through the rocker on others.
const pad=new V();
function seatThumb(mitt,q,model,angle){
  const g=mitt.geometry,poses=g.morphAttributes.position;
  let ids=g.userData.thumb;
  if(!ids){
    // The opposed thumb occupies the bottom left of the glove atlas.
    ids=g.userData.thumb=[];
    const uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)if(uv.getY(i)>.73&&uv.getX(i)<.44)ids.push(i);
  }
  const {rise,rows}=deckProfile(model);
  const t=clamp((angle+.35)/.66,0,2),a=t>1?4:3;
  const p=poses[a].array,r=poses[a+1].array,f=t-(a-3);
  let gap=Infinity;
  for(const i of ids){
    const k=3*i;
    pad.set(lerp(p[k],r[k],f),lerp(p[k+1],r[k+1],f)+.275,lerp(p[k+2],r[k+2],f))
      .applyQuaternion(q).add(offset).add(rim);
    const x=Math.abs(pad.x*1000),z=pad.z*1000;
    let lo=0,hi=rows.length-1;
    while(hi-lo>1){
      const m=(lo+hi)>>1;
      if(rows[m][1]<z)lo=m;else hi=m;
    }
    const u=rows[lo],v=rows[hi],s=(z-u[1])/(v[1]-u[1]);
    if(s<0||s>1||x>lerp(u[0],v[0],s)-2)continue;
    gap=Math.min(gap,pad.y*1000-lerp(rise(u[1]),rise(v[1]),s)-15);
  }
  offset.y+=clamp(.07-gap,-6,5)*.001;
}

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
  const socket=railGrip(board,mitt,s,shoulder,side,key,follow,hemisphere);
  socket.frame=t;socket.track=cues;
  return socket;
}
export function railGrip(board,mitt,s,shoulder,side,key,follow,hemisphere=1){
  const socket=sockets[s<0?0:1];
  inv.copy(board.quaternion).invert();
  arm.subVectors(shoulder,board.position).applyQuaternion(inv);
  edge(board.userData.model||0,side,key,key);
  rel.subVectors(arm,rim);
  // Give the fingers space under the start of the rocker.
  const flex=abs(side)===1?smoothstep(abs(key),449,531):0;
  const angle=clamp(Math.atan2(rel.dot(normal),Math.max(.092,rel.dot(up))),lerp(-.265,.09,flex),lerp(.97,.67,flex));
  // Rotate around the pinch between thumb and fingers, not the wrist.
  // Side sign preserves handedness when the hand switches board edge.
  const q=socket.rotation.setFromRotationMatrix(matrix.makeBasis(
    normal.multiplyScalar(s),up,tangent.multiplyScalar(s)));
  // Matrix conversion can choose opposite quaternion signs on a
  // rounded tip and a square tip. Keep the same arc on both.
  if((side*s===-1?q.y:q.w)<0)q.set(-q.x,-q.y,-q.z,-q.w);
  q.multiply(incline.setFromAxisAngle(roll,-s*angle));
  offset.set(.032*s,.092,0).multiplyScalar(mitt.userData.fit).applyQuaternion(q);
  seatThumb(mitt,q,board.userData.model||0,angle);
  socket.point.copy(rim).add(offset).applyQuaternion(board.quaternion).add(board.position);
  q.premultiply(board.quaternion);
  socket.weight=follow;socket.hemisphere=hemisphere;
  socket.angle=angle;
  return socket;
}
