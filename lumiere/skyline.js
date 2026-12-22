import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

import {fitWipers} from './wipers.js';
import {detailSkyline} from './detail.js';

const PI=Math.PI, TAU=2*PI;
const V=T.Vector3;
const box=(w,h,d,r)=>new RoundedBoxGeometry(w,h,d,2,r);
const drum=(r,h)=>new T.CylinderGeometry(r,r,h,48).rotateX(PI/2);
const hoop=(r,t)=>new T.TorusGeometry(r,t,8,72);

// One wrapping relief map per set of tyres. The V coordinates follow the
// lathe profile from the outer bead across the shoulder and tread blocks.
function tyreSurface(){
  const canvas=document.createElement('canvas'), w=2048, h=512;
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(1,0,0,-1,0,h);
  const tone=ctx.createLinearGradient(0,0,0,h);
  for(const [t,v] of [[0,46],[.08,144],[.2,183],[.32,151],[.4,103],[.63,117],[.85,40],[1,32]])
    tone.addColorStop(t,'rgb('+v+','+v+','+v+')');
  ctx.fillStyle=tone;
  ctx.fillRect(0,0,w,h);
  for(let i=0;i<w;i+=4) {
    ctx.fillStyle='#0b0b0b32'; ctx.fillRect(i,39,1,79);
  }
  for(let y of [31,45,102,118,130,202,244,253,262]) {
    ctx.fillStyle='#272727'; ctx.fillRect(0,y,w,2);
    ctx.fillStyle='#eeeeee'; ctx.fillRect(0,y+2,w,1);
  }
  // Interlocking shoulders. Add one block beyond each edge for the seam.
  for(let i=-1;i<=80;i++) {
    const u=w*i/80;
    for (let side of [-1,1]){
      ctx.save();
      ctx.translate(u+(side===1?11:0),256);
      ctx.scale(1,side);
      ctx.beginPath();
      ctx.moveTo(0,1);ctx.lineTo(6,10);ctx.lineTo(12,23);ctx.lineTo(17,104);
      ctx.lineTo(13,104);ctx.lineTo(7,24);ctx.lineTo(2,12);
      ctx.fillStyle='#171717'; ctx.fill();
      ctx.beginPath();ctx.moveTo(16,20);ctx.lineTo(19,63);ctx.lineTo(22,94);
      ctx.strokeStyle='#262626';ctx.lineWidth=1.6;ctx.stroke();
      ctx.restore();
    }
  }
  ctx.translate(0,148);
  ctx.scale(-1,-1);
  ctx.textAlign='center';ctx.textBaseline='middle';
  for (const x of [-w*.25,-w*.75]){
    ctx.font='italic 900 49px Arial';
    ctx.fillStyle='#383838';ctx.fillText('SPORT',x+2,72);
    ctx.fillStyle='#f2f2f2';ctx.fillText('SPORT',x,75);
    ctx.font='bold 23px Arial';
    ctx.fillText('245 / 40 ZR 17',x-232,76);
    ctx.fillText('RADIAL    TUBELESS',x+242,76);
    ctx.font='bold 15px Arial';ctx.fillText('OUTSIDE',x+393,82);
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=T.RepeatWrapping;
  map.anisotropy=4;
  return map;
}
const tread=tyreSurface();

// All four wheels share these local-space parts. +Z faces out, the axle
// runs through the origin and the tyre rests at the old contact height.
function wheel(M, envMap) {
  const group=new T.Group();
  const bins=new Map();
  function put(m,geo) {
    if (!bins.has(m)) bins.set(m,[]);
    bins.get(m).push(geo.index?geo.toNonIndexed():geo);
  }
  const bead=new T.MeshStandardMaterial({color:0xc4c5ca,metalness:.85,roughness:.22,envMap,envMapIntensity:1.7});
  const sidewall=new T.MeshStandardMaterial({color:0x2b2b32,map:tread,bumpMap:tread,
    bumpScale:.0018,metalness:.05,roughness:.375,envMapIntensity:1.42,envMap});
  M.wheelFinishes=[sidewall,bead];
  const inset=new T.MeshStandardMaterial({color:0x08090d,roughness:.72});
  const profile=[[.217,.079],[.229,.085],[.247,.086],[.275,.081],[.294,.071],
    [.307,.054],[.315,.03],[.317,.014],[.317,-.124],[.31,-.151],[.292,-.172],
    [.254,-.183],[.217,-.175],[.212,-.12],[.212,.067],[.217,.079]];
  const tyre = new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),80).rotateX(PI/2);
  sidewall.side=T.DoubleSide;
  put(sidewall,tyre);
  for (const [r,h] of [[.238,.085],[.248,.086],[.272,.082],[.28,.079]])
    put(M.tire,hoop(r,.0013).translate(0,0,h));
  // Valve stems tucked just inside the rolled outer lip.
  put(inset,drum(.004,.015).translate(.059,.185,.079));
  put(bead,drum(.0044,.006).translate(.059,.185,.088));
  put(M.rim,new T.CylinderGeometry(.219,.218,.172,72,1,true).rotateX(PI/2).translate(0,0,-.014));
  put(M.rim,hoop(.219,.008).translate(0,0,.079));
  put(bead,hoop(.223,.0017).translate(0,0,.083));
  put(M.rim,hoop(.206,.003).translate(0,0,.075));
  // Machined rotor face with a dark hub and concentric wear lines.
  put(M.brake,drum(.165,.019).translate(0,0,.017));
  put(inset,drum(.09,.009).translate(0,0,.025));
  for(const r of [.104,.123,.153,.162])
    put(bead,new T.TorusGeometry(r,.00065,4,48).translate(0,0,.0267));
  put(M.rim,drum(.053,.048).translate(0,0,.043));
  put(bead,drum(.026,.008).translate(0,0,.069));
  put(bead,drum(.019,.006).translate(0,0,.074));
  for (let j=0;j<10;j++) {
    const a=TAU*j/10;
    // Concave forged spokes taper where they meet the rim.
    const spoke=box(.030,.183,.025,.005), pos=spoke.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const y=pos.getY(i),t=y/.183+.5;
      pos.setXYZ(i,pos.getX(i)*(1.-.62*t)+.009*Math.sin(PI*t),y+.128,pos.getZ(i)+.049+.021*Math.sin(t*2.1));
    }
    spoke.computeVertexNormals();
    put(M.rim,spoke.rotateZ(a));
    if(j%2===0) {
      put(inset,drum(.009,.007).translate(0,.039,.066).rotateZ(a+PI/10));
      put(bead,new T.CylinderGeometry(.0057,.0057,.012,6).rotateX(PI/2).translate(0,.039,.069).rotateZ(a+PI/10));
    }
    for(let i=0;i<4;i++) put(inset,new T.CircleGeometry(.0033,7).translate(0,.128+.018*(i%2),.027).rotateZ(a+i*.145));
  }
  for(const [mat,parts] of bins) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.receiveShadow=mesh.castShadow=true;
    group.add(mesh);
  }
  return group;
}
export function fitSkyline(root,M,lit,envMap) {
  M.rim.color.setHex(0x474857);
  M.rim.roughness=.245;
  M.rim.metalness=.68;
  M.rim.envMapIntensity=2.65;
  M.brake.color.setHex(0x555a67);
  M.brake.metalness=.78;
  M.brake.roughness=.34;
  M.caliper.color.setHex(0x982123);
  M.paint.clearcoatRoughness=.059;
  M.paint.roughness=.228;
  M.paint.metalness=.62;
  M.paint.envMapIntensity=2.52;
  M.glass.clearcoatRoughness=.076;
  if(!lit) {
    M.paint.color.setHex(0x0965d6);
    M.paint.emissive.setHex(0x001238);
    M.paint.emissiveIntensity=.17;
    M.glass.opacity=.94;
    M.glass.roughness=.117;
    M.glass.clearcoat=.95;
    M.glass.color.setHex(0x132632);
    M.glass.envMapIntensity=3.14;
    M.glass.emissiveIntensity=.3;
    M.interior.color.setHex(0x171824);
  }
  const rollers=[];
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material===M.rim||o.material===M.tire||o.material===M.brake||o.material===M.caliper)
      o.visible=false;
    if(!lit && o.parent.name==='jpnumberplate002') o.visible=false;
  });
  const template=wheel(M,envMap);
  for(const s of [-1,1]) {
    for(const x of [1.284,-1.3215]) {
      const mount=new T.Group(), disk=template.clone();
      disk.rotation.y=s<0?PI:0;
      mount.position.set(x,.3172,s*.789);
      mount.add(disk);
      root.add(mount);
      rollers.push(mount);
      const caliper=new T.Mesh(box(.054,.139,.046,.014),M.caliper);
      caliper.position.set(x-.133,.333,s*.814);
      root.add(caliper);
    }
    const marker = new T.Mesh(box(.058,.021,.009,.004),M.orange);
    marker.position.set(.806,.511,s*.855);
    root.add(marker);
  }
  detailSkyline(root,M,lit,envMap);
  M.detailMaterials.push(...M.wheelFinishes);
  fitWipers(root,M,envMap);
  root.userData.rollers=rollers;
}
