import {brows} from './brows.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {legRain} from './moisture.js';
import {tissueResponse} from './dermis.js';
import {longcoat,woolRain} from './trench.js?v=9';
import {sleeves} from './sleeves.js?v=7';
import {wristwatch} from './watch.js?v=3';
import {trousers} from './trousers.js?v=3';
import {lowTops} from './footwear.js';

import {fitPortrait,eyelashes} from './likeness.js?v=5';
import {chestnut} from './chestnut.js?v=5';
import {alexPerformance} from './expressions.js';
import {eyeOptics} from './cornea.js';

// Fade the light on the lower neck where it recedes inside the shirt.
// Measure in the shirt's moving frame so the shading stays with the collar.
function collarShadow(skin,shirt){
  const toShirt=new T.Matrix4(),skinShader=skin.material.onBeforeCompile;
  skin.onBeforeRender=()=>{
    toShirt.copy(shirt.matrixWorld).invert().multiply(skin.matrixWorld);
  };
  skin.material.onBeforeCompile=shader=>{
    skinShader(shader);
    shader.uniforms.toShirt={value:toShirt};
    shader.vertexShader='uniform mat4 toShirt;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec3 collar=(toShirt*vec4(transformed,1.)).xyz*1000.-vec3(29.,1000.,0.);
      if(collar.y<88. && collar.z>174.){
        float across=abs(collar.x);
        float rim=min(68.,2.+across*(.26+.016*across)+.064*collar.x);
        float cover=(1.-smoothstep(-4.,19.,collar.y-rim))*smoothstep(174.,205.,collar.z);
        vColor.rgb*=1.-vec3(.42,.48,.52)*cover;
      }
      #include <project_vertex>`);
  };
}

