import * as T from 'three';
import {human} from './look.js';

// Integrate a strand over a pixel as its projected width falls below one
// sample. Widen the ribbon by the same factor that we reduce its opacity.
// This keeps highlights steady through a pan without multisampling the scene.
export function fibreCoverage(mesh,m=mesh.material) {
  const viewport=new T.Vector4(),height={value:1080};
  mesh.onBeforeRender=renderer=>{
    height.value=renderer.getCurrentViewport(viewport).w;
  };
  m.transparent=true;
  m.forceSinglePass=true;
  m.depthWrite=false;
  m.side=T.DoubleSide;
  // Keep ordinary straight-alpha RGB blending. In the unused interval
  // above skin (.25–.33) encode the accumulated foreground coverage so
  // that a hair over a distant wall isn't defocused with that wall.
  m.blending=T.CustomBlending;
  m.blendSrc=T.SrcAlphaFactor;
  m.blendDst=m.blendDstAlpha=T.OneMinusSrcAlphaFactor;
  m.blendSrcAlpha=T.ConstantAlphaFactor;
  m.blendAlpha=.625;
  const shade=m.onBeforeCompile;
  m.customProgramCacheKey=()=>mesh.name+'-coverage';
  m.onBeforeCompile=(shader,renderer)=>{
    shade.call(m,shader,renderer);
    shader.uniforms.fibreHeight=height;
    // Two-vertex ribbons have a vec3 span, whose implicit w is one.
    // A third sample on the centre line needs the same coverage but w=0.
    shader.vertexShader='uniform float fibreHeight; attribute vec4 halfSpan; varying float coverage;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        vec3 offset=mat3(modelViewMatrix)*halfSpan.xyz;
        float px=-2.*mvPosition.z/(projectionMatrix[1][1]*fibreHeight);
        float ratio=clamp(px*.71/max(.00001,length(offset.xy)),1.,13.);
        coverage=1./ratio;
        mvPosition.xy+=offset.xy*(ratio-1.)*halfSpan.w;
        gl_Position=projectionMatrix*mvPosition;
      `);
    shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>','diffuseColor.a*=coverage;\n#include <opaque_fragment>');
  };
}

// Measure in the neutral fit so that the fine hairs sit on the existing
// brow texture. Save a triangle and barycentric weights for each root.
function surface(skin,frame){
  const g=skin.geometry,idx=g.index.array;
  const fit=frame?g.attributes.fitting:g.attributes.restSkin;
  const rows=new Map(),points=[];
  const V=T.Vector3,p=new V(),center=frame?673:0;
  const fitted=(i,out)=>{
    skin.getVertexPosition(i,out);
    return frame?out.applyMatrix4(frame).multiplyScalar(1000):out.multiply(skin.scale).add(skin.position);
  };
  const influences=skin.morphTargetInfluences;
  const amplitudes=influences.slice();
  influences.fill(0);
  for(let i=0;i<fit.count;i++){
    p.fromBufferAttribute(fit,i);
    if(!frame)p.multiply(skin.scale).add(skin.position);
    if(Math.abs(p.y-center-18)>20||p.z<(frame?61:-44))continue;
    const root=fitted(i,new V());
    const delta=influences.map((_,j)=>{
      influences[j]=1;
      const change=fitted(i,new V()).sub(root);
      influences[j]=0;
      return change;
    });
    points[i]={x:p.x,y:p.y-center,root,delta};
  }
  for(let j=0;j<influences.length;j++)influences[j]=amplitudes[j];
  for(let i=0;i<idx.length;i+=3) {
    const a=points[idx[i]],b=points[idx[i+1]],c=points[idx[i+2]];
    if(!a||!b||!c)continue;
    const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
    const det=bx*cy-by*cx;
    if(Math.abs(det)<1e-6)continue;
    const tri={a,b,c,bx,by,cx,cy,det};
    for(let x=Math.floor(Math.min(a.x,b.x,c.x));x<=Math.max(a.x,b.x,c.x);x++){
      if(!rows.has(x))rows.set(x,[]);
      rows.get(x).push(tri);
    }
  }
  return (x,y)=>{
    let best=null,z=-Infinity;
    for(const {a,b,c,bx,by,cx,cy,det} of rows.get(Math.floor(x))||[]){
      const u=((x-a.x)*cy-(y-a.y)*cx)/det,v=((y-a.y)*bx-(x-a.x)*by)/det;
      if(u<0||v<0||u+v>1)continue;
      const w=1-u-v,h=w*a.root.z+u*b.root.z+v*c.root.z;
      if(h<=z)continue;
      const blend=(p,q,r)=>p.clone().multiplyScalar(w).addScaledVector(q,u).addScaledVector(r,v);
      z=h;
      best={point:blend(a.root,b.root,c.root),delta:a.delta.map((d,i)=>blend(d,b.delta[i],c.delta[i]))};
    }
    return best;
  };
}

const archA=[15.5,17.3,19.8,20.5,20.6,20.,19.4,17.4,13.6];
const archB=[15.,17.6,20.9,21.4,21.9,21.8,20.6,16.1,13.1];
const archR=[18.6,21.7,23.4,23.1,23.4,24.,24.3,22.8,18.6];
const archNatural=[13.9,16.1,17.1,17.6,18.3,18.7,17.5,14.3,10.1];
function arch(points,x){
  const u=T.MathUtils.clamp((x-9)/6,0,7.999);
  const i=Math.floor(u);
  return T.MathUtils.lerp(points[i],points[i+1],u-i);
}

// A single draw for the pair, with the same morph weights as the skin.
// Short vertical hairs at the bridge gradually sweep towards each temple.
export function brows(skin,head,frame) {
  const sample=surface(skin,frame),alex=!frame;
  const pos=[],spans=[],tints=[],indices=[],shapes=skin.morphTargetInfluences.map(()=>[]);
  let seed=alex?97703:19973;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const smooth=T.MathUtils.smoothstep;
  const direction=new T.Vector3(),offset=new T.Vector3();
  for(const sign of [-1,1]) {
    const path=alex?(sign<0?archA:archB):human?archNatural:archR;
    const count=alex?235:human?216:154;
    for(let i=0;i<count;i++){
      const u=(i+random())/count;
      const x0=alex?10.5+42*u:13.4+37*u;
      const spread=alex?4.2-2.15*u:human?2.66-1.45*u:1.8-.6*u;
      const edge=.16+.84*smooth(u,.01,.24);
      const from=(random()+random()-1.11)*1.56*spread;
      const reach=(alex?5.5:4.2)*(.6+.68*random());
      const dx=reach*(edge+.22*(random()-.5));
      const dy=reach*(1.07-edge)*(.41+.67*random())-.57*from+(random()-.5)*1.08;
      const bend=(alex?1.19:.73)*(.37+random())*(1.-.69*u);
      const lift=.29+.62*random();
      const radius=(alex?.052:human?.061:.046)*(.73+.53*random());
      const tint=.47+.97*random();
      const curve=[];
      for(let j=0;j<=5;j++){
        const t=j*.2,x=x0+t*dx-bend*t*(1-t);
        const y=arch(path,x)+from+t*dy+bend*3.*t*(1-t);
        const hit=sample(sign*x,y);
        if(!hit)break;
        hit.point.z+=.018+lift*t*(2.2-1.41*t);
        curve.push(hit);
      }
      if(curve.length!==6)continue;
      for(let j=0;j<=5;j++){
        const t=j*.2,k=pos.length/3;
        const {point,delta}=curve[j];
        direction.subVectors(curve[Math.min(j+1,5)].point,curve[Math.max(j-1,0)].point);
        offset.set(-direction.y,direction.x,0).normalize().multiplyScalar(radius*(1-.91*t*t));
        for(const side of [-1,1]){
          const tone=tint*(.59+.69*t);
          pos.push(point.x+side*offset.x,point.y+side*offset.y,point.z);
          spans.push(side*offset.x,side*offset.y,0);
          if(human&&!alex)tints.push(.039*tone,.015*tone,.019*tone);
          else tints.push(.071*tone,.039*tone,(alex?.024:.051)*tone);
          delta.forEach((v,i)=>shapes[i].push(v.x,v.y,v.z));
        }
        if(j)indices.push(k-2,k-1,k,k,k-1,k+1);
      }
    }
  }
  const g=new T.BufferGeometry(),attr=a=>new T.Float32BufferAttribute(a,3);
  g.setAttribute('position',attr(pos));
  g.setAttribute('halfSpan',attr(spans));
  g.setAttribute('color',attr(tints));
  g.setIndex(indices);
  g.morphTargetsRelative=true;
  g.morphAttributes.position=shapes.map(attr);
  const hair=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,opacity:alex?.69:human?.72:.58}));
  hair.name='Brow fibres';
  hair.morphTargetInfluences=skin.morphTargetInfluences;
  fibreCoverage(hair);
  head.add(hair);
  return hair;
}
