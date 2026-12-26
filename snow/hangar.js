import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {riders} from './roster.js?v=7';

const {PI,cos,sin}=Math;
const navy=0x101828,seal=0x080e1b,blue=0x254973,steel=0x647e94,rail=0x96abb9;
const glow=0x81edff,white=0xfff9ed;
export const group=(parent,x=0,y=0,z=0)=>{
  const o=new T.Group();o.position.set(x,y,z);parent.add(o);return o;
};
function painted(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
const floorMap=painted(256,256,c=>{
  c.fillStyle='#334661';c.fillRect(0,0,256,256);
  for(let i=-1;i<=8;i++)for(let j=-1;j<=8;j++) {
    c.save();c.translate(i*32+16,j*32+16);
    c.rotate((i+j)%2?PI/4:-PI/4);
    for(const [ink,x] of [['#091624',2],['#7992a8',-2],['#3c5067',0]]) {
      c.fillStyle=ink;c.beginPath();c.ellipse(x,0,4,17,0,0,PI*2);c.fill();
    }
    c.restore();
  }
});
floorMap.wrapS=floorMap.wrapT=T.RepeatWrapping;
floorMap.repeat.set(5,4.5);
const tread=new T.MeshStandardMaterial({map:floorMap,bumpMap:floorMap,bumpScale:.006,roughness:.44,metalness:.36});
// One small environment shared by the painted panels, machined edges and decks.
// The three softboxes stay fixed while the hangar turns under them.
export function hangarLights(scene){
  const width=256,height=128,pixels=new Uint16Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=x/width,v=y/height;
    const strip=Math.abs(.5-v)<.042&&Math.sin(24*Math.PI*u)>.2?1.3:0;
    const arc=v>.68&&v<.87&&Math.sin(8*Math.PI*u)>.25?2.65:0;
    const key=Math.max(0,1-((u-.245)/.091)**2-((v-.59)/.084)**2)*2.3;
    const sky=v>.3?.32:0;
    const at=4*(y*width+x);
    pixels[at]=T.DataUtils.toHalfFloat(.023+.19*sky+.28*strip+1.1*arc+key);
    pixels[at+1]=T.DataUtils.toHalfFloat(.03+.37*sky+.59*strip+1.03*arc+.66*key);
    pixels[at+2]=T.DataUtils.toHalfFloat(.044+.68*sky+strip+1.19*arc+.4*key);
    pixels[at+3]=T.DataUtils.toHalfFloat(1);
  }
  const reflection=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.HalfFloatType);
  reflection.mapping=T.EquirectangularReflectionMapping;
  reflection.needsUpdate=true;
  scene.environment=reflection;
  scene.environmentIntensity=.47;
}
// The same brushed pattern runs continuously around the frame, including the bevels.
const grain=painted(512,512,(c,w,h)=>{
  let seed=9874;
  const rnd=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const image=c.createImageData(w,h);
  for(let i=0;i<h;i++){
    let line=rnd()*21;
    for(let j=0;j<w;j++){
      if(rnd()<.018)line=rnd()*21;
      const k=(i*w+j)*4,gray=199+line+rnd()*34;
      image.data[k]=gray;image.data[k+1]=gray+3;image.data[k+2]=gray+5;image.data[k+3]=255;
    }
  }
  c.putImageData(image,0,0);
  for(let j=0;j<640;j++){
    const x=rnd()*w,y=rnd()*h;
    c.strokeStyle=j%3?'#000e2217':'#ffffff77';c.lineWidth=.2+rnd()*.7;
    c.beginPath();c.moveTo(x,y);c.lineTo(x+7+22*rnd(),y-1+3*rnd());c.stroke();
  }
});
grain.wrapS=grain.wrapT=T.RepeatWrapping;
const brushed=new T.MeshStandardMaterial({vertexColors:true,map:grain,metalness:.64,roughness:.365,roughnessMap:grain,side:T.DoubleSide});
const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
export const halo=painted(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64);
  [[0,1],[.09,.77],[.23,.43],[.51,.13],[1,0]].forEach(([p,a])=>g.addColorStop(p,'rgba(255,255,255,'+a+')'));
  c.fillStyle=g;c.fillRect(0,0,128,128);
});
// Two soft eight-point glints in one sprite for each tall lamp.
const bulb=painted(128,128,c=>{
  c.globalCompositeOperation='lighter';
  for(const y of [51,77]){
    c.drawImage(halo.image,1,y-50,126,100);
    c.save();c.translate(64,y);
    const fade=c.createLinearGradient(0,0,42,0);
    fade.addColorStop(0,'white');fade.addColorStop(.36,'#ffffffc0');fade.addColorStop(1,'#ffffff00');
    c.fillStyle=fade;c.shadowColor='#fff';c.shadowBlur=6;
    for(let i=0;i<8;i++){
      c.rotate(PI/4);
      c.beginPath();c.moveTo(0,-6);c.lineTo(i%2?41:35,0);c.lineTo(0,6);c.fill();
    }
    c.restore();
  }
});
export function lamp(parent,x,y,z,size,color=glow,opacity=.45) {
  const mat=new T.SpriteMaterial({map:halo,color,blending:T.AdditiveBlending,opacity,depthWrite:false,fog:false});
  const light=new T.Sprite(mat);light.position.set(x,y,z);light.scale.setScalar(size);
  parent.add(light);return light;
}
export function surface(parent,material,x,y,z,w,h,ground=false){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);
  mesh.position.set(x,y,z);if(ground)mesh.rotation.x=-PI/2;parent.add(mesh);
  return mesh;
}
export function pool(parent,x,y,z,w,h,color,opacity=.6,add=true){
  return surface(parent,new T.MeshBasicMaterial({color,map:halo,transparent:true,opacity,depthWrite:false,
    blending:add?T.AdditiveBlending:T.NormalBlending}),x,y,z,w,h,true);
}
// Merge fixed parts once. Identical bays then share the same two buffers.
export function factory(parent){
  const bins=[[],[]];
  function part(geometry,tint,x,y,z,rx=0,ry=0,rz=0,shine=false){
    const g=geometry.index?geometry.toNonIndexed():geometry;
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const c=new T.Color(tint),pos=g.attributes.position,norm=g.attributes.normal;
    const colors=new Float32Array(pos.count*3),uv=new Float32Array(pos.count*2);
    for(let k=0;k<pos.count;k++){
      const x=pos.getX(k),y=pos.getY(k),z=pos.getZ(k);
      const side=Math.abs(norm.getX(k))>.72,flat=Math.abs(norm.getY(k))>.72;
      uv[k*2]=(side?z:x)*.67;
      uv[k*2+1]=(flat?z:y)*.67;
      const ao=shine?1:.81+.19*(norm.getY(k)+1)*.5;
      colors[k*3]=c.r*ao;colors[k*3+1]=c.g*ao;colors[k*3+2]=c.b*ao;
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.setAttribute('uv',new T.BufferAttribute(uv,2));
    bins[+shine].push(g);
    return g;
  }
  const box=(t,x,y,z,w,h,d,...a)=>part(new T.BoxGeometry(w,h,d),t,x,y,z,...a);
  const led=(t,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>box(t,x,y,z,w,h,d,rx,ry,rz,true);
  const circle=(t,x,y,z,r,h,theta=PI/2,n=24,...a)=>part(new T.CylinderGeometry(r,r,h,n),t,x,y,z,theta,...a);
  const tube=(t,x,y,z,r,w,angle=0,shine=false)=>part(new T.TorusGeometry(r,w,6,40),t,x,y,z,angle,0,0,shine);
  function slab(t,pts,z,d){
    const outline=new T.Shape(pts.map(([x,y])=>new T.Vector2(x,y)));
    part(new T.ExtrudeGeometry(outline,{depth:d,bevelSegments:1,bevelSize:.015,bevelThickness:.018}),t,0,0,z);
  }
  function finish(){
    bins.forEach((b,i)=>{
      if(!b.length)return;
      const mesh=new T.Mesh(mergeGeometries(b),i?lit:brushed);parent.add(mesh);
    });
    return parent;
  }
  return {part:(t,g,...a)=>part(g,t,...a),box,led,tube,slab,circle,finish};
}

function poster(r){
  const palettes=[
    ['#fbac10','#ff2745','#2196ff','#5742e1'],['#351890','#4cadff','#ffb3fa','#56ebfe'],
    ['#e2154d','#ff9956','#6b228e','#ffdc41'],['#b722a6','#61096c','#fe9ef2','#36e7ff'],
    ['#454b24','#627728','#ec8121','#0e1a36'],['#1050b2','#5af1fa','#e63647','#152253'],
    ['#171128','#ff3f17','#391276','#0ff6d5'],['#00768e','#7bf007','#17bdf9','#1a1435'],
    ['#2038ad','#700eff','#13d9fc','#daf455'],['#f64cb3','#793477','#abefff','#ff535f'],
    ['#060812','#bd3811','#ef8c15','#00557d'],['#f52f24','#9ae532','#13458e','#ff8912']
  ];
  const [a,b,d,e]=palettes[r.i],round=r.i%3===0;
  return painted(512,576,(c,w,h)=>{
    const gradient=c.createLinearGradient(0,0,w,h);
    gradient.addColorStop(0,a);gradient.addColorStop(1,b);c.fillStyle=gradient;c.fillRect(0,0,w,h);
    c.save();c.translate(w*.55,h*.58);c.rotate(-.38+r.i*.71);
    for(let i=0;i<12;i++){
      c.rotate(PI/6);
      c.fillStyle=i%2?e+'77':d+'9d';c.beginPath();c.moveTo(0,0);c.lineTo(-90,510);c.lineTo(80,510);c.fill();
    }
    if(round){
      for(let i=0;i<4;i++){
        c.rotate(PI/2);c.beginPath();c.arc(185,135,124,0,2*PI);c.fillStyle=[a,b,d,e][i];c.fill();
        c.strokeStyle='white';c.lineWidth=8;c.stroke();
      }
    }else{
      c.lineWidth=18;
      for(let i=0;i<3;i++){
        c.beginPath();c.ellipse(0,0,100+i*91,66+i*85,.7+i*1.26,0,2*PI);
        c.strokeStyle=i===0?'white':e;c.stroke();
      }
    }
    c.restore();
    c.save();c.translate(255,124);c.rotate(round?.018:-.135);
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    c.font=(r.female?'italic ':'')+'1000 154px "Arial Black","Segoe UI Black",Arial';
    const title=r.female?r.name:r.name.toUpperCase();
    c.scale(425/c.measureText(title).width,1);
    for(const [col,line,y] of [['#26103c',36,15],['white',24,0],[a,14,0]]) {
      c.strokeStyle=col;c.lineWidth=line;c.strokeText(title,0,y);
    }
    c.fillStyle=r.female?'#fffaff':'#fff34d';c.fillText(title,0,0);c.restore();
    c.fillStyle='#1e002e14';for(let y=0;y<h;y+=4)c.fillRect(0,y,w,1);
  });
}

export function stalls(hub) {
  const bay=new T.Group(),{part,box,led,circle,tube,finish}=factory(bay);
  box(navy,0,1.42,-1.14,2.65,3.27,.27);
  box(steel,0,1.68,-.984,1.81,1.82,.08);box(seal,0,1.68,-.93,1.78,1.8,.08);
  box(blue,0,-.17,0,3.05,.31,2.5);
  const floor=surface(bay,tread,0,-.009,.135,2.96,2.26,true);
  floor.receiveShadow=true;
  box(navy,0,2.91,-.56,2.91,.35,1.69);
  box(steel,0,2.71,.215,2.8,.092,.16);
  box(seal,0,2.79,.29,2.76,.28,.12);
  for(let j=-3;j<=3;j++) {
    led(white,.375*j,2.796,.357,.322,.198,.04);
    for(let i=-1;i<=1;i++)box(rail,.375*j,2.79+.048*i,.382,.322,.007,.01);
  }
  // Flush speaker stacks. Each driver has a recessed diaphragm, dust cap,
  // rubber surround and a metal trim ring. The sloping truss carries the roof.
  for(const s of [-1,1]){
    const x=s*1.177;
    box(0x0b1018,x,1.36,-.738,.53,2.76,.637);
    box(0x263d52,s*.913,1.36,-.726,.036,2.745,.66);
    box(0x425a77,s*.901,1.38,-.393,.02,2.713,.02);
    box(0x151d2b,x,.127,-.417,.51,.239,.05);
    for(let j=0;j<5;j++)box(seal,x,.064+j*.033,-.38,.391,.016,.059);
    for(let i=0;i<3;i++){
      const r=.223-i*.031,y=.596+i*.708,z=-.387;
      circle(0x060811,x,y,z-.015,r+.019,.04);
      const cone=new T.LatheGeometry([
        new T.Vector2(0,-.028),new T.Vector2(r*.28,-.03),new T.Vector2(r*.842,.021),
        new T.Vector2(r*.894,.016),new T.Vector2(r*.935,.032),new T.Vector2(r,.028)
      ],24);
      part(0x25364b,cone,x,y,z,PI/2);
      part(0x121b28,new T.SphereGeometry(r*.32,16,8).scale(1,1,.54),x,y,z-.01);
      tube(0x090e1b,x,y,z+.025,r*.91,.015);
      tube(0x516377,x,y,z+.034,r,.006);
      for(const v of [-1,1])for(const h of [-1,1])
        circle(steel,x+h*.204,y+v*(r+.016),z-.02,.009,.052,PI/2,7);
    }
    // Splayed, inset aluminium beams and a restrained blue tracer.
    for(const [t,u,v,d] of [[0x111a28,0,-.04,.18],[0x65788c,.01,.03,.154],
        [0x29384c,.01,.092,.108],[0x0a1824,.01,.138,.056]]){
      box(t,s*(1.442+u),1.3,.136+v,d,3.409,.175,-.591,-s*.125,-s*.036);
    }
    led(0x88d8ee,s*1.452,1.33,.373,.017,3.126,.014,-.591,-s*.125,-s*.036);
    box(steel,s*1.546,.057,1.026,.302,.112,.49);
    box(0x344858,s*1.49,.136,1.031,.223,.12,.267);
    for(let j=-1;j<=1;j+=2)circle(rail,s*1.492+j*.081,.112,1.171,.016,.033,PI/2,8);
    box(0x31455b,s*1.513,.021,.28,.114,.1,1.99,0,s*.15);
    led(0x70b6d7,s*1.513,.074,.28,.022,.01,1.99,0,s*.15);
    // Bent bench frame and end supports.
    const bent=new T.CatmullRomCurve3([[.02,-.355],[.391,-.487],[.492,-.54],[.498,-.715],[.588,-.779],[.824,-.81]]
      .map(([y,z])=>new T.Vector3(s*.656,y,z)));
    part(rail,new T.TubeGeometry(bent,15,.021,7,false),0,0,0);
    box(steel,s*.656,.021,-.351,.114,.031,.21);
    box(steel,s*.656,.261,-.713,.036,.5,.057,-.089);
    box(0x1e2731,s*.656,.462,-.542,.061,.034,.355);
  }
  box(0x1a232d,0,.487,-.587,1.849,.05,.407);
  box(0x253042,0,.709,-.799,1.784,.221,.062,-.14);
  for(let i=0;i<3;i++){
    box(0x966445,0,.515,-.465-.124*i,1.78,.043,.117);
    box(0x613a2c,0,.502,-.465-.124*i,1.79,.022,.113);
  }
  for(let i=0;i<2;i++){
    const y=.651+.115*i,z=-.755-.015*i;
    box(0x966748,0,y,z,1.785,.105,.042,-.14);
    for(const s of [-1,1])circle(rail,s*.655,y,z+.023,.009,.006,PI/2,8);
  }
  for(const s of [-1,1]){
    box(rail,s*.849,1.713,-.889,.019,1.631,.042);
    box(steel,0,1.694+.843*s,-.885,1.7,.034,.04);
  }
  box(0x335370,0,-.155,1.245,2.95,.27,.157);
  led(white,0,-.089,1.329,1.53,.074,.027);
  box(navy,0,-.195,3.57,1.6,.26,4.7);
  for(const s of [-1,1])led(0x369ddc,.756*s,-.059,3.59,.05,.013,4.64);
  finish();
  pool(bay,0,.0015,.22,3,2.31,0x99daff,.33);
  pool(bay,0,.003,.055,1.34,1.04,0x000912,.88,false);
  lamp(bay,0,2.847,.435,1.61,0xbdedff,.74);
  return riders.map((r,i)=>{
    const podium=group(hub);podium.rotation.y=PI*i/6;
    const set=bay.clone();podium.add(set);set.position.z=6;
    const posterMat=new T.MeshBasicMaterial({map:poster(r)});
    surface(set,posterMat,0,1.694,-.875,1.645,1.64);
    const poolLight=pool(set,0,.004,.17,2.53,2.1,r.accent,.127);
    return {podium,set,posterMat,poolLight};
  });
}

function mark(locked=false) {
  return painted(768,384,(c,w,h)=>{
    const g=c.createRadialGradient(348,199,6,377,209,412);
    g.addColorStop(0,'#75c9c3');g.addColorStop(.65,'#2a6973');g.addColorStop(1,'#072336');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.strokeStyle='#06233138';c.lineWidth=2;
    for(let i=1;i<12;i++){
      c.beginPath();c.moveTo(i*64,0);c.lineTo(i*64,h);c.stroke();
      c.beginPath();c.moveTo(0,i*64);c.lineTo(w,i*64);c.stroke();
    }
    c.translate(384,192);
    for(const [dy,shade] of [[4,'#d0fff370'],[0,'#03243798']]){
      c.save();c.translate(0,dy);
      c.strokeStyle=c.fillStyle=shade;c.lineWidth=9;c.lineJoin='round';c.lineCap='round';
      c.beginPath();c.ellipse(0,0,300,158,0,0,PI*2);c.stroke();
      if(locked){
        c.lineWidth=21;c.beginPath();c.arc(0,-16,43,PI,2*PI);c.stroke();
        c.beginPath();c.roundRect(-74,-13,148,96,12);c.fill();
        c.fillStyle='#578f9a';c.beginPath();c.arc(0,26,11,0,2*PI);c.fill();c.fillRect(-5,32,10,25);
      }else{
        c.lineWidth=21;c.beginPath();c.moveTo(-176,56);c.lineTo(-107,-33);c.lineTo(-51,36);
        c.lineTo(35,-82);c.lineTo(166,58);c.closePath();c.stroke();
        c.beginPath();c.arc(-67,-68,23,0,2*PI);c.fill();
      }
      c.restore();
    }
  });
}
const modeHatch=mark(),lockHatch=mark(true);
function panel(parent,w,h,z,material,texStart=0,texEnd=1,bottom=-.5,top=.5){
  const geo=new T.PlaneGeometry(w,h*(top-bottom));
  const uv=geo.attributes.uv;
  for(let i=0;i<4;i++)uv.setY(i,texStart+(texEnd-texStart)*(.5+bottom+uv.getY(i)*(top-bottom)));
  const mesh=new T.Mesh(geo,material);parent.add(mesh);
  mesh.position.set(0,(top+bottom)*h/2,z);
  return mesh;
}
export function monitor(parent,map,index=0,venue=false){
  const {box,led,slab,finish}=factory(parent);
  const w=6,h=2.93;
  box(seal,0,0,-.57,w+.85,h+1.13,.84);
  for(const s of [-1,1]){
    box(steel,0,s*1.7,-.186,6.71,.47,.33);
    box(blue,0,s*1.59,-.015,6.46,.2,.25);
    box(rail,0,s*1.49,.132,5.28,.08,.073);
    led(glow,0,s*1.478,.188,5.06,.025,.02);
    box(steel,s*3.2,0,-.186,.41,3.56,.59);
    box(navy,s*3.106,0,.09,.22,3,.142);
    led(glow,s*3.022,0,.17,.039,2.18,.051);
    box(rail,s*3.418,0,.074,.04,3.64,.225);
    if(!venue) {
      box(seal,s*3.59,0,-.185,.35,3.88,.28);
      for(let i=-2;i<=2;i++){
        box(navy,s*3.598,i*.687,-.018,.342,.645,.183);
        led(white,s*3.6,i*.687,.115,.231,.426,.083);
        lamp(parent,s*3.6,i*.687,.181,1.16,0xf7faff,.97).material.map=bulb;
      }
    }else{
      box(steel,s*2.12,-2.202,0,2.32,.39,1.01);
      box(navy,s*2.1,-1.91,-.1,2.22,.32,.64);
      led(glow,s*2.12,-2.1,.511,2.16,.04,.03);
    }
    for(const k of [-1,1]){
      slab(steel,[[3.21*s,.866*k],[3.21*s,1.734*k],[2.1*s,1.734*k]],.103,.12);
      const x=2.797*s,y=1.308*k;
      box(rail,x,y,.234,.79,.086,.036,0,0,-.65*k*s);
      led(glow,x,y,.257,.762,.028,.031,0,0,-.65*k*s);
    }
  }
  if(venue){
    for(let i=-1;i<=1;i++){
      box(navy,2.093*i,1.79,0,2.11,.526,.44);
      for(let j=0;j<5;j++)led(white,2.093*i,1.673+j*.072,.24,1.889,.06,.014);
      lamp(parent,2.093*i,1.846,.273,2.11,white,.47);
    }
  }
  finish();
  const view=new T.MeshBasicMaterial({map});
  const band=venue?0:(2-index)/3;
  const display=panel(parent,w,h,-.061,view,band+(venue?0:.002),band+(venue?1:.331));
  const shutterMat=new T.MeshBasicMaterial({map:venue?lockHatch:modeHatch});
  const panels=[-1,1].map(s=>panel(parent,w,h,.013,shutterMat,0,1,s<0?-.5:0,s<0?0:.5));
  // Cut the shutters off at the bezel so they disappear inside the frame.
  return function open(t){
    display.visible=t>0;
    for(let i=0;i<2;i++){
      const pane=panels[i],s=i?1:-1;
      pane.visible=t<1;
      if(pane.visible){
        pane.scale.y=1-t;
        pane.position.y=s*(1+t)*h*.25;
        const uv=pane.geometry.attributes.uv;
        for(let j=0;j<4;j++)uv.setY(j,(i? .5:t*.5)+(j<2?.5*(1-t):0));
        uv.needsUpdate=true;
      }
    }
  };
}
// An irregular concave ice shell with frozen veins in the vertex colours.
// All rock shelves and icicles are one draw call and need no reflection pass.
export function ice(parent){
  const geo=new T.SphereGeometry(45,75,42),p=geo.attributes.position;
  const color=[],c=new T.Color();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const f=sin(x*.32+sin(z*.3)+y*.17)*cos(z*.34+y*.19);
    const f2=sin(y*.8+f*3+x*.22-z*.24);
    const k=.88+.077*f+.024*f2+.025*sin(x*13+z*21);
    p.setXYZ(i,x*k,y*.7*k-3,z*k);
    c.set(0x031024).lerp(new T.Color(0x1987ca),Math.max(0,.27+f*.5+.08*f2)).multiplyScalar(.16+.79*(.5+.5*cos(y*.46+z*.15)));
    c.toArray(color,i*3);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(color,3));
  const mesh=new T.Mesh(geo.toNonIndexed(),new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false}));
  parent.add(mesh);
  const {part,finish}=factory(parent);
  for(let i=0;i<112;i++){
    const t=i*PI/56,h=3+sin(i*2.48)*2.15,r=24+sin(i*93)*5;
    part(i%4?0x143556:0x28648c,new T.ConeGeometry(.29+h*.12,h*2,7),r*sin(t),11-h,r*cos(t),PI,0,.13*sin(i));
  }
  finish();
}