export function seatAlex(model,envMap,detail) {
  const root=new T.Group(),neck=new T.Group(),head=new T.Group(),eyes=new T.Group();
  root.name='Alex';
  const fitSleeves=longcoat(root,envMap);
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
  fitSleeves(root.getObjectByName('Overcoat sleeves'));
  wristwatch(root,envMap,wrist);
  root.traverse(m=>{
    if(m.name==='Black wool overcoat'||m.name==='Overcoat sleeves'||m.name==='Hands'){
      m.geometry.scale(1000,1000,1000);
      m.scale.setScalar(.001);
      if(m.name==='Hands')m.material.onBeforeCompile=shader=>{
        legRain(shader);
        tissueResponse(shader,true);
      };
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
  const gaze=eyeOptics(head,envMap);
  const skin=model.getObjectByName('Portrait');
  const face=new T.Vector4();
  fitPortrait(model,detail,face);
  collarShadow(skin,root.getObjectByName('Polo and ribbed cashmere'));
  const lashes=eyelashes();
  head.add(lashes);
  const hairDetail=chestnut(model.getObjectByName('Chestnut'),head);
  const stubble=model.getObjectByName('Stubble');
  const expression=alexPerformance(skin,stubble,lashes,gaze,face);
  const groom=brows(skin,head);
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
      part(glass,lens,0xc8d7d6,.021);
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
    // Polished bevels reflect a narrow band of the warm awning and blue door.
    metal.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
        float brass=exp2(-29.*abs(ray.y-.52))*smoothstep(-.36,.48,ray.z);
        float blue=exp2(-19.*abs(ray.x-.64))*smoothstep(-.4,.15,ray.z);
        outgoingLight+=vec3(.78,.57,.34)*brass+vec3(.145,.249,.371)*blue;
        #include <opaque_fragment>
      `);
    };
    batch(wire,metal,'Wire frames');
    batch(dark,finish(0x261d1a,.39),'Temple tips');
    const lenses=finish(0xffffff,.14,.17,{vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.08});
    // Use a continuous optical normal across the triangle fan. The frame's
    // tilt and base curve are in millimetres. Coat only the lenses, keeping
    // the different material of the silicone nose pads in this same draw.
    lenses.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 vCoating;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 slope=vec2(sign(position.x)*(.14+.00386*(abs(position.x)-32.)),
                        -.097+.0066*(position.y+7.));
        vCoating=normalMatrix*vec3(slope,1.);
      `);
      shader.fragmentShader='varying vec3 vCoating;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 view=normalize(vViewPosition);
        if(diffuseColor.a<.1){
          vec3 n=normalize(vCoating);
          float grazing=1.-abs(dot(n,view));
          vec3 ray=reflect(-view,n)*mat3(viewMatrix);
          vec2 uv=ray.xy/max(.4,ray.z);
          uv.y+=.046*uv.x;
          float pane=(1.-smoothstep(.169,.204,abs(uv.y-.223)))
            *(1.-smoothstep(.267,.289,abs(uv.x+.356)))
            *smoothstep(.006,.023,abs(uv.x+.255));
          float rail=exp(-pow2(47.*(uv.y-.106)))*(1.-smoothstep(.16,.34,abs(uv.x+.338)));
          float door=(1.-smoothstep(.038,.058,abs(uv.x-.531)))
            *(1.-smoothstep(.37,.55,abs(uv.y-.045)));
          float band=exp(-pow2(9.*(uv.y+.26*uv.x-.08)));
          float weight=.077+.49*pow2(grazing);
          float gate=smoothstep(.17,.72,ray.z);
          float marquee=exp(-pow2(63.*(uv.y+.011+.018*uv.x)))
            *(1.-smoothstep(.17,.32,abs(uv.x+.347)))
            *smoothstep(.006,.018,abs(uv.x+.255));
          vec3 shine=vec3(.215,.375,.491)*pane+vec3(.38,.56,.59)*rail;
          // An anti-reflective coating picks up cyan at the rim of the
          // lenses. The faint paired rails stay locked to the street.
          float sash=uv.y+.061*uv.x+.193;
          float bar=exp(-pow2(71.*sash))+.34*exp(-pow2(113.*(sash-.039)));
          float frame=smoothstep(.006,.022,abs(uv.x+.063))*
            (1.-smoothstep(.41,.67,abs(uv.x+.21)));
          float edge=exp(-pow2(23.*(uv.x-.46)))*exp(-pow2(3.8*(uv.y+.195)));
          shine+=vec3(.47,1.14,1.01)*marquee;
          shine+=vec3(.079,.355,.43)*bar*frame+vec3(.28,.172,.418)*edge;
          shine+=vec3(.153,.127,.436)*door+vec3(.028,.048,.105)*band;
          #ifdef USE_ENVMAP
            vec3 street=textureCubeUV(envMap,ray,.107).rgb;
            shine+=.39*street/(1.+.62*street);
          #endif
          diffuseColor.a=weight;
          outgoingLight=shine*(.27+.73*gate)+vec3(.025,.037,.051);
        }else{
          diffuseColor.a*=.54+5.86*pow2(1.-abs(dot(normal,view)));
          outgoingLight=totalDiffuse*.18+totalSpecular*1.49;
        }
        #include <opaque_fragment>
      `);
    };
    batch(glass,lenses,'Lenses');
  }
  glasses();
  for(const name of ['Wire frames','Temple tips','Lenses'])head.getObjectByName(name).position.y=-1.3;
  // The lid already covers the globe. Lash ribbons, stitching and nail plates
  // are smaller than a shadow texel and are shaded by the surrounding surface.
  const trim=new Set(['Irides','Eyelashes','Nails','Sneaker stitching','Pixel Watch · sensor and insets']);
  root.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=!trim.has(m.name);});
  const chest=['Black wool overcoat','Polo and ribbed cashmere','Sweater buttons','Overcoat sleeves'].map(name=>root.getObjectByName(name));
  for(const part of chest)part.matrixAutoUpdate=false;
  function pose(t,distanceSq=0,detailScale=1){
    // Match the bench's close-up range with a little hysteresis at its edge.
    const close=distanceSq<(lashes.visible?20.25:16);
    lashes.visible=groom.visible=close;
    hairDetail(close,detailScale/Math.max(.12,distanceSq));
    const smile=expression(t);
    const beat=t%25.4;
    const ease=T.MathUtils.smoothstep;
    const turn=ease(beat,3.9,4.85)*(1-ease(beat,7.65,8.71));
    const nod=ease(beat,5.81,6.29)*(1-ease(beat,6.36,6.98));
    const down=ease(beat,13.81,14.46)*(1-ease(beat,15.56,16.52));
    neck.rotation.set(.117+.015*Math.sin(.91*t)-.021*turn+.036*nod+.031*down,
      .16+.042*Math.sin(.54*t)+.181*turn-.023*down,
      -.047+.012*Math.sin(.43*t)+.035*turn+.011*smile,'YXZ');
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
