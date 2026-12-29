import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {legRain} from './moisture.js';
import {longcoat,woolRain} from './trench.js?v=3';
import {sleeves} from './sleeves.js?v=5';
import {wristwatch} from './watch.js?v=2';
import {trousers} from './trousers.js?v=2';
import {lowTops} from './footwear.js';

import {fitPortrait,eyelashes,hairline} from './likeness.js';

export function seatAlex(model,envMap,detail) {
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
        m.material.onBeforeCompile=woolRain;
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
    const offset=new T.Vector2();
    const pair=[-1,1].map(s=>new T.SphereGeometry(1,52,36).scale(15,13,14.25).translate(32.5*s,-.12,.7));
    const eyes=batch(pair,finish(0xffffff,.268,0,{envMapIntensity:.14}),'Irides');
    eyes.material.onBeforeCompile=shader=>{
      shader.uniforms.gazeOffset={value:offset};
      shader.vertexShader='varying vec3 orbit;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        orbit=vec3(position.x-sign(position.x)*31.98,position.y+.08,sign(position.x));
        transformed.z+=1.17*(1.-smoothstep(0.,7.8,length(orbit.xy)))*step(0.,position.z);
      `);
      shader.fragmentShader='varying vec3 orbit; uniform vec2 gazeOffset; uniform mat3 normalMatrix;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        mat3 basis=mat3(normalize(normalMatrix[0]),normalize(normalMatrix[1]),normalize(normalMatrix[2]));
        vec3 eyeView=normalize(vViewPosition)*basis;
        vec2 q=orbit.xy-gazeOffset-.74*eyeView.xy;
        float r=length(q);
        float aa=min(.57,length(fwidth(q))*.52);
        float outer=orbit.x*orbit.z;
        float edgeFade=smoothstep(4.2,12.4,abs(outer));
        float inner=1.-smoothstep(-12.,-7.,outer);
        float lower=orbit.y+4.93-.013*outer*outer+.07*outer;
        float light=(1.-.61*smoothstep(-1.84,3.12,orbit.y))*(1.-.24*edgeFade);
        light*=.75+.25*smoothstep(.15,1.78,lower);
        float vessel=orbit.y+.18*sin(1.63*outer)+.33*sin(.82*outer+orbit.z);
        float capillary=sin(1.76*vessel-.44*outer+.39*sin(3.1*orbit.y+.94*outer));
        float blood=(1.-smoothstep(.025,.14+aa,abs(capillary)))*edgeFade*(1.-smoothstep(.06,.26,aa));
        vec3 white=mix(vec3(.714,.657,.632),vec3(.504,.176,.164),.41*edgeFade+.45*inner);
        white*=1.-vec3(.025,.17,.15)*blood;
        vec3 body=vec3(0.);
        float mask=1.-smoothstep(5.72-aa,6.17+aa,r);
        if(mask>0.){
          float angle=atan(q.y,q.x+.0001)+orbit.z*1.46;
          float fiber=angle+.031*sin(11.*angle+.42*r)+.013*sin(23.*angle-.85*r);
          float rays=.11*sin(27.*fiber+sin(7.*angle))+.146*sin(54.*fiber-.42*r);
          rays+=(1.-smoothstep(.05,.19,aa))*(.12*sin(125.*fiber+.7*r)+.08*cos(194.*fiber-.21*r));
          float gold=.5+.29*sin(13.*angle+1.3)+.21*sin(21.*angle+1.14*r);
          float collar=r-.25*sin(9.*angle)-.13*cos(22.*angle)-.09*sin(41.*fiber);
          body=mix(vec3(.142,.183,.163),vec3(.121,.184,.22),smoothstep(3.4,5.5,r));
          body=mix(body,vec3(.256,.234,.134),gold*(1.-smoothstep(2.7,4.5,collar))*.68);
          float edge=collar-3.47;
          float crypts=sin(39.*fiber+.23*sin(angle*9.))*sin(22.*angle+collar*.77);
          body*=1.+rays+.234*exp(-14.*edge*edge)+.57*crypts*exp(-2.6*edge*edge)+.061*sin(fiber*4.+r*2.4);
          body=mix(body,vec3(.021,.033,.047),smoothstep(4.93,6.15,r+rays*.41+.064*cos(angle*9.)));
          body=mix(vec3(.003,.003,.007),body,smoothstep(2.24-aa,2.51+aa,r));
        }
        diffuseColor.rgb=mix(white,body,mask)*light;
        vec2 dome=(orbit.xy-gazeOffset)*mix(.068,.102,mask);
        normal=normalize(basis*vec3(dome,sqrt(max(.08,1.-dot(dome,dome)))));
        roughnessFactor=mix(.374,.238,mask);
        vec2 glint=q-eyeView.xy*1.82;
        float pin=1.-smoothstep(.18-aa,.38+aa,length(glint-vec2(-1.93,.89)));
        vec2 highlight=(glint-vec2(-2.31,1.03))*vec2(.83,1.67);
        float windowLight=exp(-dot(highlight,highlight));
        vec2 blue=(glint-vec2(3.24,.43))*vec2(1.18,.58);
        float bounce=exp(-dot(blue,blue))*(.65+.35*sin(7.*glint.x+glint.y));
        totalEmissiveRadiance+=vec3(.88,.945,1.)*(pin*1.54+.11*windowLight+.086*bounce)*mask;
        // The shop window and the skyline reflect across the curved cornea.
        vec2 street=(glint-vec2(.36,.63))*vec2(.26,.65);
        float sky=exp(-dot(street,street))*(1.-smoothstep(.46,.67,abs(street.y+.16*street.x*street.x)));
        float strip=smoothstep(.16,.33,abs(street.x+.07))*(1.-smoothstep(.45,.62,abs(street.x)));
        float tear=exp(-16.*(lower-.47)*(lower-.47));
        totalEmissiveRadiance+=vec3(.54,.77,1.)*(.115*sky*(.31+.69*strip)+.081*tear)*light;
      `);
    };
    return t=>{
      const look=.42*Math.tanh(3.5*Math.sin(t*.51))+.21*Math.sin(t*1.45);
      offset.set(look,.18*Math.tanh(4*Math.cos(t*.71))-.39);
    };
  }
  const look=gaze();
  const skin=model.getObjectByName('Portrait');
  fitPortrait(model,detail);
  const lashes=eyelashes();
  head.add(lashes);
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
  const baseHair=faces.length;
  hairline(hair,strands,shades,faces);
  const tips=new T.BufferGeometry();
  tips.setAttribute('position',new T.Float32BufferAttribute(strands,3));
  tips.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  tips.setIndex(faces);
  tips.computeVertexNormals();
  tips.translate(-hair.position.x,-hair.position.y,-hair.position.z);
  tips.scale(1/hair.scale.x,1/hair.scale.y,1/hair.scale.z);
  const temples=new T.Mesh(tips,hair.material);
  temples.position.copy(hair.position);
  temples.scale.copy(hair.scale);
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
      lashes.morphTargetInfluences[0]=smile;
      lashes.morphTargetInfluences[1]=blink;
    }
    look(t);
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
  function pose(t,distanceSq=0){
    // Match the bench's close-up range with a little hysteresis at its edge.
    const close=distanceSq<(lashes.visible?20.25:16);
    if(close!==lashes.visible){
      lashes.visible=close;
      tips.setDrawRange(0,close?Infinity:baseHair);
    }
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
