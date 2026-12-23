import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {twillRain,legRain} from './moisture.js';
import {longcoat} from './trench.js?v=2';
import {sleeves} from './sleeves.js?v=4';
import {wristwatch} from './watch.js?v=2';
import {trousers} from './trousers.js?v=2';
import {lowTops} from './footwear.js';

function skinDetail(skin){
  skin.material.onBeforeCompile=shader=>{
    shader.uniforms.headScale={value:skin.scale};
    shader.uniforms.headOffset={value:skin.position};
    shader.vertexShader='uniform vec3 headScale, headOffset; varying vec3 restPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrestPoint=position*headScale+headOffset;');
    shader.fragmentShader=`
      varying vec3 restPoint;
      uniform mat3 normalMatrix;
      vec3 grain(vec3 p){
        vec3 q=fract(p*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yxz+33.33);
        return fract((q.xxy+q.yxx)*q.zyx);
      }
      float detailSpot(vec2 uv,vec2 center,vec2 radii){
        vec2 d=(uv-center)/radii;
        return exp(-dot(d,d));
      }
    `+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 p=restPoint;
      float pixel=length(fwidth(p));
      float nearDetail=1.-smoothstep(.54,1.58,pixel);
      float front=smoothstep(-17.,6.,p.z);
      vec2 xy=vec2(abs(p.x),p.y);
      float arch=23.6-.017*(xy.x-32.)*(xy.x-32.);
      float brows=detailSpot(xy,vec2(32.,arch),vec2(24.,3.66))*smoothstep(11.,19.,xy.x)*(1.-smoothstep(45.,59.,xy.x));
      diffuseColor.rgb*=1.-vec3(.28,.32,.34)*brows*front;
      float shadow=detailSpot(xy,vec2(33.,-1.),vec2(18.,9.));
      diffuseColor.rgb*=1.-front*shadow*vec3(.31,.43,.46);
      float line=2.62-4.02*pow(abs((xy.x-32.7)/12.7),2.)+.033*(xy.x-32.7);
      float lashes=detailSpot(xy,vec2(33.,line),vec2(14.,.68));
      diffuseColor.rgb*=1.-.7*front*lashes;
      float cheek=.68*detailSpot(p.xy,vec2(-53.7,-60.3),vec2(2.16,2.57))
                 +.42*detailSpot(p.xy,vec2(-58.2,-60.6),vec2(1.07,2.03));
      float marks=cheek+.55*detailSpot(p.xy,vec2(-19.,43.),vec2(.87,1.1))
                 +.41*detailSpot(p.xy,vec2(49.,-12.),vec2(.98,1.42));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.086,.042,.023),marks*front);
      float flush=detailSpot(xy,vec2(44.,-27.),vec2(20.,17.));
      float beard=smoothstep(64.,86.,-p.y+.32*xy.x)*smoothstep(-46.,-8.,p.z);
      float seam=p.y+66.6+.0064*xy.x*xy.x;
      float lips=detailSpot(vec2(p.x,seam),vec2(0.),vec2(23.,9.6))*front;
      float upperLip=detailSpot(xy,vec2(10.,-54.),vec2(13.,6.));
      diffuseColor.rgb*=1.-front*flush*vec3(.011,.074,.044)-vec3(.093,.073,.056)*(beard+.84*upperLip);
      roughnessFactor+=.19*lips;
      float taper=smoothstep(-20.,13.,p.y);
      float strand=sin(2.8*p.z-.73*p.y)+.6*sin(6.6*p.z-.5*p.y);
      float temple=(1.-smoothstep(2.+11.*taper,8.+15.*taper,abs(p.z+51.+4.*taper)+strand))
        *smoothstep(64.,70.,xy.x)*smoothstep(-22.,-6.,p.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.038,.017,.010),temple*(.85+.075*strand));
      if(nearDetail>.0){
        vec3 samplePoint=p*2.68;
        vec3 cell=floor(samplePoint);
        vec3 seed=grain(cell);
        vec3 d=fract(samplePoint)-(.28+.44*seed);
        float pores=exp(-13.*dot(d,d));
        float strength=nearDetail*(1.-smoothstep(.18,.84,pixel));
        diffuseColor.rgb*=1.+strength*(.026-.23*pores+.078*(seed.z-.5))*(1.-.66*lips);
        float whisker=detailSpot(d.xy,vec2(0.),vec2(.18,.37))*step(.89,seed.x);
        diffuseColor.rgb*=1.-strength*(beard+upperLip+.8*temple)*.46*whisker*(1.-smoothstep(.27,.55,lips));
        roughnessFactor=clamp(roughnessFactor+strength*.18*(seed.x-.5),.36,.78);
        normal=normalize(normal+.15*strength*pores*normalize(normalMatrix*(d+vec3(.00001))));
      }
    `);
  };
}

export function seatAlex(model,envMap) {
  const root=new T.Group(),neck=new T.Group(),head=new T.Group(),eyes=new T.Group();
  root.name='Alex';
  longcoat(root,envMap);
  root.traverse(m=>{
    if(!m.isMesh)return;
    const p=m.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(y<.63)continue;
      const rise=T.MathUtils.smoothstep(y,.63,1.09);
      const shoulder=T.MathUtils.smoothstep(Math.abs(x),.09,.26);
      const tilt=rise*(.061*shoulder+.079*x+.107*(z-.08)+.016);
      const waist=1+.059*T.MathUtils.smoothstep(y,.63,.71)*Math.exp(-(((y-.79)/.15)**2));
      p.setXYZ(i,x*waist+.029*rise,y-tilt,z+rise*(.124+.065*x+.016*shoulder));
    }
    m.geometry.computeVertexNormals();
  });
  trousers(root,envMap);
  const floorShade=lowTops(root,envMap);
  const wrist=sleeves(root,envMap);
  wristwatch(root,envMap,wrist);
  root.traverse(m=>{
    if(m.name==='Black wool overcoat'||m.name==='Overcoat sleeves'||m.name==='Hands'){
      m.geometry.scale(1000,1000,1000);
      m.scale.setScalar(.001);
      if(m.name==='Hands')m.material.onBeforeCompile=legRain;
      else {
        m.material.side=T.DoubleSide;
        m.material.onBeforeCompile=twillRain;
      }
    }
  });
  root.add(neck);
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
      const rings=[[0,0x100e19],[2.54,0x11101b],[2.76,0x33353c],[3.14,0x757a67],[3.59,0x647573],[4.43,0x6f8283],[5.33,0x4e636b],[5.86,0x36454c],[6.09,0x222934]];
      for(let j=0;j<rings.length;j++){
        const [radius,color]=rings[j];
        for(let i=0;i<80;i++){
          const a=i*Math.PI/40,dx=Math.cos(a)*radius,dy=Math.sin(a)*radius;
          const streak=radius<2.8?1:.93+.17*Math.sin(23*a)+.12*Math.sin(37*a+j*.63)+.17*Math.sin(16*a-j*.21);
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
      glints.push(new T.SphereGeometry(.55,8,6).translate(31.98*s-1.51,1.58,16.05));
      glints.push(new T.SphereGeometry(.25,7,5).translate(31.98*s+.83,1.32,16.17));
    }
    batch(whites,finish(0xb8a6a5,.42),'Sclera');
    const pupils=batch(irises,finish(0xffffff,.204,0,{vertexColors:true,envMapIntensity:.21}),'Irides');
    const reflection=batch(glints,new T.MeshBasicMaterial({color:0xc0d2e0}),'Eye reflections');
    return (t,closed)=>{
      const look=.61*Math.tanh(3.5*Math.sin(t*.51))+.21*Math.sin(t*1.45);
      pupils.position.set(look,.23*Math.tanh(4*Math.cos(t*.71))+.1,0);
      reflection.position.copy(pupils.position);
      reflection.visible=closed<.45;
    };
  }
  const look=gaze();
  const skin=model.getObjectByName('Portrait');
  skinDetail(skin);
  model.getObjectByName('Brows').position.z+=.32;
  const hair=model.getObjectByName('Chestnut');
  const locks=hair.geometry.attributes.position;
  const point=new T.Vector3(),fade=T.MathUtils.smoothstep;
  for(let i=0;i<locks.count;i++){
    point.fromBufferAttribute(locks,i).multiply(hair.scale).add(hair.position);
    const {x,y,z}=point;
    const sides=fade(Math.abs(x),62,71)*fade(y,-23,-12)*(1-fade(y,5,22))*fade(z,-73,-58)*(1-fade(z,-48,-38));
    const fringe=fade(z,-14,12)*fade(y,39,57)*(1-fade(y,85,112));
    const curl=Math.sin(x*.38+z*.19)+.48*Math.sin(x*.73-z*.28);
    point.x+=Math.sign(x)*sides*2.65+fringe*1.35*Math.sin(y*.11);
    point.y+=fringe*curl*1.33-2.1*sides;
    point.z+=fringe*(2.9+.61*curl)-3.1*sides;
    point.sub(hair.position).divide(hair.scale);
    locks.setXYZ(i,point.x,point.y,point.z);
  }
  hair.geometry.computeBoundingSphere();
  const strands=[],shades=[],faces=[],shade=new T.Color();
  for(const side of [-1,1]){
    for(let i=0;i<92;i++){
      const a=i/91,r=Math.sin(113*i+side);
      shade.setHex(0x422c24).multiplyScalar(.62+.23*r+.14*Math.cos(1.3*i));
      for(let j=0;j<=6;j++){
        const t=j/6;
        const y=21+(-26-8*a-5*Math.sin(a*Math.PI)+2.25*r)*t;
        const z=-82+24*a+(18-6*a)*t+2.4*t*t+1.2*r;
        const x=76+3.8*Math.sin(3.65*t)+1.9*(1-a)+.55*r;
        const w=(.17+.22*(1-t))*(1-.92*t*t*t);
        const k=strands.length/3;
        for(const f of [-w,w]){
          strands.push(side*x,y+f*.36,z+f);
          shades.push(shade.r,shade.g,shade.b);
        }
        if(j)side<0?faces.push(k-2,k,k-1,k-1,k,k+1):faces.push(k-2,k-1,k,k-1,k+1,k);
      }
    }
  }
  const tips=new T.BufferGeometry();
  tips.setAttribute('position',new T.Float32BufferAttribute(strands,3));
  tips.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  tips.setIndex(faces);
  tips.computeVertexNormals();
  const temples=new T.Mesh(tips,hair.material);
  temples.name='Temple hair';
  head.add(temples);
  const stubble=model.getObjectByName('Stubble');
  function expression(t){
    const phase=t%12.7;
    const time=Math.min(Math.abs(phase-3.67),Math.abs(phase-7.9),Math.abs(phase-8.26));
    const blink=1-T.MathUtils.smoothstep(time,.022,.122);
    const beat=t%25.4;
    const smile=T.MathUtils.smoothstep(beat,4.18,5.68)*(1-T.MathUtils.smoothstep(beat,6.8,8.64));
    if(skin.morphTargetInfluences){
      skin.morphTargetInfluences[0]=smile;
      skin.morphTargetInfluences[1]=blink;
      stubble.morphTargetInfluences[0]=smile;
    }
    look(t,skin.morphTargetInfluences?blink:0);
    return smile;
  }
  function glasses(){
    const wire=[],glass=[],fittings=[],grips=[];
    const line=(pts,w,parts=wire,closed=false,n=pts.length*3)=>{
      const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),closed);
      parts.push(new T.TubeGeometry(path,n,w,8,closed));
    };
    const bridge=[[0,8.2,32],[4.8,7.89,31.6],[7.5,7.04,30.7],[8.43,5.28,30.3]];
    line([...bridge.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...bridge],.97);
    for(const s of [-1,1]){
      const outline=[[8.4,5],[10.2,11.4],[18,14.45],[34,16.64],[50,16.18],[60,13.3],[63.3,9],[63.6,1],[62.5,-10.5],[58.5,-17.25],[47,-19.4],[32,-19.93],[20,-18.73],[14.08,-15.7],[10,-9.1],[8.65,-2.5]];
      const points=outline.map(([x,y])=>[s*x,y,32-x*.162+y*.052]);
      line(points,.69,wire,true,88);
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),true);
      const lens=new T.BufferGeometry().setFromPoints([new T.Vector3(37*s,-2,25.9),...curve.getPoints(88)]);
      lens.setIndex(Array.from({length:88},(_,i)=>s===1?[0,i+2,i+1]:[0,i+1,i+2]).flat());
      lens.computeVertexNormals();
      glass.push(lens);
      line([[63*s,7,21.9],[70*s,6.8,20.7],[72*s,6,16],[76*s,5.2,-13],[78*s,6,-49],[78*s,6,-69]],.92);
      line([[77.9*s,6,-58],[78*s,6,-75],[77*s,2.5,-88],[76*s,-13,-96],[76*s,-22,-97]],1.57,grips);
      fittings.push(new T.BoxGeometry(5.5,3.3,2).translate(66.2*s,6.4,21));
      line([[9.03*s,-3,30.4],[10.2*s,-4.4,26],[9.8*s,-6.02,22.4]],.48);
      fittings.push(new T.SphereGeometry(1,10,10).scale(1.24,4.21,2.52).rotateZ(s*.16).rotateX(-.425).translate(9.56*s,-6.07,21.66));
    }
    const alloy=finish(0x514740,.247,.74,{envMapIntensity:.68});
    const frames=batch([...wire,...fittings],alloy,'Wire frames');
    const arms=batch(grips,finish(0x2a2020,.39),'Temple tips');
    const lenses=batch(glass,finish(0xa8cbd4,.14,.24,{transparent:true,depthWrite:false,opacity:.058,side:T.DoubleSide,envMapIntensity:1.15}),'Lenses');
    for(const part of [frames,arms,lenses])part.position.y=-1.5;
  }
  glasses();
  root.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=true;});
  const chest=['Black wool overcoat','Polo and ribbed cashmere','Overcoat sleeves'].map(name=>root.getObjectByName(name));
  for(const part of chest)part.matrixAutoUpdate=false;
  function pose(t){
    const smile=expression(t);
    neck.rotation.set(.117+.015*Math.sin(.91*t)-smile*.021,.16+.042*Math.sin(.54*t)+smile*.064,-.047+.012*Math.sin(.43*t)+.018*smile,'YXZ');
    const breath=1.47*t+.19*Math.sin(.64*t);
    const lift=.00245*Math.sin(breath)+.00048*Math.sin(2*breath-.8);
    const forward=.0021*Math.sin(breath+.38);
    for(const part of chest){
      const pivot=part.name==='Overcoat sleeves'?.62:.41;
      const s=part.scale.x,dy=lift/(1.06-pivot),dz=forward/(1.06-pivot);
      part.matrix.set(s,0,0,0, 0,s*(1+dy),0,-pivot*dy, 0,s*dz,s,-pivot*dz, 0,0,0,1);
      part.matrixWorldNeedsUpdate=true;
    }
    neck.position.set(.029,1.12+lift+.0008*Math.sin(.89*t),.238+forward);
  }
  pose(0);
  return {root,eyes,pose,floorShade};
}
