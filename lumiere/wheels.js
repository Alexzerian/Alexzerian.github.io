import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import {surfaceWater} from './beads.js';

const pi=Math.PI,turn=2*pi;
const lathe=(rows,n=96)=>new T.LatheGeometry(rows.map(([r,z])=>new T.Vector2(r,z)),n).rotateX(pi/2);
const axle=(r,h,z,n=32)=>new T.CylinderGeometry(r,r,h,n).rotateX(pi/2).translate(0,0,z);
const ring=(r,w,z,n=80)=>new T.TorusGeometry(r,w,6,n).translate(0,0,z);
const slab=(w,h,d,b,x,y,z)=>new RoundedBoxGeometry(w,h,d,1,b).translate(x,y,z);
const profile=(shape,depth,bevel,z)=>new T.ExtrudeGeometry(shape,{
  steps:1,depth,bevelSegments:3,bevelThickness:bevel,bevelSize:bevel,curveSegments:10
}).translate(0,0,z);

function surface(w,h,paint) {
  const canvas=document.createElement('canvas');
  canvas.width=w;
  canvas.height=h;
  const g=canvas.getContext('2d');
  g.textAlign='center';
  g.textBaseline='middle';
  paint(g,w,h);
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  map.wrapS=T.RepeatWrapping;
  map.anisotropy=8;
  return map;
}

function stamp(g,text,x,y,size,ink,spacing=1,weight='bold',wide=1) {
  g.save();
  g.translate(x,y);
  g.scale(wide,1);
  g.font=weight+' '+size+'px Arial, sans-serif';
  g.fillStyle=ink;
  const widths=[...text].map(c=>g.measureText(c).width+spacing);
  let u=(spacing-widths.reduce((a,b)=>a+b,0))/2;
  for(let j=0;j<text.length;j++){
    g.fillText(text[j],u+(widths[j]-spacing)/2,0);
    u+=widths[j];
  }
  g.restore();
}

function rubber(g,w,h) {
  const base=g.createLinearGradient(0,0,0,h);
  for(const [y,v] of [[0,51],[70,132],[96,181],[135,170],[195,148],[218,115],[256,92],[552,113],[612,61],[640,28]])
    base.addColorStop(y/h,'rgb('+v+','+v+','+v+')');
  g.fillStyle=base;
  g.fillRect(0,0,w,h);
  for(const y of [92,111,118,190,195,202,216,599]){
    g.fillStyle='#4d4d4d';g.fillRect(0,y,w,2);
    g.fillStyle='#cdcdcd';g.fillRect(0,y+2,w,2);
  }
  for(let i=0;i<w;i+=4){
    g.fillStyle='#00000028';g.fillRect(i,83,1,29);
    g.fillStyle='#00000052';g.fillRect(i,198,1,15);
  }
  for(const x of [w*.25,w*.75]){
    g.fillStyle='#373737';g.beginPath();g.roundRect(x-439,124,391,59,9);g.fill();
    g.save();g.translate(0,307);g.scale(1,-1);
    stamp(g,'MICHELIN',x-244,154,58,'#dedede',1,'italic 1000',1.155);
    stamp(g,'PILOT SPORT',x+136,153,35,'#3b3b3b',3.8,'italic 900');
    stamp(g,'4 S',x+318,153,34,'#343434',2,'italic 900');
    for(let i=0;i<6;i++)for(let j=0;j<5;j++)if(!((i+j)%2)){
      g.fillStyle='#454545';g.fillRect(x+375+i*9-j*2,131+j*9,9,9);
    }
    stamp(g,'245/40 ZR17',x+673,155,32,'#5d5d5d',2,'bold');
    stamp(g,'95Y',x+834,155,28,'#535353');
    stamp(g,'RADIAL   TUBELESS',x-630,150,19,'#484848',1.8);
    stamp(g,'EXTRA  LOAD',x-635,169,12,'#5b5b5b',2);
    for(const [s,t] of [[-375,'OUTSIDE'],[119,'MICHELIN   TOTAL   PERFORMANCE'],[712,'TREADWEAR  300    TRACTION  AA    TEMPERATURE  A']])
      stamp(g,t,x+s,204,12,'#505050',1);
    for(const offset of [-855,-485,494,891]){
      g.beginPath();g.moveTo(x+offset,183);g.lineTo(x+offset-9,165);g.lineTo(x+offset+9,165);
      g.fillStyle='#ededed';g.fill();
    }
    g.restore();
  }
  function line(points,width,tone){
    g.beginPath();
    g.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)g.lineTo(...points[i]);
    g.lineWidth=width;g.strokeStyle=tone;g.stroke();
  }
  for(const y of [287,366,442,516]){
    for(const [d,c] of [[21,'#969696'],[18,'#171717'],[11,'#070707']])line([[0,y],[w,y]],d,c);
  }
  for(let i=-1;i<=74;i++){
    const x=w*i/74;
    for(const s of [-1,1]){
      g.save();g.translate(x+(s===1?16:0),401.5);g.scale(1,s);
      const groove=[[3,115],[11,129],[17,157],[19,194]];
      line(groove,10,'#a7a7a7');line(groove,7,'#111111');
      line([[23,120],[30,153],[31,182]],2,'#2f2f2f');
      line([[2,41],[16,58],[22,77],[28,112]],6,'#212121');
      line([[22,42],[32,56],[39,84]],2,'#414141');
      line([[10,5],[25,19],[30,37]],3,'#323232');
      g.restore();
    }
  }
  const field=g.getImageData(0,0,w,h);
  let state=191;
  for(let j=0;j<field.data.length;j+=4){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const value=field.data[j]+9*(state/4294967296-.5);
    field.data[j]=field.data[j+1]=field.data[j+2]=value;
  }
  g.putImageData(field,0,0);
}

