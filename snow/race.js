import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {plain,spineWeight} from './fabric.js?v=14';
import {createAthlete,orientRider} from './eddie.js?v=14';
import {makeRun} from './ride.js?v=14';
import {makeGrinder} from './rails.js?v=14';
import {riders,statsFor,boards} from './roster.js?v=8';

const {abs,min,max,sin,cos,PI}=Math;
const lanes=[-5.4,-3.6,-1.8,1.8,3.6];
const seeding=[1,7,3,4,5,6,8,9,2,10,11,0];
const clamp=(x,lo,hi)=>max(lo,min(hi,x));

// Keep the rider's actual jacket, trousers and sleeve textures at race
// distance. Tailor constructs each piece from two regular grids, followed
// by any small trim. Sample both grids down to a few rings, keeping their
// seams, normals and artwork aligned even when the outfit changes.
function coarseCloth(source,columns,rows) {
  if(!source.index)return;
  const indices=source.index.array;
  const {grid,rest}=source.userData;
  const stride=grid?grid[0]+1:indices[2]-1,step=(stride-1)*6;
  if(!grid&&(stride<3||indices[0]!==0||indices[1]!==stride))return;
  let rings=grid?grid[1]:0;
  if(!grid)while(indices[step*rings]===rings*stride)rings++;
  const panel=(rings+1)*stride;
  if(panel*2>source.attributes.position.count)return;
  const n=(columns+1)*(rows+1)*2;
  const geometry=new T.BufferGeometry(),faces=[];
  for(const k of ['position','normal','uv','color','facing']) {
    const a=source.getAttribute(k);
    if(!a)return;
    geometry.setAttribute(k,new T.BufferAttribute(new Float32Array(n*a.itemSize),a.itemSize));
  }
  const attributes=Object.entries(geometry.attributes);
  let j=0;
  for(let b=0;b<2;b++)for(let y=0;y<=rows;y++)for(let x=0;x<=columns;x++,j++){
    const vertex=b*panel+Math.round(y/rows*rings)*stride+Math.round(x/columns*(stride-1));
    for(const [k,a] of attributes)a.copyAt(j,rest?.[k]||source.attributes[k],vertex);
    if(x&&y)faces.push(j-columns-2,j-1,j,j-columns-2,j,j-columns-1);
  }
  geometry.setIndex(faces);
  return geometry;
}

// The near pants use a continuous seat, shared gusset and closed legs.
// Decimate along those same loops and keep the original shared vertices.
// Skin the result once on the GPU instead of fitting all the folds per frame.
function distantPants({geometry:source,base,sides}){
  const geometry=new T.BufferGeometry(),keys=[],ids=new Map(),faces=[];
  const vertex=k=>{
    if(!ids.has(k)){ids.set(k,keys.length);keys.push(k)}
    return ids.get(k);
  };
  for(let side=0;side<sides.length;side++){
    const rows=sides[side];
    let prior;
    for(const j of [2,5,8,11,12,15,18,21,24,28,31,34,38,43,48,51,53]){
      const row=rows[j].filter((_,k)=>k%4===0).map(vertex);
      if(prior){
        const n=prior.length===row.length&&j>12?row.length:prior.length-1;
        for(let k=0;k<n;k++){
          const next=(k+1)%prior.length,a=prior[k],b=row[k],c=prior[next],d=row[next];
          if(side===0)faces.push(a,b,c,b,d,c);
          else faces.push(a,c,b,c,d,b);
        }
      }
      prior=row;
    }
  }
  for(const k of ['position','uv','facing','color']){
    const attr=k==='position'?new T.BufferAttribute(base,3):source.attributes[k];
    const a=new T.BufferAttribute(new Float32Array(keys.length*attr.itemSize),attr.itemSize);
    for(let j=0;j<keys.length;j++)a.copyAt(j,attr,keys[j]);
    geometry.setAttribute(k,a);
  }
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const bones=new Uint8Array(keys.length*4),weights=new Uint8Array(keys.length*4);
  const ease=T.MathUtils.smoothstep;
  keys.forEach((key,j)=>{
    const x=base[key*3],d=-base[key*3+1];
    const bend=ease(d,-.028,.246),side=ease(x,-.096,.096),knee=ease(d,.323,.677);
    const hip=Math.round(255*(1-bend)),calf=Math.round(255*knee);
    const left=Math.round((255-hip-calf)*(1-side));
    bones.set([1,4,9,x<0?5:10],j*4);
    weights.set([hip,left,255-hip-left-calf,calf],j*4);
  });
  geometry.setAttribute('skinIndex',new T.BufferAttribute(bones,4));
  geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
  return geometry;
}

