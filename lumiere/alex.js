import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {polishedLeather,legRain} from './moisture.js';
import {trench} from './trench.js';
import {sleeves} from './sleeves.js?v=2';
import {wristwatch} from './watch.js';
import {trousers} from './trousers.js';

export function seatAlex(model,envMap) {
  const root=new T.Group(),neck=new T.Group(),head=new T.Group(),eyes=new T.Group();
  root.name='Alex';
  trench(root,envMap);
  sleeves(root,envMap);
  trousers(root,envMap);
  wristwatch(root,envMap);
  root.traverse(m=>{
    if(!m.isMesh)return;
    const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(y<.63)continue;
      const rise=T.MathUtils.smoothstep(y,.63,1.09);
      const shoulder=T.MathUtils.smoothstep(Math.abs(x),.09,.26);
      const tilt=rise*(.031*shoulder+.019*x+.006*(z-.08));
      const waist=1+.059*Math.exp(-(((y-.79)/.15)**2));
      p.setXYZ(i,x*waist+.017*rise,y-tilt,z+rise*(.044+.043*x));
    }
    if(m.name==='Storm leather'||m.name==='Trench sleeves'||m.name==='Hands'){
      m.geometry.scale(1000,1000,1000);
      m.scale.setScalar(.001);
      if(m.name==='Hands')m.material.onBeforeCompile=legRain;
      else {
        m.material.side=T.DoubleSide;
        m.material.roughness=.394;
        m.material.onBeforeCompile=polishedLeather;
      }
    }
  });
  root.add(neck);
  neck.position.set(.017,1.139,.158);
  neck.scale.setScalar(.001065);
  neck.add(head);
  head.position.set(0,93,83);
  eyes.position.set(0,-2,16);
  head.add(model,eyes);
  const finish=(color,roughness,metalness=0,extra={})=>new T.MeshStandardMaterial({color,roughness,metalness,envMap,envMapIntensity:.35,...extra});
  model.traverse(m=>{
    if(!m.isMesh)return;
    m.material=finish(0xffffff,m.name==='Portrait'?.57:.715,0,{vertexColors:true});
  });
  function batch(parts,material,name){
    const m=new T.Mesh(mergeGeometries(parts),material);
    m.name=name;
    head.add(m);
    return m;
  }
  function gaze(){
    const whites=[],irises=[],glints=[];
    for(const s of [-1,1]){
      whites.push(new T.SphereGeometry(1,32,20).scale(15,13,14.2).translate(32.7*s,-2,1));
      const positions=[],colors=[],indices=[];
      const rings=[[0,0x18131b],[2.56,0x151323],[2.8,0x333435],[3.09,0x68745a],[3.59,0x617c72],[4.48,0x729696],[5.29,0x4d737d],[5.86,0x293948],[6.09,0x283646]];
      for(let j=0;j<rings.length;j++){
        const [radius,color]=rings[j];
        for(let i=0;i<80;i++){
          const a=i*Math.PI/40,dx=Math.cos(a)*radius,dy=Math.sin(a)*radius;
          const streak=radius<2.8?1:.91+.18*Math.sin(113*a)+.14*Math.sin(29*a+j*.5);
          const shade=new T.Color(color).multiplyScalar(streak*(.84-.36*dy/6));
          positions.push(s*31.98+dx,-.08+dy,16.14-.044*radius*radius);
          colors.push(...shade.toArray());
          const k=j*80+i,l=j*80+(i+1)%80;
          if(j>0)indices.push(k-80,k,l,k-80,l,l-80);
        }
      }
      const geo=new T.BufferGeometry();
      geo.setIndex(indices);
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      geo.computeVertexNormals();
      irises.push(geo);
      glints.push(new T.SphereGeometry(.42,8,6).translate(31.98*s-1.51,1.58,16.05));
    }
    batch(whites,finish(0xad9894,.468),'Sclera');
    const pupils=batch(irises,finish(0xffffff,.204,0,{vertexColors:true,envMapIntensity:.21}),'Irides');
    const reflection=batch(glints,new T.MeshBasicMaterial({color:0xadc2cc}),'Eye reflections');
    return (t,closed)=>{
      const look=.61*Math.tanh(3.5*Math.sin(t*.51))+.21*Math.sin(t*1.45);
      pupils.position.set(look,.23*Math.tanh(4*Math.cos(t*.71))-.15,0);
      reflection.position.copy(pupils.position);
      reflection.visible=closed<.45;
    };
  }
  const look=gaze();
  const skin=model.getObjectByName('Portrait');
  const vertices=skin.geometry.attributes.position;
  const lids=[];
  for(let i=0;i<vertices.count;i++){
    const x=Math.abs(vertices.getX(i)*skin.scale.x+skin.position.x);
    if(x<17 || x>49)continue;
    const y=vertices.getY(i)*skin.scale.y+skin.position.y;
    const z=vertices.getZ(i)*skin.scale.z+skin.position.z;
    if(y<-11 || y>14 || z<6)continue;
    const u=(x-32.7)/12.7;
    const top=3.02-4.2*u*u+.42*u, lower=-4.28+1.73*u*u;
    const upper=y>(top+lower)*.5;
    const open=upper?top:lower;
    const factor=(1-T.MathUtils.smoothstep(Math.abs(u),.82,1.25))*
      (1-T.MathUtils.smoothstep(upper?y-open:open-y,0,upper?10:6));
    const travel=(lower+.82-open+(upper?-.64:.57))*factor;
    const depth=Math.max(0,17-.047*(x-32.7)**2-z)*factor;
    if(factor>0)lids.push([i,vertices.getY(i),vertices.getZ(i),travel/skin.scale.y,depth/skin.scale.z]);
  }
  let previous=0;
  function blink(t){
    const phase=t%12.7;
    const time=Math.min(Math.abs(phase-3.67),Math.abs(phase-7.9),Math.abs(phase-8.26));
    const weight=1-T.MathUtils.smoothstep(time,.022,.122);
    if(weight===previous)return;
    previous=weight;
    for(const [i,y,z,dy,dz] of lids){
      vertices.setY(i,y+weight*dy);
      vertices.setZ(i,z+weight*dz);
    }
    vertices.needsUpdate=true;
  }
  function glasses(){
    const wire=[],glass=[],fittings=[],grips=[];
    const line=(pts,w,parts=wire,closed=false,n=pts.length*3)=>{
      const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),closed);
      parts.push(new T.TubeGeometry(path,n,w,8,closed));
    };
    const bridge=[[0,6.4,32],[5.1,6.2,31.6],[8.1,5.5,30.7],[9.6,3.6,30.3]];
    line([...bridge.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...bridge],.82);
    for(const s of [-1,1]){
      const outline=[[9,5],[11,12],[18,14.7],[34,16.6],[51,16.3],[62,13.7],[65.7,9],[66,1],[64,-11],[59,-18],[48,-20.5],[32,-20.8],[19,-19.4],[13.3,-16.6],[10,-10],[9,-3]];
      const points=outline.map(([x,y])=>[s*x,y,32-x*.162+y*.052]);
      line(points,.61,wire,true,88);
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),true);
      const lens=new T.BufferGeometry().setFromPoints([new T.Vector3(37*s,-2,25.9),...curve.getPoints(88)]);
      lens.setIndex(Array.from({length:88},(_,i)=>s===1?[0,i+2,i+1]:[0,i+1,i+2]).flat());
      lens.computeVertexNormals();
      glass.push(lens);
      line([[65*s,7,21.6],[70*s,6.8,20.7],[72*s,6,16],[76*s,5.2,-13],[78*s,6,-49],[78*s,6,-69]],.92);
      line([[77.9*s,6,-58],[78*s,6,-75],[77*s,2.5,-88],[76*s,-13,-96],[76*s,-22,-97]],1.57,grips);
      fittings.push(new T.BoxGeometry(4.7,3.3,2).translate(68*s,6.4,21));
      line([[10*s,-3,30.4],[11*s,-3.3,26],[11*s,-4.4,22]],.48);
      fittings.push(new T.SphereGeometry(1,10,10).scale(1.35,4.61,2.62).rotateZ(s*.3).translate(11*s,-5,21));
    }
    const alloy=finish(0x806f64,.269,.74,{envMapIntensity:1.22});
    batch([...wire,...fittings],alloy,'Wire frames');
    batch(grips,finish(0x2a2020,.39),'Temple tips');
    batch(glass,finish(0xa8cbd4,.14,.24,{transparent:true,depthWrite:false,opacity:.046,side:T.DoubleSide,envMapIntensity:1.15}),'Lenses');
  }
  glasses();
  root.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=true;});
  function pose(t){
    blink(t);
    look(t,previous);
    neck.rotation.set(.052+.013*Math.sin(.91*t),.19+.034*Math.sin(.54*t),-.019,'YXZ');
    neck.position.y=1.139+.0016*Math.sin(1.57*t);
  }
  pose(0);
  return {root,eyes,pose};
}
