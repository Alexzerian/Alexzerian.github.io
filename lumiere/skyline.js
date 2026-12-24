import * as T from 'three';
import {mountWheels} from './wheels.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

import {fitWipers} from './wipers.js';
import {detailSkyline} from './detail.js';
import {fitInstruments} from './instruments.js';

function roundWheelArches(mesh) {
  const source=mesh.geometry, {position,normal}=source.attributes;
  if(!normal||position.count<40)return;
  const local=mesh.matrixWorld.clone().invert();
  const points=[],normals=[],wells=[];
  const identify=p=>{
    if(Math.abs(p.z)<.788 || p.y<.29)return null;
    const x=p.x>0?1.284:-1.3215, dx=p.x-x,dy=p.y-.3172;
    const r=Math.hypot(dx,dy);
    if(r<.316||r>.414)return null;
    return {x,r,angle:Math.atan2(dy,dx)};
  };
  for(let i=0;i<position.count;i++){
    const point=new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
    points.push(point);
    normals.push(new T.Vector3().fromBufferAttribute(normal,i));
    wells.push(identify(point));
  }
  if(!wells.some(Boolean))return;
  const edges=new Map(),faces=[];
  function span(a,b) {
    const p=wells[a],q=wells[b];
    if(!p||!q||p.x!==q.x||Math.abs(p.r-q.r)>.044||Math.abs(points[a].z-points[b].z)>.062)return 0;
    const arc=Math.abs(p.angle-q.angle);
    return arc>=.081&&arc<=.445?arc:0;
  }
  function divide(a,b,c,depth) {
    const p=wells[a],q=wells[b];
    const key=Math.min(a,b)*1048576+Math.max(a,b);
    let i=edges.get(key);
    if(i===undefined){
      const mid=points[a].clone().lerp(points[b],.5);
      const r=(p.r+q.r)*.5;
      const v=new T.Vector2(mid.x-p.x,mid.y-.3172);
      v.setLength(T.MathUtils.lerp(v.length(),r,1.-T.MathUtils.smoothstep(r,.373,.414)));
      mid.x=p.x+v.x;mid.y=.3172+v.y;
      i=points.length;
      points.push(mid);
      normals.push(normals[a].clone().lerp(normals[b],.5).normalize());
      wells.push(identify(mid));
      edges.set(key,i);
    }
    triangle(a,i,c,depth+1);
    triangle(i,b,c,depth+1);
  }
  function triangle(a,b,c,depth=0){
    const ab=span(a,b),bc=span(b,c),ca=span(c,a);
    if(depth>=12 || !(ab||bc||ca))faces.push(a,b,c);
    else if(ab>=bc&&ab>=ca)divide(a,b,c,depth);
    else if(bc>=ca)divide(b,c,a,depth);
    else divide(c,a,b,depth);
  }
  const idx=source.index?.array;
  for(let i=0;i<(idx?.length||position.count);i+=3)
    triangle(idx?idx[i]:i,idx?idx[i+1]:i+1,idx?idx[i+2]:i+2);
  if(!edges.size)return;
  const g=new T.BufferGeometry();
  g.setIndex(faces);
  g.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(p=>p.applyMatrix4(local).toArray()),3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals.flatMap(n=>n.toArray()),3));
  mesh.geometry=g;
}

export function fitSkyline(root,M,lit,envMap,clock) {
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
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material===M.paint)roundWheelArches(o);
    if(o.material===M.rim||o.material===M.tire||o.material===M.brake||o.material===M.caliper)
      o.visible=false;
    if(!lit && o.parent.name==='jpnumberplate002') o.visible=false;
  });
  const finishes=mountWheels(root,envMap,clock);
  for(const s of [-1,1]) {
    const marker = new T.Mesh(new RoundedBoxGeometry(.058,.021,.009,2,.004),M.orange);
    marker.position.set(.806,.511,s*.855);
    root.add(marker);
  }
  detailSkyline(root,M,lit,envMap);
  M.detailMaterials.push(...finishes);
  fitWipers(root,M,envMap);
  fitInstruments(root,M,lit,envMap);
}
