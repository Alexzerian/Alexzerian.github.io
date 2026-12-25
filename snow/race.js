import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createRider} from './rider.js?v=4';
import {makeRun} from './ride.js?v=4';

const {abs,min,max,sin,cos}=Math;
const rivals=[
  {lane:-2.8,pace:12.6,period:12.5,burst:1.35,colors:[0x06d7e7,0x93fef7,0x006785,0xfcf39b,0x154b67]},
  {lane: 2.5,pace:14.2,period:15.5,burst:1.15,colors:[0xed246d,0xff96d3,0x992055,0xffdf6b,0x41235b]},
  {lane: 5.1,pace:10.9,period:18.2,burst: .75,colors:[0xc3ed1b,0xfdff75,0x62912b,0x78ffcb,0x43592f]}
];

// Pose one shared rig sequentially and copy each pose to a set of bones.
// A rigid weight per garment keeps bindings, glasses and seams intact while
// rendering each opponent in one draw, sharing all but the color buffer.
function makeTeam(group) {
  const rig=createRider(), parts=rig.root.children;
  const geometry=mergeGeometries(parts.map((part,index)=>{
    const geo=part.geometry, n=geo.attributes.position.count;
    const bones=new Uint8Array(n*4), weights=new Uint8Array(n*4);
    for(let i=0;i<n*4;i+=4) {bones[i]=index;weights[i]=255}
    geo.setAttribute('skinIndex',new T.BufferAttribute(bones,4));
    geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
    return geo;
  }));
  const fabric=new T.MeshStandardMaterial({roughness:.68,vertexColors:true});
  const color=new T.Color(), original=geometry.attributes.color;
  const base=[0xf84b12,0xff8024,0xa5250c,0xfec861,0xe7e7df];
  const palette=new Int8Array(original.count);
  for(let i=0;i<palette.length;i++)
    palette[i]=base.indexOf(color.fromBufferAttribute(original,i).getHex());

  return ({colors})=>{
    const suit=new T.BufferGeometry();
    for(const [key,attr] of Object.entries(geometry.attributes))suit.setAttribute(key,attr);
    const cloth=original.clone(), dyes=colors.map(c=>new T.Color(c));
    for(let i=0;i<palette.length;i++){
      const dye=dyes[palette[i]];
      if(dye)cloth.setXYZ(i,dye.r,dye.g,dye.b);
    }
    suit.setAttribute('color',cloth);
    const mesh=new T.SkinnedMesh(suit,fabric);
    const bones=parts.map(()=>new T.Bone());
    mesh.add(...bones);
    mesh.bind(new T.Skeleton(bones));
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.75,0),1.7);
    mesh.receiveShadow=true;
    mesh.visible=false;
    group.add(mesh);
    function pose(state) {
      rig.pose(state);
      for(let i=0;i<bones.length;i++){
        const bone=bones[i],part=parts[i];
        bone.position.copy(part.position);
        bone.quaternion.copy(part.quaternion);
        bone.scale.copy(part.scale);
      }
    }
    return {mesh,pose};
  };
}

export function createRace(group,track) {
  const suit=makeTeam(group);
  const bots=rivals.map(profile=>({...profile,...suit(profile),run:makeRun(track,profile.lane)}));
  const pivot=new T.Vector3(0,.72,0),axis=new T.Vector3();
  function reset() {
    for(const b of bots) {
      b.run.reset();
      b.run.state.speed=b.pace;
      b.mesh.visible=false;
      b.air=0;
      b.passSide=Math.sign(b.lane);
    }
  }

  function step(dt,player) {
    for(let i=0;i<bots.length;i++) {
      const b=bots[i], s=b.run.state;
      if(s.finished)continue;
      const t=s.time,phase=t*(.81+.15*i)+2*i;
      const gap=(s.progress-player.progress)*b.run.limit;
      // Give the rider room to pass. Commit to one side until clear so
      // steering close to another board never causes rapid lane changes.
      let lane=b.lane+sin(phase)*1.35+sin(phase*.42)*1.1;
      if(abs(gap)>10)b.passSide=Math.sign(s.offset-player.offset)||Math.sign(b.lane);
      else if(s.onBranch===player.onBranch){
        const room=3.2*(1-abs(gap)/10);
        const shift=room-(lane-player.offset)*b.passSide;
        if(shift>0)lane+=shift*b.passSide;
      }
      for(const other of bots) {
        if(other===b)continue;
        const o=other.run.state;
        const fore=abs(o.progress-s.progress)*b.run.limit;
        if(fore<7) {
          const side=Math.sign(b.lane-other.lane);
          lane+=side*max(0,1.85-(lane-o.offset)*side)*(1-fore/7);
        }
      }
      let turn=max(-.44,min(.44,(lane-s.offset)*.25+s.offset*.043));
      b.air=s.grounded?0:b.air+dt;
      const cycle=(t+i*3.6)%b.period;
      // Different lines and takeoffs, using the player's charge and landing
      // rules. Save a burst for clear snow instead of boosting in freefall.
      const duck=(cycle>3.6&&cycle<4.35)||(i===1&&t<1.2);
      const grab=b.air>.14 && cycle<b.period*(.83-i*.16);
      if(grab && b.air<.84 && abs(gap)>10)turn=i===1?-.87:.87;
      // Chasing racers spend more of their earned boost on the straights.
      const chase=gap<-(8+i*9) && cycle<b.period*(1-i*.24);
      const boost=s.grounded && s.charge>0 && (chase||(cycle>6 && cycle<6+b.burst && gap<42));
      b.run.step(dt,{turn,duck,grab,boost});
    }
  }

  function draw(player) {
    for(const b of bots) {
      const {mesh}=b,s=b.run.state;
      const dx=s.x-player.x,dy=s.y-player.y,dz=s.z-player.z;
      const range=dx*dx+dy*dy+dz*dz;
      const behind=dx*sin(player.heading)+dz*cos(player.heading);
      mesh.visible=!s.finished && range<95*95 && behind<5;
      if(!mesh.visible)continue;
      mesh.castShadow=range<14*14;
      b.pose(s);
      mesh.position.set(s.x,s.y+.025,s.z);
      // Yield the last metre to the player as the chase camera passes.
      if(range<64) {
        const side=dx*cos(player.heading)-dz*sin(player.heading);
        const room=min(1.1,max(0,behind+2),max(0,5-abs(dy)));
        if(abs(side)<room) {
          const move=room*b.passSide-side;
          mesh.position.x+=move*cos(player.heading);
          mesh.position.z-=move*sin(player.heading);
        }
      }
      mesh.rotation.set(s.pitch,s.yaw,-.21*s.turn,'YXZ');
      if(s.spin||s.flip) {
        mesh.position.add(axis.copy(pivot).applyQuaternion(mesh.quaternion));
        mesh.rotateY(s.spin);mesh.rotateX(s.flip);
        mesh.position.sub(axis.copy(pivot).applyQuaternion(mesh.quaternion));
      }
    }
  }

  function place(player) {
    let rank=1;
    for(const b of bots) {
      const s=b.run.state;
      if(s.progress>player.progress || (s.finished&&player.finished&&s.time<player.time))rank++;
    }
    return rank;
  }
  reset();
  return {reset,step,draw,place};
}
