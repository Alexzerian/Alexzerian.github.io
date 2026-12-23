import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {polishedLeather,legRain} from './moisture.js';
import {trench} from './trench.js';
import {sleeves} from './sleeves.js?v=2';
import {wristwatch} from './watch.js';
import {trousers} from './trousers.js';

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
      float shadow=detailSpot(xy,vec2(33.,-1.),vec2(18.,9.));
      diffuseColor.rgb*=1.-front*shadow*vec3(.24,.35,.39);
      float line=3.98-4.86*pow(abs((xy.x-32.7)/12.7),2.)+.033*(xy.x-32.7);
      float lashes=detailSpot(xy,vec2(33.,line),vec2(14.,.68));
      diffuseColor.rgb*=1.-.7*front*lashes;
      float cheek=.68*detailSpot(p.xy,vec2(-53.7,-60.3),vec2(2.16,2.57))
                 +.42*detailSpot(p.xy,vec2(-58.2,-60.6),vec2(1.07,2.03));
      float marks=cheek+.55*detailSpot(p.xy,vec2(-19.,43.),vec2(.87,1.1))
                 +.41*detailSpot(p.xy,vec2(49.,-12.),vec2(.98,1.42));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.086,.042,.023),marks*front);
      if(nearDetail>.0){
        vec3 samplePoint=p*2.68;
        vec3 cell=floor(samplePoint);
        vec3 seed=grain(cell);
        vec3 d=fract(samplePoint)-(.28+.44*seed);
        float pores=exp(-13.*dot(d,d));
        float strength=nearDetail*(1.-smoothstep(.18,.84,pixel));
        diffuseColor.rgb*=1.+strength*(.026-.23*pores+.078*(seed.z-.5));
        roughnessFactor=clamp(roughnessFactor+strength*.18*(seed.x-.5),.36,.78);
        normal=normalize(normal+.15*strength*pores*normalize(normalMatrix*(d+vec3(.00001))));
      }
    `);
  };
}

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
      const rings=[[0,0x18131b],[2.56,0x151323],[2.8,0x333435],[3.09,0x68745a],[3.59,0x566758],[4.48,0x70827f],[5.29,0x4a6062],[5.86,0x2b3737],[6.09,0x243036]];
      for(let j=0;j<rings.length;j++){
        const [radius,color]=rings[j];
        for(let i=0;i<80;i++){
          const a=i*Math.PI/40,dx=Math.cos(a)*radius,dy=Math.sin(a)*radius;
          const streak=radius<2.8?1:.91+.18*Math.sin(113*a)+.14*Math.sin(29*a+j*.5);
          const shade=new T.Color(color).multiplyScalar(streak*(.85-.30*dy/6));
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
    }
    batch(whites,finish(0xab9593,.441),'Sclera');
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
  const stubble=model.getObjectByName('Stubble');
  function expression(t){
    const phase=t%12.7;
    const time=Math.min(Math.abs(phase-3.67),Math.abs(phase-7.9),Math.abs(phase-8.26));
    const blink=1-T.MathUtils.smoothstep(time,.022,.122);
    const beat=t%25.4;
    const smile=T.MathUtils.smoothstep(beat,4.18,5.68)*(1-T.MathUtils.smoothstep(beat,6.8,8.64));
    const lift=.12+.88*smile;
    if(skin.morphTargetInfluences){
      skin.morphTargetInfluences[0]=lift;
      skin.morphTargetInfluences[1]=blink;
      stubble.morphTargetInfluences[0]=lift;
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
      line([[9.03*s,-3,30.4],[10.6*s,-4.4,26],[10.7*s,-6.02,22.4]],.48);
      fittings.push(new T.SphereGeometry(1,10,10).scale(1.27,3.8,2.57).rotateZ(s*.3).translate(10.55*s,-6.07,22.26));
    }
    const alloy=finish(0x514740,.247,.74,{envMapIntensity:.68});
    batch([...wire,...fittings],alloy,'Wire frames');
    batch(grips,finish(0x2a2020,.39),'Temple tips');
    batch(glass,finish(0xa8cbd4,.14,.24,{transparent:true,depthWrite:false,opacity:.058,side:T.DoubleSide,envMapIntensity:1.15}),'Lenses');
  }
  glasses();
  root.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=true;});
  function pose(t){
    const smile=expression(t);
    neck.rotation.set(.044+.013*Math.sin(.91*t)+smile*.018,.19+.034*Math.sin(.54*t)+smile*.055,-.019+.015*smile,'YXZ');
    neck.position.y=1.139+.0016*Math.sin(1.57*t);
  }
  pose(0);
  return {root,eyes,pose};
}