function tyre(distant=false) {
  const rows=[
    [223,-162,639],[250,-170,638],[292,-154,611],[309,-131,592],[316,-107,582],
    [317,-91,565],[317,-75,528],[311,-73,520],[311,-67,512],[317,-65,504],
    [317,-37,454],[311,-35,446],[311,-29,438],[317,-27,430],
    [317,1,378],[311,3,370],[311,9,362],[317,11,354],
    [317,39,299],[311,41,291],[311,47,283],[317,49,275],
    [316,59,252],[313,68,233],[308,74,216],[299,79,199],[291,82,184],
    [269,86,143],[256,86.4,119],[241,84,90],[234,82,76],[230,84,69],[225,84,61],[220,78,52],[216,67,44]
  ];
  const section=distant?[0,1,2,3,5,21,23,25,27,29,31,32,34].map(i=>rows[i]):rows;
  const geo=lathe(section,distant?64:128), uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)
    uv.setXY(i,1.25-uv.getX(i),section[i%section.length][2]/640);
  return geo;
}

function rotorSurface(g,w,h) {
  g.fillStyle='#bebebe';g.fillRect(0,0,w,h);
  for(let i=0;i<520;i++){
    const v=Math.floor(160+74*Math.sin(i*79.1)*Math.cos(i*17.87));
    g.fillStyle='rgba('+v+','+v+','+v+',.42)';
    g.fillRect(0,(i*37.697)%h,w,.38+.35*Math.cos(i*21.7));
  }
  for(let i=0;i<67;i++){
    const v=84+Math.floor(149*Math.abs(Math.sin(i*44.77)));
    g.fillStyle='rgba('+v+','+v+','+v+',.46)';
    g.fillRect((i*134.83)%w-65,(i*19.27)%h,30+283*Math.sin(i*.73),.82);
  }
  g.lineCap='round';
  for(let i=-1;i<16;i++){
    const x=w*(i+.3)/16;
    for(const [shift,width,c] of [[2,11,'#e7e7e7'],[-1,9,'#545454'],[0,6,'#141414']]){
      g.strokeStyle=c;g.lineWidth=width;g.beginPath();
      const y=i%2?7:48;
      g.moveTo(x+shift,y);
      g.quadraticCurveTo(x+33+shift,y+52,x+(i%2?53:70)+shift,i%2?134:178);
      g.stroke();
    }
  }
  g.fillStyle='#787878';g.fillRect(0,0,w,3);g.fillRect(0,h-4,w,4);
}

