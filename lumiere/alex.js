import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {legRain} from './moisture.js';
import {longcoat,woolRain} from './trench.js?v=3';
import {sleeves} from './sleeves.js?v=5';
import {wristwatch} from './watch.js?v=2';
import {trousers} from './trousers.js?v=2';
import {lowTops} from './footwear.js';

import {fitPortrait,eyelashes} from './likeness.js?v=2';
import {chestnut} from './chestnut.js';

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
    const pair=[-1,1].map(s=>new T.SphereGeometry(1,64,40).scale(14.5,13,14.25).translate(32.18*s,-.12,1.14));
    const eyes=batch(pair,finish(0xffffff,.268,0,{envMapIntensity:.14}),'Irides');
    eyes.material.onBeforeCompile=shader=>{
      shader.uniforms.gazeOffset={value:offset};
      shader.vertexShader='varying vec3 orbit;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        orbit=vec3(position.x-sign(position.x)*31.73,position.y+.08,sign(position.x));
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
        float l=(outer-1.27)/11.;
        float lower=orbit.y+4.68-l*(-.693+l*(1.75+.754*l));
        float light=(1.-.58*smoothstep(-1.88,2.25,orbit.y))*(1.-.31*edgeFade);
        light*=1.-.43*smoothstep(.21,2.46,orbit.y+.022*outer*outer-.04*outer);
        light*=.73+.27*smoothstep(.16,1.72,lower);
        light*=1.-.17*smoothstep(7.,12.8,abs(outer));
        float vessel=orbit.y+.18*sin(1.63*outer)+.33*sin(.82*outer+orbit.z);
        float capillary=sin(1.76*vessel-.44*outer+.39*sin(3.1*orbit.y+.94*outer));
        float blood=(1.-smoothstep(.025,.14+aa,abs(capillary)))*edgeFade*(1.-smoothstep(.06,.26,aa));
        vec3 white=mix(vec3(.456,.427,.419),vec3(.388,.159,.124),.52*edgeFade+.48*inner);
        white*=1.-vec3(.025,.17,.15)*blood;
        float corner=1.-smoothstep(-10.1,-6.93,outer-.39*orbit.y+.11*sin(outer*1.85));
        white=mix(white,vec3(.532,.204,.198),corner);
        light=mix(light,.88,.69*corner);
        vec3 body=vec3(0.);
        float mask=1.-smoothstep(5.28-aa,5.91+aa,r);
        if(mask>0.){
          float angle=atan(q.y,q.x+.0001)+orbit.z*1.46;
          float fiber=angle+.031*sin(11.*angle+.42*r)+.013*sin(23.*angle-.85*r);
          float rays=.098*sin(27.*fiber+sin(7.*angle)+.47*sin(3.1*r))+.12*sin(54.*fiber-.58*r);
          rays+=.093*cos(14.*angle+1.53*r)+.069*sin(9.*q.x-.9*sin(7.*q.y))*sin(5.*q.y+.75*sin(13.*q.x));
          rays+=(1.-smoothstep(.05,.19,aa))*(.12*sin(125.*fiber+.7*r)+.08*cos(194.*fiber-.21*r));
          float gold=.5+.29*sin(13.*angle+1.3)+.21*sin(21.*angle+1.14*r);
          float collar=r-.25*sin(9.*angle)-.13*cos(22.*angle)-.09*sin(41.*fiber);
          body=mix(vec3(.135,.21,.182),vec3(.111,.241,.22),smoothstep(3.4,5.5,r));
          body=mix(body,vec3(.256,.234,.134),gold*(1.-smoothstep(2.7,4.5,collar))*.68);
          float edge=collar-3.47;
          float crypts=sin(39.*fiber+.23*sin(angle*9.))*sin(22.*angle+collar*.77);
          body*=1.+rays+.234*exp(-14.*edge*edge)+.57*crypts*exp(-2.6*edge*edge)+.061*sin(fiber*4.+r*2.4);
          body=mix(body,vec3(.043,.069,.073),smoothstep(4.66,5.79,r+rays*.55+.064*cos(angle*9.)));
          body=mix(vec3(.003,.003,.007),body,smoothstep(1.83-aa,2.16+aa,r));
        }
        diffuseColor.rgb=mix(white,body,mask)*light;
        vec2 dome=(orbit.xy-gazeOffset)*mix(.068,.102,mask);
        normal=normalize(basis*vec3(dome,sqrt(max(.08,1.-dot(dome,dome)))));
        roughnessFactor=mix(.43,.315,mask);
        // Keep a single catchlight and let the street lights supply softer reflections.
        vec2 glint=q-eyeView.xy*1.82+vec2(1.46,-1.27);
        float pin=1.-smoothstep(.15-aa,.32+aa,length(glint));
        float glow=exp(-dot(glint,glint)*1.42);
        float tear=exp(-17.*(lower-.45)*(lower-.45));
        totalEmissiveRadiance+=vec3(.88,.945,1.)*(pin+.054*glow)*mask;
        totalEmissiveRadiance+=vec3(.72,.84,1.)*.041*tear*light;
        totalEmissiveRadiance+=corner*vec3(.058,.016,.012);
      `).replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        // The upper lid shades the cornea from the street lamps.
        material.specularColor*=.28+.32*light;
      `);
    };
    return t=>{
      const look=.42*Math.tanh(3.5*Math.sin(t*.51))+.21*Math.sin(t*1.45);
      offset.set(look,.18*Math.tanh(4*Math.cos(t*.71))-.16);
    };
  }
  const look=gaze();
  const skin=model.getObjectByName('Portrait');
  fitPortrait(model,detail);
  const lashes=eyelashes();
  head.add(lashes);
  const hairDetail=chestnut(model.getObjectByName('Chestnut'),head);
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
    const wire=[],glass=[],dark=[];
    const tint=new T.Color();
    function part(list,g,color,alpha){
      const k=alpha===undefined?3:4;
      const values=new T.BufferAttribute(new Float32Array(g.getAttribute('position').count*k),k);
      tint.setHex(color);
      for(let i=0;i<values.count;i++){
        values.setXYZ(i,tint.r,tint.g,tint.b);
        if(k===4)values.setW(i,alpha);
      }
      g.deleteAttribute('uv');
      g.setAttribute('color',values);
      list.push(g);
    }
    function rim(path,radius,n,loop=false,tone=0x605444){
      const spline=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)),loop);
      part(wire,new T.TubeGeometry(spline,n,radius,8,loop),tone);
      return spline;
    }
    const bridge=[[0,3.74,35.7],[4.9,3.54,35.16],[7.7,3.15,34.45],[8.64,2.51,33.7]];
    rim([...bridge.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...bridge],.87,24,false,0x79654c);
    const outline=[[8.6,2.4],[10.42,6.75],[17.4,9.31],[32.6,11.48],[47.4,11.43],[59,9.42],[63.62,5.54],
      [64.18,-3.07],[63.47,-13.2],[61.46,-21.15],[56.15,-24.36],[46.82,-25.52],[32.3,-25.85],[21.7,-25.05],
      [15.92,-22.8],[12.72,-17.91],[10.41,-11.78],[8.94,-4.92]];
    for(const s of [-1,1]){
      const path=outline.map(([x,y])=>[s*x,y,35.9-.14*x+.097*y-.00193*(x-32)**2]);
      const curve=rim(path,.59,96,true);
      const center=new T.Vector3(36*s,-6.9,30.72);
      const ring=curve.getPoints(96);
      const lens=new T.BufferGeometry().setFromPoints([center,...ring,...ring.map(p=>p.clone().add(new T.Vector3(0,0,-1.23)))]);
      const index=[];
      for(let i=1;i<=96;i++){
        const k=i+97;
        if(s>0)index.push(0,i+1,i,i,i+1,k,i,k,k+1);
        else index.push(0,i,i+1,i,k,i+1,i,k+1,k);
      }
      lens.setIndex(index);
      lens.computeVertexNormals();
      part(glass,lens,0xc8d7d6,.048);
      const tab=(x,y,z,w,h,d,angle=0,color=0x473e31)=>{
        part(wire,new T.BoxGeometry(w,h,d).rotateY(angle*s).translate(s*x,y,z),color);
      };
      tab(66.36,3.44,25.02,5.6,3.11,1.72,.154);
      tab(69.69,3.42,22.8,1.72,3.05,5.82,-.26);
      tab(70.96,3.5,15.98,1.53,3.06,9.41,-.087,0x3e3328);
      tab(71.68,3.56,8.11,1.42,2.72,7.59,-.069,0x615744);
      tab(73.66,3.63,-17.98,1.67,3.18,44.97,-.082,0x26271c);
      tab(76.81,3.7,-54.1,1.95,3.16,29.58,-.081,0x2e251c);
      for(const z of [5.69,10.4]){
        const x=72.5+.069*(8.11-z);
        part(wire,new T.CylinderGeometry(.88,.88,.42,12).rotateZ(Math.PI/2).translate(s*x,3.56,z),0xb9aa93);
      }
      const arm=[[77.44*s,3.74,-60],[78.1*s,6.17,-74],[78.45*s,6.43,-82],[78.63*s,4.56,-89],
        [79.62*s,0,-94],[79.7*s,-6,-98.5],[78.6*s,-16,-100],[77.3*s,-23,-99]];
      dark.push(new T.TubeGeometry(new T.CatmullRomCurve3(arm.map(p=>new T.Vector3(...p))),28,1.41,8));
      rim([[9.47*s,-7.37,32.92],[11.9*s,-8.56,30.08],[11.07*s,-9.32,27.25]],.43,12,false,0x8b755f);
      part(glass,new T.SphereGeometry(1,16,12).scale(1.03,4.72,2.56).rotateY(-s*.598).rotateZ(s*.44).translate(10.32*s,-9.91,26.54),0x90a8a6,.227);
      tab(11.14,-9.37,27.14,1.41,3.26,1.28,.34,0x284649);
    }
    const metal=finish(0xffffff,.39,.81,{vertexColors:true,envMapIntensity:.41});
    batch(wire,metal,'Wire frames');
    batch(dark,finish(0x261d1a,.39),'Temple tips');
    batch(glass,finish(0xffffff,.16,.18,{vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.08}),'Lenses');
  }
  glasses();
  for(const name of ['Wire frames','Temple tips','Lenses'])head.getObjectByName(name).position.y=-1.3;
  root.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=true;});
  const chest=['Black wool overcoat','Polo and ribbed cashmere','Overcoat sleeves'].map(name=>root.getObjectByName(name));
  for(const part of chest)part.matrixAutoUpdate=false;
  function pose(t,distanceSq=0){
    // Match the bench's close-up range with a little hysteresis at its edge.
    const close=distanceSq<(lashes.visible?20.25:16);
    if(close!==lashes.visible){
      lashes.visible=close;
      hairDetail(close);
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