// Two draws per distant racer, one for fabric and one for accessories.
// Copy the transformed joints from the close rig so changing detail level
// never resets the animation or pops the rider out of a grab.
function silhouette(actor,profile,deck,material) {
  const {i,girth,glove}=profile;
  const skull=[0x8e410f,0xc59b66,0xa67e53,0x241c21,0xbd5423,0x73351f,
    0x652b6e,0x139cca,0x224791,0x171323,0x241b1a,0x9f7244][i];
  const skin=[0xd9a379,0xf2bb92,0xd39268,0x8f5036,0xe3aa91,0xe4a47d,
    0xeab290,0xa85e3d,0xe5a77e,0xeeaf86,0xb87c5a,0xd89a64][i];
  const leather=[0x428632,0xdbedff,0xefcfbf,0x591862,0x624039,0x682127,
    0x15172a,0x121627,0xe0e6f5,0xe54676,0x232121,0x262534][i];
  const dark=0x14182b;
  const parts=[],clothes=[],bones=[],color=new T.Color();
  let fabric;
  function skinPart(g) {
    const n=g.attributes.position.count;
    const indices=new Uint8Array(4*n),weights=new Uint8Array(4*n);
    for(let j=0;j<n;j++) {
      const bone=bones.length-1;
      const hip=bone===2?Math.round(255*(1-spineWeight(g.attributes.position.getY(j)))):0;
      indices[j*4]=bone;weights[j*4]=255-hip;
      indices[j*4+1]=1;weights[j*4+1]=hip;
    }
    g.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
    return plain(g);
  }
  function joint(node,width,height) {
    bones.push(new T.Bone());
    if(node)for(const child of node.children)if(child.material?.map){
      const geometry=coarseCloth(child.geometry,width,height);
      if(!geometry)continue;
      fabric=child.material;
      clothes.push(skinPart(geometry));
    }
  }
  function add(g,tint,x,y,z) {
    g.translate(x,y,z);
    const n=g.attributes.position.count;
    const colors=new Float32Array(3*n);
    color.set(tint);
    for(let j=0;j<n;j++)color.toArray(colors,j*3);
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    parts.push(skinPart(g));
  }
  const puff=(c,x,y,z,w,h,d)=>add(new T.SphereGeometry(1,8,6).scale(w,h,d),c,x,y,z);
  const box=(c,x,y,z,w,h,d)=>add(new T.BoxGeometry(w,h,d),c,x,y,z);
  const dot=(c,x,y,z,w,h,d)=>add(new T.SphereGeometry(1,6,4).scale(w,h,d),c,x,y,z);
  joint(); // bindings and deck
  // Follow the camber and rising tips even in silhouette so a board seen
  // edge-on stays curved as the rider crosses the detail threshold.
  const deckShape=new T.BoxGeometry(.25,.017,1.62,1,1,12);
  const points=deckShape.attributes.position,palette=boards[deck].colors;
  for(let j=0;j<points.count;j++){
    const z=abs(points.getZ(j)),tip=clamp((z-.54)/.27,0,1);
    const w=z<.61?1+.2*(z/.61)**2:1.2*Math.sqrt(max(.03,1-((z-.61)/.2)**2));
    points.setX(j,points.getX(j)*w);
    points.setY(j,points.getY(j)+.08*tip*tip);
  }
  deckShape.computeVertexNormals();
  add(deckShape,palette[4],0,.009,0);
  const paint=deckShape.attributes.color;
  for(let j=0;j<paint.count;j++){
    const z=abs(points.getZ(j));
    color.set(palette[z>.76?3:z>.6?1:4]).toArray(paint.array,j*3);
  }
  joint(); // hips
  clothes.push(distantPants(actor.pants));
  joint(actor.torso,6,8);
  add(new T.CylinderGeometry(.05,.069,.138,8).scale(girth,1,1.12),skin,0,.526,-.022);
  if([3,4,5,8,9].includes(i)){
    const wool={3:0xeee5df,4:0xd6b788,5:0xc8ad8a,8:0x252535,9:0x107e9a};
    const collar=new T.TorusGeometry(.128,i===3?.058:.043,5,11).rotateX(PI/2+.23);
    add(collar.scale(girth,1,.69),wool[i],0,.481,.023);
  }
  joint(); // head
  const wide=i===4?1.18:1;
  // The suit atlas includes both views of the head. The two halves
  // share an equator and use the existing fabric material and draw.
  if(fabric){
    const [cx,cy,w,h]=[
      [413,118,34,40],[409,93,39,46],[407,92,38,49],[401,96,36,46],
      [393,89,49,56],[402,88,39,49],[398,87,36,46],[402,86,42,51],
      [407,89,38,46],[398,88,37,47],[401,87,39,46],[399,89,39,47]
    ][i];
    for(const front of [true,false]){
      const face=new T.SphereGeometry(1,8,6,front?PI:0,PI);
      const p=face.attributes.position;
      for(let j=0;j<p.count;j++){
        const u=front?cx-p.getX(j)*w:1128+p.getX(j)*w*.92;
        const v=front?cy-p.getY(j)*h:85-p.getY(j)*46;
        face.attributes.uv.setXY(j,u/1536,1-v/1024);
      }
      const tint=new Float32Array(3*p.count).fill(1);
      face.setAttribute('color',new T.BufferAttribute(tint,3));
      face.scale(.081*wide,.107,front?.111:.098).translate(0,.103,-.004);
      clothes.push(skinPart(face));
    }
  }else puff(skin,0,.103,-.021,.076*wide,.109,.09);
  if(i===0){
    puff(skull,0,.18,.083,.185,.171,.148);
    box(0xea2437,0,.175,-.064,.163,.05,.071);
  }else{
    // Carry the individual silhouettes into the two-draw rig. A sloping
    // rim leaves the forehead open and covers the nape under each cap.
    const hat=i===4||i===7||i===8;
    const cap=new T.SphereGeometry(1,9,6),p=cap.attributes.position;
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),y=p.getY(j),z=p.getZ(j);
      const h=hat?.13:.113;
      const depth=hat?.124:.11;
      const edge=(hat?.129:.117)-z*(hat?.052:.067);
      p.setXYZ(j,x*(hat?.108:.095)*wide,edge+max(h*y,-.012*y),z*depth+.008);
    }
    cap.computeVertexNormals();
    add(cap,skull,0,0,0);
    if(i===2)dot(skull,0,.097,.119,.055,.17,.052);
    else if(i===3)dot(skull,0,.253,.022,.061,.054,.065);
    else if(i===6||i===10){
      for(let j=-2;j<=2;j++)add(new T.ConeGeometry(.034,.096,5).rotateZ(-j*.32),
        skull,j*.04,.246-j*j*.009,0);
    }else if(i===9){
      for(const s of [-1,1]){
        dot(skull,s*.085,.21,.04,.034,.038,.04);
        dot(0xf75189,s*.084,.209,0,.019,.016,.011);
      }
    }else if(i!==4){
      if(hat)dot(0x332322,0,.058,.056,.086,.061,.052);
      else dot(skull,0,.10,.067,.098,.095,.069);
    }
    if(i===4||i===7)for(const s of [-1,1])dot(i===4?0xb29474:dark,
      s*.106,.094,.004,.023,i===4?.06:.04,.037);
  }
  for(const arm of actor.limbs){
    joint(arm.thigh,5,5);
    joint(arm.calf,5,6);
    joint();
    add(new T.CylinderGeometry(1,1,.045,8).scale(.074,1,.162),0xd7c9ad,0,.032,-.043);
    puff(leather,0,.088,-.04,.074,.077,.159);
    joint(arm.upper,4,5);
    joint(arm.lower,4,4);
    add(new T.CylinderGeometry(.047,.044,.08,8),dark,0,-.24,0);
  }
  // Keep the two wrist bones after both legs. At distance the glove
  // reduces to its padded shell, a curved grip and an opposed thumb.
  for(const {s} of actor.limbs){
    joint();
    puff(glove,0,-.054,0,.033,.078,.054);
    dot(glove,-s*.02,-.122,0,.029,.047,.049);
    dot(dark,-s*.031,-.063,-.049,.024,.04,.022);
  }
  const geometry=mergeGeometries(parts);
  const mesh=clothes.length
    ?new T.SkinnedMesh(mergeGeometries([geometry,mergeGeometries(clothes)],true),[material,fabric])
    :new T.SkinnedMesh(geometry,material);
  mesh.name=profile.name+' · distant';
  mesh.add(...bones);mesh.bind(new T.Skeleton(bones));
  for(const [s,bone] of [[-1,4],[1,9]]){
    mesh.skeleton.boneInverses[bone].makeTranslation(-s*.104,.076,-.016);
    mesh.skeleton.boneInverses[bone+1].makeTranslation(-s*.104,.5,-.016);
  }
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.8,0),1.51);
  mesh.scale.setScalar(profile.height);
  function follow(actor) {
    const joints=[actor.board,actor.hips,actor.torso,actor.head];
    for(const arm of actor.limbs)joints.push(arm.thigh,arm.calf,arm.boot,arm.upper,arm.lower);
    for(let j=0;j<joints.length;j++){
      const p=joints[j],bone=bones[j];
      bone.position.copy(p.position);
      bone.quaternion.copy(p.quaternion);
      bone.scale.copy(p.scale);
    }
    for(let j=0;j<2;j++){
      const {lower,mitt}=actor.limbs[j],bone=bones[joints.length+j];
      bone.position.set(0,-.275*lower.scale.y,0).applyQuaternion(lower.quaternion).add(lower.position);
      bone.quaternion.copy(lower.quaternion).multiply(mitt.quaternion);
      bone.scale.setScalar(mitt.userData.fit);
    }
  }
  return {mesh,follow};
}