function rotor(slices=128){
  const geo=lathe([[169,12],[168,13],[166,13.1],[144,13.12],[120,13.03],[94,13],[91,12.5]],slices);
  const {uv,position}=geo.attributes;
  for(let i=0;i<uv.count;i++){
    uv.setY(i,(169-Math.hypot(position.getX(i),position.getY(i)))/78);
  }
  return geo;
}

function spoke(distant=false) {
  const rows=[
    [72.5,36.25,47.6],[75.8,37.9,48.4],[77,35,48.8],[81,31,51],
    [90,27.8,56],[104,25.4,63.8],[126,24.2,72.5],[149,23.8,78.5],
    [170,24.1,81.1],[183,24.9,81.5],[191,26.5,81],[196,30.8,80.7],
    [198.5,36.6,80.7],[202,45,80.5],[206,47,80]
  ];
  const vertices=[],uv=[],indices=[];
  const edge=[[-1,-2,-23],[-1,0,-21],[-1,0,-3],[-1,1,-1],[-1,3,0],[-.6,2,.73],[0,0,1],
    [.6,-2,.73],[1,-3.1,0],[1,-1,-1],[1,0,-3],[1,0,-21],[1,2,-23]];
  if(distant){
    for(const i of [12,10,8,6,4,2,1])rows.splice(i,1);
    for(const i of [11,9,7,5,3,1])edge.splice(i,1);
  }
  const count=edge.length;
  for(let i=0;i<rows.length;i++){
    const [r,w,z]=rows[i];
    for(let j=0;j<count;j++){
      const [side,extra,depth]=edge[j];
      const a=side*Math.asin(w/r)+(i<2?0:extra/r);
      vertices.push(Math.sin(a)*r,Math.cos(a)*r,z+depth);
      uv.push(j/count,i/rows.length);
      if(!i||!j)continue;
      const a0=(i-1)*count+j-1,b=a0+1,c=a0+count,d=c+1;
      indices.push(a0,b,c,c,b,d);
      if(j===count-1)indices.push(b,a0-count+2,d,d,a0-count+2,c-count+2);
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  return g;
}

function hub() {
  const boss=new T.Shape();
  boss.absarc(0,0,75.7,0,turn,false);
  const bore=(x,y,r)=>{
    const path=new T.Path();path.absarc(x,y,r,0,turn,true);boss.holes.push(path);
  };
  bore(0,0,31);
  for(let j=0;j<10;j++){
    const a=j*pi/5;
    bore(-Math.sin(a)*55.9,Math.cos(a)*55.9,j%2?13:13.35);
  }
  return profile(boss,21.6,1.35,25.3);
}

function bodyOfCaliper(front,distant){
  const edge=front?
    [[107,10],[103,31],[105,43],[111,52],[110,64],[116,74],[127,77],
      [149,76],[160,70],[171,46],[171,37],[165,30],[164,8]]:
    [[109,9],[117,22],[138,42],[149,55],[158,55],[168,49],[174,33],
      [175,23],[166,17],[162,12]];
  const points=edge.map(([x,y])=>new T.Vector2(x,y));
  for(let i=edge.length-1;i>=0;i--)points.push(new T.Vector2(edge[i][0],-edge[i][1]));
  return new T.ExtrudeGeometry(new T.Shape(points),{
    depth:distant?20:7,bevelEnabled:!distant,bevelSize:3,bevelThickness:3,bevelSegments:2
  }).translate(0,0,distant?14:22);
}

function grouping(parent) {
  const bins=new Map();
  function add(mat,geo,color=0xffffff){
    if(!bins.has(mat))bins.set(mat,[]);
    const n=geo.attributes.position.count;
    if(!geo.index)geo.setIndex(Array.from({length:n},(_,i)=>i));
    if(mat.vertexColors){
      const rgb=new T.Color(color);
      const data=new Float32Array(n*3);
      for(let i=0;i<n;i++)rgb.toArray(data,3*i);
      geo.setAttribute('color',new T.BufferAttribute(data,3));
    }
    bins.get(mat).push(geo);
  }
  add.finish=()=>{
    for(const [mat,parts] of bins){
      const geo=parts.length===1?parts[0]:mergeGeometries(parts);
      const mesh=new T.Mesh(geo,mat);
      mesh.name=mat.name;
      mesh.castShadow=mat.name==='Sidewall' || mat.name==='Forged rim';
      mesh.receiveShadow=true;
      parent.add(mesh);
    }
  };
  return add;
}

function brakes(m) {
  const group=new T.Group(),add=grouping(group);
  add(m.steel,axle(167,12,-8,96),0x353640);
  add(m.steel,axle(169,4,10,96),0x999491);
  add(m.steel,axle(169,4,-16,96),0x898783);
  for(let i=0;i<52;i++)
    add(m.steel,new T.BoxGeometry(3,14,10).translate(0,161,3).rotateZ(turn*i/52),0x87807e);
  add(m.disc,rotor());
  add(m.steel,lathe([[94,9],[94,13],[89,15],[87,19],[82,21],[63,21],[58,18],[0,18]],80),0x414146);
  add(m.steel,ring(88,1.1,16.8,64),0x51443c);
  for(let j=0;j<10;j++)
    add(m.steel,axle(3.27,2,21,6).translate(0,80,0).rotateZ(turn*j/10),0x898487);
  add.finish();
  return group;
}

function fixedBrake(m,front,distant=false) {
  const group=new T.Group(),add=grouping(group);
  const face=bodyOfCaliper(front,distant);
  const x=front?136:137, width=front?92:48;
  add(m.cast,face,0x796f62);
  if(!distant){
    const pinX=front?168:171,pinY=front?42:26;
    const inner=geo=>geo.clone().rotateX(pi).translate(0,0,-5);
    add(m.cast,inner(face),0x534f4c);
    const pad=slab(front?53:41,front?106:62,6,2,front?137:143,0,16.6);
    add(m.steel,pad,0x37343a);
    add(m.steel,inner(pad),0x292834);
    for(const y of front?[-29,29]:[0]){
      const barrel=lathe([[26,28],[26,32],[25,34],[22,36],[18,36.6],[0,36.6]],20)
        .translate(front?131:137,y,0);
      add(m.cast,barrel,0x746b61);
      add(m.cast,inner(barrel),0x534f4c);
    }
    add(m.cast,slab(front?24:16,width+9,10,3,x,0,35),0x807668);
    for(const s of [-1,1]){
      const angle=s*(front?.39:.28);
      add(m.cast,slab(16,front?32:27,65,4,179,0,-2.5).rotateZ(angle),0x635d55);
      if(front){
        for(const y of [-11,-4,4,11])
          add(m.cast,slab(5,3.5,58,1.5,187,y,-2.5).rotateZ(angle),0x797064);
        for(const y of [9,21,33,45])
          add(m.cast,slab(18,3.6,6,1.6,155,s*y,33.5),0x81786c);
      }
      const bolt=(geo,color)=>add(m.steel,geo.translate(front?121:155,s*(front?63:45),0),color);
      bolt(axle(7.5,2,32,14),0x3a3533);
      bolt(axle(5.8,4,34,6),0x998d7e);
      bolt(axle(3,1,36,6),0x463f39);
      const pin=(geo,color)=>add(m.steel,geo.translate(pinX,s*pinY,0),color);
      for(const z of [16.6,-21.6])
        pin(new T.BoxGeometry(14,11,5).translate(-3,0,z),0x474347);
      pin(axle(2.7,73,-3,10),0x938d85);
      pin(axle(5,2,32,12),0x373234);
      pin(axle(3.8,2,33.5,12),0xa49d93);
    }
    add(m.steel,new T.BoxGeometry(1.4,2*pinY+4,12).translate(pinX+3,0,-2.5),0x918d86);
    add(m.steel,new T.BoxGeometry(2,12,45).translate(pinX+3,0,-2.5),0xa5a099);
    const bleeder=(geo,color)=>add(m.steel,geo.rotateX(-pi/2).translate(front?133:154,front?78:57,-29),color);
    bleeder(axle(5,10,3,6),0xada084);
    bleeder(axle(2.8,5,10,10),0x89817b);
    bleeder(axle(4.1,7,14,10),0x36363c);
  }
  add(m.mark,new T.PlaneGeometry(width,width*.217).rotateZ(pi/2).translate(x,0,distant?34.17:40.17));
  add.finish();
  return group;
}

function valve(add,m){
  const stem=(geo,color)=>add(m.steel,geo.rotateX(-.55).translate(0,-205,72.5).rotateZ(-pi/6),color);
  stem(axle(6.35,5,0,20),0x141419);
  stem(axle(5.41,3.7,3,6),0xb5b3b5);
  stem(axle(3.45,14,10,16),0x636574);
  for(const z of [6,7,8,9])stem(ring(3.52,.36,z,14),0xcac3bc);
  stem(axle(4.53,9,16,16),0x16151a);
  stem(ring(4.31,.46,12,16),0x82858c);
  stem(axle(3.51,.6,20.4,20),0x323641);
  for(let i=0;i<14;i++)
    stem(axle(.48,6,16,5).translate(0,4.4,0).rotateZ(turn*i/14),0x26282b);
}

function rollingWheel(m) {
  const wheel=new T.Group(),add=grouping(wheel);
  add(m.tyre,tyre());
  add(m.rim,lathe([[222,-153],[225,-148],[224,70],[226,75],[226,81],[224.5,84],
    [221,85],[218,83],[217,81.3],[211,80.6],[208,81.6],[205,81.6],[202,80.5],
    [201,77],[201,67],[202,63],[209,52],[210,-145],[213,-153]],112),0x676771);
  add(m.steel,ring(221,1.01,84.7,112),0xc0bcc4);
  add(m.steel,ring(216,.73,81.4,96),0x3b3a40);
  add(m.rim,hub(),0x50505a);
  add(m.steel,axle(74,9,23,64),0x101019);
  const arm=spoke();
  for(let i=0;i<6;i++)
    add(m.rim,arm.clone().rotateZ(turn*i/6),0x77777e);
  add(m.steel,ring(75.7,1.4,47.6),0x35343e);
  add(m.steel,axle(30.9,24,36,64),0x15151a);
  add(m.rim,lathe([[29,42],[29.6,48],[28.4,50],[26,51],[18,51.65],[0,52]],56),0x5c5b65);
  add(m.steel,ring(26.7,.65,50.9,56),0xafb0b4);
  add(m.steel,ring(23,.52,51.4,56),0x24242a);
  const badge=[[-9,0,18,-.52],[0,0,18,-.52],[9,0,18,-.52]];
  for(const [x,y,h,a] of badge)
    add(m.steel,new T.BoxGeometry(3.9,h,1.3).rotateZ(a).translate(x,y,52),0xc4c3c6);
  for(let j=0;j<5;j++){
    const a=turn*j/5;
    const fit=(geo,tone)=>add(m.steel,geo.translate(0,55.9,0).rotateZ(a),tone);
    fit(axle(11.7,5,30,24),0x707077);
    fit(axle(10.6,11,37,6),0xb5afb2);
    fit(axle(9.6,1.15,43,6),0x777680);
    fit(axle(6.7,1,43.88,16),0x201f24);
    fit(ring(6.7,.49,44.45,16),0xc0b6b5);
    fit(axle(4.95,.95,44.45,16),0x4c4a4e);
  }
  valve(add,m);
  add.finish();
  return wheel;
}

function textureWheel(material,kind,clock) {
  const exposed=kind==='rubber'||kind==='alloy';
  material.customProgramCacheKey=()=>kind;
  material.onBeforeCompile=shader=>{
    shader.uniforms.rainTime=clock;
    shader.vertexShader='varying vec3 wheelPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwheelPoint=position;');
    shader.fragmentShader='varying vec3 wheelPoint;\n'+(exposed?surfaceWater:'')+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec3 dust=fract(wheelPoint*vec3(.47,.73,.61));
        dust+=dot(dust,dust.zyx+33.08);
        float span=max(length(dFdx(wheelPoint)),length(dFdy(wheelPoint)));
        float grit=(fract((dust.x+dust.z)*dust.y)-.5)*(1.-smoothstep(.41,2.2,span));
        float rad=length(wheelPoint.xy);
        ${kind==='disc'?`
          float wear=sin(rad*6.92)*.46+sin(rad*13.74)*.34+sin(rad*21.22)*.20;
          float brush=wear*(1.-smoothstep(.12,.68,span));
          roughnessFactor+=.041*brush+grit*.045;
          diffuseColor.rgb*=.94+.081*brush+.06*grit;
        `:kind==='cast'?`
          diffuseColor.rgb*=1.+grit*.31;
          roughnessFactor+=.21*grit;
        `:`
          diffuseColor.rgb*=1.+.081*grit;
          roughnessFactor+=.066*grit;
          float film=0.;
        `}
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        ${exposed?`
          vec3 dx=normalize(dFdx(wheelPoint)), dy=normalize(dFdy(wheelPoint));
          if(span<2.8&&wheelPoint.z>24.) {
            vec3 bend=vec3(0.);
            vec2 strength=vec2(0.);
            mist(wheelPoint*.00155,vec3(0.,0.,1.),max(.00002,span*.00155),.47,bend,strength);
            film=min(1.,strength.x);
            normal=normalize(normal+vec3(dot(dx,bend),dot(dy,bend),0.)*.63);
            roughnessFactor=mix(roughnessFactor,.136,film*.91);
          }
        `:''}
      `)
      .replace('#include <opaque_fragment>',`
        ${kind==='disc'?`
          float angle=atan(wheelPoint.y,wheelPoint.x);
          float spokeShade=1.-smoothstep(.09,.39,abs(sin(angle*3.+1.5708)));
          float edgeShade=smoothstep(141.,170.,rad)*.27+1.-smoothstep(89.,107.,rad);
          outgoingLight*=.79-.15*spokeShade-.22*edgeShade;
        `:kind==='alloy'?`
          outgoingLight*=mix(.26,1.,smoothstep(21.,79.,wheelPoint.z))+.04*film;
        `:kind==='rubber'?`
          outgoingLight*=.78+.29*smoothstep(218.,266.,rad)-.13*smoothstep(300.,316.,rad);
        `:`
          outgoingLight*=1.+grit*.18;
        `}
        #include <opaque_fragment>
      `);
  };
}

function streetWheel(m){
  const wheel=new T.Group(),disc=new T.Group();
  const spin=grouping(wheel),stop=grouping(disc);
  spin(m.tyre,tyre(true));
  spin(m.rim,lathe([[222,-153],[226,73],[226,81],[221,85],[217,81],[208,81.6],[202,80.5],[201,67],[210,52],[211,-153]],64),0x676771);
  spin(m.rim,axle(76,22,36,32),0x4f4e58);
  spin(m.rim,axle(30.7,6,49,16),0x63636f);
  const arm=spoke(true);
  for(let j=0;j<6;j++)spin(m.rim,arm.clone().rotateZ(turn*j/6),0x77777e);
  for(let j=0;j<10;j++)spin(m.rim,new T.CircleGeometry(12.5,8).translate(0,56,47.4).rotateZ(pi*j/5),j%2?0x101016:0x363641);
  spin(m.rim,axle(5,12,78,6).translate(0,-205,0).rotateZ(-pi/6),0x241e26);
  stop(m.disc,rotor(48));
  spin.finish();
  stop.finish();
  return {wheel,disc,front:fixedBrake(m,true,true),rear:fixedBrake(m,false,true)};
}

function assemble(set,side,front) {
  const disk=set.wheel.clone(),rotor=set.disc.clone(),brake=(front?set.front:set.rear).clone();
  const scale=front?1:.93,flipped=(front?1:-1)===side;
  rotor.scale.set(scale,scale,1);
  brake.scale.set(scale,scale,1);
  brake.rotation.z=(flipped?pi:0)+(front?-.065:.037)*side;
  const hardware=brake.getObjectByName('Wheel hardware');
  if(flipped&&hardware)hardware.scale.y=-1;
  disk.rotation.z=front?.067:-.21;
  disk.add(rotor);
  return [disk,brake];
}

function wheelKit(envMap,clock){
  const finish=(name,metalness,roughness,envMapIntensity,other={})=>
    new T.MeshStandardMaterial({name,metalness,roughness,envMapIntensity,envMap,vertexColors:true,...other});
  const tread=surface(4096,640,rubber);
  const track=surface(2048,192,rotorSurface);
  const emblem=surface(512,128,g=>stamp(g,'NISSAN',256,66,111,'white',2,'italic 1000',1.06));
  emblem.flipY=true;
  const m={
    tyre:finish('Sidewall',.04,.41,1.22,{color:0x3b3b40,vertexColors:false,map:tread,bumpMap:tread,bumpScale:.42}),
    rim:finish('Forged rim',.74,.295,2.23),
    steel:finish('Wheel hardware',.78,.265,1.98),
    disc:finish('Slotted rotor',.79,.35,1.98,{color:0x9b9997,vertexColors:false,map:track,bumpMap:track,bumpScale:.19}),
    cast:finish('Fixed caliper',.46,.413,1.82),
    mark:finish('Casting mark',.23,.35,1.1,{vertexColors:false,map:emblem,alphaTest:.39})
  };
  textureWheel(m.tyre,'rubber',clock);
  textureWheel(m.rim,'alloy',clock);
  textureWheel(m.disc,'disc',clock);
  textureWheel(m.cast,'cast',clock);
  const wheel=rollingWheel(m),disc=brakes(m);
  return {wheel,disc,front:fixedBrake(m,true),rear:fixedBrake(m,false),
    street:streetWheel(m),finishes:Object.values(m)};
}

let kit;
export function mountWheels(root,envMap,clock){
  kit??=wheelKit(envMap,clock);
  const rollers=[],tiers=[];
  const point=new T.Vector3();
  for(const side of [-1,1])for(const x of [1.284,-1.3215]){
    const front=x>0;
    const roller=new T.Group(),axle=new T.Group();
    const [disk,brake]=assemble(kit,side,front);
    const [simple,pad]=assemble(kit.street,side,front);
    simple.visible=pad.visible=false;
    roller.add(disk,simple);
    axle.add(roller,brake,pad);
    tiers.push({axle,disk,brake,simple,pad});
    axle.position.set(x,.3172,side*.789);
    axle.rotation.y=side<0?pi:0;
    axle.scale.setScalar(.001);
    root.add(axle);
    rollers.push(roller);
    roller.userData.side=side;
  }
  root.userData.wheelDetail=camera=>{
    root.updateWorldMatrix(true,false);
    const zoom=camera.projectionMatrix.elements[5];
    for(const {axle,disk,brake,simple,pad} of tiers){
      point.copy(axle.position).applyMatrix4(root.matrixWorld);
      const fine=point.distanceTo(camera.position)<(disk.visible?2.51:2.13)*zoom;
      disk.visible=brake.visible=fine;
      simple.visible=pad.visible=!fine;
    }
  };
  root.userData.rollers=rollers;
  return kit.finishes;
}
