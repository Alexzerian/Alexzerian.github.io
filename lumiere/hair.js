import * as T from 'three';
import {add,grid,oval,tube} from './tailoring.js';

const {sin,cos,PI}=Math, V=T.Vector3;
export function styleHair(head,envMap,metal) {
  let seed=979;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  // Follow a combed part down to the nape. The underlayer stays opaque
  // while the outer locks reveal individual fibres against the light.
  const c=document.createElement('canvas');
  c.width=512; c.height=512;
  const g=c.getContext('2d');
  for(let i=0;i<1130;i++) {
    const x=rand()*536-12, edge=Math.abs(x-256)/256;
    const end=512-51*rand()*(.45+edge*.55),s=rand();
    g.strokeStyle='rgba('+[Math.round(117+s*127),Math.round(93+s*158),Math.round(145+s*110),.33+.67*rand()]+')';
    g.lineWidth=.8+rand()*2;
    g.beginPath();
    const wave=rand()*6-3;
    for(let j=0;j<=14;j++){
      const t=j/14;
      g.lineTo(x+sin(t*8+x*.03)*5+t*wave+sin(t*5)*wave,512.5-t*end);
    }
    g.stroke();
  }
  const strands=new T.CanvasTexture(c);
  strands.colorSpace=T.SRGBColorSpace;
  strands.anisotropy=4;
  const base=new T.MeshPhysicalMaterial({color:0x482957,roughness:.54,
    sheen:.46,sheenColor:0x785488,sheenRoughness:.49,side:T.DoubleSide,envMap,envMapIntensity:.36});
  const cap=[grid(76,34,(u,v)=>{
    const a=u*PI*2,front=Math.max(0,cos(a));
    const max=2.45-.25*sin(a)**2-1.32*front**1.8;
    const theta=.005+v*max, r=sin(theta);
    return [85*r*sin(a),677+120*cos(theta),44+106*r*cos(a)];
  }),oval([0,664,5],76,78,64),oval([-86,554,-29],43,39,43),oval([-56,598,-26],34,45,39)];
  add(head,base,cap,'Swept hair and knot');
  const locks=[],wisps=[];
  const hair=base.clone();
  hair.map=strands;
  hair.alphaTest=.33;
  hair.color.set(0x874fa1);
  hair.sheenColor.set(0xac80cb);
  hair.roughness=.59;
  const fine=base.clone();
  fine.color.setHex(0x67336e);
  function lock(pts,width,normal,tip=.04,full=.4) {
    const path=new T.CatmullRomCurve3(pts.map(p=>new V(...p)));
    const up=new V(...normal).normalize();
    const steps=24, slices=[];
    let last;
    for(let j=0;j<=steps;j++) {
      const t=j/steps, center=path.getPoint(t);
      const dir=path.getTangent(t);
      const side=new V().crossVectors(dir,up).normalize();
      if(last&&last.dot(side)<0) side.negate();
      const out=new V().crossVectors(side,dir).normalize();
      if(out.dot(up)<0) out.negate();
      const w=width*(full+(1-full)*Math.pow(Math.max(0,sin(PI*t)),.68))*(1-(1-tip)*t**2.6);
      slices.push({center,side,out,w});
      last=side;
    }
    locks.push(grid(7,steps,(u,v)=>{
      const {center,side,out,w}=slices[Math.round(v*steps)];
      return center.clone().addScaledVector(side,(u-.5)*w).addScaledVector(out,
        (sin(PI*u)*.14+.021*sin(4*PI*u))*w).toArray();
    }));
    if(rand()<.42){
      const a=rand()-.5, offset=rand()*6;
      wisps.push(tube(slices.map(({center,side,out,w},i)=>center.clone().addScaledVector(side,a*w)
        .addScaledVector(out,sin(i*PI/steps)*offset+2+.12*w).toArray()),.23+rand()*.23,24));
    }
  }
  for(const s of [-1,1]){
    for(let j=0;j<16;j++){
      const t=j/15, a=.63+2.47*t;
      const pts=[];
      for(let k=0;k<=9;k++) {
        const f=k/9, m=.028+f*(2.06-.27*(1-t));
        const b=a+.18*f;
        const r=sin(m)*(1+.037*sin(PI*f));
        pts.push([s*89*r*sin(b)-9*(1-f),678+123*cos(m)+rand()*1.9,43+108*r*cos(b)]);
      }
      pts.push([s*(64*(1-t)+10),599+13*t,-21-36*t],[-56,586,-49]);
      lock(pts,28+rand()*20,[s*sin(a),.45,cos(a)],.28,.76);
    }
    for(let i=0;i<8;i++){
      const t=i/7;
      lock([[-9+s*5,793,61+28*t],[s*(30+11*t),780-7*t,102+10*t],
        [s*(68+5*t),739,104-27*t],[s*(83+5*t),678,82-50*t],
        [s*(80+6*t),629,53-60*t],[s*52,599,-18-28*t],[-53,577,-39]],
      23+rand()*18,[s,.21,.55],.2);
    }
    for(let i=0;i<4;i++){
      const t=i/3;
      lock([[s*32,768,116],[s*(65+6*t),720,108],[s*(76+6*t),668,98-16*t],
        [s*(73+10*t),605,87-10*t],[s*(74+6*t),568-22*t,102],[s*(64+6*t),542-21*t+15*s,114]],
        10+8*rand(),[s*.58,0,1]);
    }
  }
  // Fringe split to keep the eyes clear, with separate curved cheek pieces.
  for(let i=0;i<11;i++){
    const t=i/10;
    lock([[-10+7*t,795,65],[-20-13*t,776+5*t,118-12*t],
      [-32-21*t,743,145-11*t],[-46-25*t,700,144-29*t],
      [-59-20*t,659-8*t,129-21*t],[-67-13*t,619+23*t,118-12*t],
      [-65-20*t,586+23*t+rand()*16,117-18*t]],15+14*rand(),[-.24,.1,1]);
  }
  for(let i=0;i<8;i++){
    const t=i/7;
    lock([[-9+6*t,793,67],[13+12*t,779,108],[32+18*t,746,137-12*t],
      [52+16*t,713,134-15*t],[70+7*t,676,111-8*t],[80+2*t,633-30*t,89-21*t]],
      16+14*rand(),[.32,.13,1]);
  }
  lock([[-8,794,68],[-9,771,127],[-18,736,149],[-37,706,150],[-53,664,137],[-56,634,131]],14,[-.1,.1,1]);
  lock([[-5,796,68],[-1,771,128],[14,734,146],[31,708,148],[44,682,140]],14,[.12,.1,1]);
  // One long tapered lock crosses the bridge of the nose.
  for(let i=0;i<9;i++){
    const s=i/8-.5;
    lock([[-6+5*s,799,61],[-1+12*s,769,122],[2+12*s,733,151],[6+10*s,692,158],
      [12+5*s,657,165],[20+2*s,636,162],[29+s,616+4*rand(),151]],
    18+5*rand(),[0,.15,1],.008,.70);
    if(i<4)lock([[-3,801,45],[19+i*5,788,98],[51+i*3,742,125],[64+i*3,698,121],[77,648,112],[79,571,105]],22,[.53,.14,1]);
  }
  for(let i=0;i<8;i++) {
    const s=i/7;
    lock([[-7,784,94],[-33,760,137],[-48-10*s,717,138],
      [-52-14*s,671,131],[-54-14*s,616,124],[-52-13*s,570,121],
      [-43-19*s,514+25*rand(),127]],18+10*rand(),[-.4,.03,1],.05);
  }
  for(let i=0;i<20;i++) {
    const a=PI*i/10,pts=[];
    for(let k=0;k<=9;k++){
      const t=k/9,theta=.02+t*PI*.97, phi=a+theta*.73;
      pts.push([-86+45*sin(theta)*sin(phi),554+41*cos(theta),-29+45*sin(theta)*cos(phi)]);
    }
    lock(pts,24,[sin(a+1),.08,cos(a+1)],.65,.72);
  }
  for(let i=0;i<9;i++)lock([[-59,569,-36],[-86,591,-31],[-107,610,-33],[-116-27*rand(),612+rand()*26,-31-26*rand()]],10,[-.5,.3,1]);
  const ribbons=add(head,hair,locks,'Violet locks');
  ribbons.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:strands,alphaTest:.33,side:T.DoubleSide});
  const loose=add(head,fine,wisps,'Loose strands');
  loose.castShadow=false;
  add(head,metal,new T.TorusGeometry(26,1.15,6,36).rotateX(PI*.5).rotateZ(-.51)
    .translate(-76,588,-34),'Hair tie');
}