export function createRace(parent,track,spawn) {
  const group=new T.Group(),fabric=new T.MeshStandardMaterial({roughness:.78,vertexColors:true});
  group.name='Race field';parent.add(group);
  const reserve=new Map(),proxies=new Map();
  const bots=lanes.map(lane=>({lane,run:makeRun(track,lane),grinder:makeGrinder(track)}));
  const ids=[],roots=[];
  let round=0;
  function reset({rider=0,heat=0,solo=false,circuit=false,partners}={}) {
    ids.length=roots.length=0;
    group.clear();group.visible=!solo;
    if(solo)return;
    round=clamp(heat,0,2);
    // The recorded quarterfinal has Elise, Moby, Zoe, Luther and Marisol.
    const draw=circuit&&rider===0?[1,7,6,4,2,5,8,9,3,10,11]:seeding.filter(id=>id!==rider);
    // A single event has five opponents. Make room for the selected
    // rider's recorded cast without disturbing the circuit bracket.
    if(!circuit&&partners){
      let slot=bots.length-1;
      for(const id of partners){
        if(draw.indexOf(id)<bots.length)continue;
        while(slot>=0&&partners.has(draw[slot]))slot--;
        if(slot<0)break;
        draw[slot--]=id;
      }
    }
    for(let i=0;i<bots.length;i++){
      const b=bots[i],id=draw[(round*4+i)%draw.length];
      const profile=riders[id],deck=round===2&&i<3?1:(id+round)%4;
      const key=id*4+deck;
      if(!spawn&&!reserve.has(id))reserve.set(id,createAthlete(id));
      b.actor=spawn?spawn(id):reserve.get(id);
      b.actor.changeBoard(deck);
      if(!proxies.has(key))proxies.set(key,silhouette(b.actor,profile,deck,fabric));
      b.low=proxies.get(key);
      b.actor.root.visible=b.low.mesh.visible=false;
      group.add(b.actor.root,b.low.mesh);
      ids.push(id);roots.push(b.actor.root);
      b.run.reset(statsFor(profile,deck));
      b.grinder.reset();
      b.ahead=null;b.touching=false;b.hits=0;b.hitAt=-10;b.passSide=Math.sign(b.lane);
      b.close=true;b.period=13.9+(id*3%7)*.92-2*round;
      b.skill=[.67,.49,.21,.34,.58][i]+round*.15;
      b.fork=b.run.forks[[[0,5,4,5,4],[1,3,4,0,4],[2,3,1,0,4]][round][i]];
    }
  }
  function step(dt,player){
    if(!ids.length)return;
    for(let i=0;i<bots.length;i++){
      const b=bots[i],s=b.run.state;
      if(s.finished)continue;
      const t=s.time,phase=t*(.81+.12*i)+2*i;
      const d=s.progress*b.run.limit;
      const gap=d-player.progress*b.run.limit;
      let lane=b.lane+min(1,t*.33)*(sin(phase)*1.39+sin(phase*.43)*1.09);
      // Commit to a passing side before closing the gap, then leave space
      // for both boards instead of oscillating around the player's line.
      if(abs(gap)>11)b.passSide=Math.sign(s.offset-player.offset)||Math.sign(b.lane);
      else if(s.onBranch===player.onBranch){
        const room=3.2*(1-abs(gap)/11);
        lane+=max(0,room-(lane-player.offset)*b.passSide)*b.passSide;
      }
      let clear=!(player.grind&&abs(gap)<6);
      for(const other of bots){
        if(other===b)continue;
        const o=other.run.state;
        const fore=abs(o.progress-s.progress)*b.run.limit;
        if(fore<7&&s.onBranch===o.onBranch){
          if(o.grind)clear=false;
          // Pass on the free side of a grinding rival. Returning to a
          // preferred lane here would cut straight through their board.
          const side=(o.grind&&Math.sign(s.offset-o.offset))||Math.sign(b.lane-other.lane);
          lane+=side*max(0,1.85-(lane-o.offset)*side)*(1-fore/7);
        }
      }
      let turn=clamp((lane-s.offset)*.212+s.offset*.037,-.44,.44);
      const cycle=(t+i*3.6)%b.period;
      // The field earns charge from real jumps and uses the same boost,
      // landing and shortcut rules as the player. Finalists tuck earlier
      // and spend a larger share of the race on aggressive racing lines.
      const duck=cycle>3.34&&cycle<4.19+1.02*b.skill||i===1&&t<.66;
      const grab=(s.airtime>.15||s.grind>.3)&&cycle<b.period*(.51+b.skill*.53);
      if(grab&&!s.grind&&s.airtime<.64&&!s.guide&&abs(gap)>8)turn=i%2?-.91:.91;
      if(b.fork&&d<=b.fork.start&&d>b.fork.start-13)turn=b.fork.side;
      const chase=gap<-(9+i*7)&&cycle<b.period*(.42+b.skill*.58);
      const burst=cycle>4.1&&cycle<4.1+b.skill*(5.2+round*2.5);
      const boost=s.grounded&&s.charge>0&&(chase||burst);
      const controls={turn,duck,grab,boost};
      b.run.step(dt,controls);
      b.grinder.step(dt,s,controls,clear);
    }
  }
  // Require spatial proximity too. The progress ranking can change when
  // riders take separate forks on opposite sides of the mountain.
  function passing(player){
    let nearby=null,best=9*9,close=0;
    for(let i=0;i<ids.length;i++){
      const b=bots[i],s=b.run.state,prev=b.ahead;
      b.ahead=s.progress>player.progress;
      const d=(s.x-player.x)**2+(s.y-player.y)**2+(s.z-player.z)**2;
      const contact=d<.92&&!b.touching&&s.grounded&&player.grounded;
      b.touching=d<(b.touching?2.25:.92);
      if(prev===null||s.finished||s.onBranch!==player.onBranch)continue;
      if(contact&&player.time-b.hitAt>2){
        b.hitAt=player.time;b.hits++;
      }
      if(d<3.2**2&&player.grounded&&s.grounded)close++;
      if(d<best&&(contact||prev!==b.ahead)){
        best=d;nearby={rider:ids[i],ahead:b.ahead,contact,pan:clamp((s.offset-player.offset)*.16,-.79,.79)};
      }
    }
    return nearby||(close?{close}:null);
  }
  function draw(player,brace=0,clock=player.time,speech=null) {
    if(!ids.length||!group.visible)return;
    for(let i=0;i<bots.length;i++) {
      const b=bots[i],s=b.run.state;
      const dx=s.x-player.x,dy=s.y-player.y,dz=s.z-player.z;
      const range=dx*dx+dy*dy+dz*dz;
      const behind=dx*sin(player.heading)+dz*cos(player.heading);
      const visible=!s.finished&&range<112*112&&behind<5;
      b.close=range<(b.close?22*22:18*18);
      b.actor.root.visible=visible&&b.close;
      b.low.mesh.visible=visible&&!b.close;
      if(!visible)continue;
      b.actor.pose({...s,time:clock+i*.877,brace});
      if(b.close)b.actor.talk(speech);
      if(!b.close)b.low.follow(b.actor);
      const mesh=b.close?b.actor.root:b.low.mesh;
      mesh.position.set(s.x,s.y+.025,s.z);
      // Keep the chase camera clear at the pinch points in a tight pack.
      if(range<64) {
        const side=dx*cos(player.heading)-dz*sin(player.heading);
        const room=min(1.1,max(0,behind+2),max(0,5-abs(dy)));
        if(abs(side)<room) {
          const move=room*b.passSide-side;
          mesh.position.x+=move*cos(player.heading);
          mesh.position.z-=move*sin(player.heading);
        }
      }
      orientRider(mesh,s);
    }
  }

  function place(player) {
    if(!ids.length)return 1;
    let rank=1;
    for(const b of bots) {
      const s=b.run.state;
      if(s.progress>player.progress||(s.finished&&player.finished&&s.time<player.time))rank++;
    }
    return rank;
  }
  const progress=i=>bots[i].run.state.progress;
  // The chase/boost factor doubles as the pre-race aggression rating.
  const aggression=i=>bots[i].skill;
  function rival(){
    let found=-1,hits=1;
    for(let i=0;i<ids.length;i++)if(bots[i].hits>hits){hits=bots[i].hits;found=ids[i]}
    return found;
  }
  // Temporarily isolate the two close rigs for a shot. draw() restores
  // normal near/far visibility the instant the field returns.
  function isolate(id){
    let other=null;
    for(let i=0;i<ids.length;i++){
      const b=bots[i];b.low.mesh.visible=false;
      b.actor.root.visible=ids[i]===id;
      if(ids[i]===id)other=b.actor;
    }
    return other;
  }
  return {reset,step,draw,place,group,ids,bots,roots,progress,passing,aggression,rival,isolate};
}
