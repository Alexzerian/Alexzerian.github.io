import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {sin,cos,PI,sqrt,abs,exp,min,max}=Math;
const V=T.Vector3;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const wave=(v,w)=>exp(-(v*v)/(w*w));

function section(rows,t) {
  const n=rows.length;
  let i=1;
  while(i<n-1 && rows[i][0]<t)i++;
  const a=rows[max(0,i-2)],b=rows[i-1],c=rows[i],d=rows[min(n-1,i+1)];
  const width=c[0]-b[0],s=max(0,min(1,(t-b[0])/width));
  const result=[];
  for(let j=1;j<b.length;j++) {
    const l=(c[j]-a[j])*width/(c[0]-a[0]),r=(d[j]-b[j])*width/(d[0]-b[0]);
    result.push(mix(b[j],c[j],s*s*(3-2*s))+s*(1-s)*((1-s)*l-s*r));
  }
  return result;
}

const shape=[
  [.526,.194,.020,.158,.100],[.610,.204,.027,.165,.096],
  [.652,.207,.035,.168,.080],[.681,.201,.041,.165,.073],
  [.720,.194,.048,.166,.067],[.790,.199,.057,.160,.060],
  [.887,.218,.067,.158,.067],[.966,.227,.075,.145,.088],
  [1.019,.230,.077,.132,.099],[1.055,.213,.078,.111,.098],
  [1.078,.169,.084,.097,.087],[1.093,.107,.091,.082,.073],
  [1.102,.077,.103,.072,.065]
];

function jacket(side,u,y,raise=0) {
  const [w,z,d,cut]=section(shape,y);
  const a=mix(Math.asin(cut/w),PI,u);
  const h=y-.68+.052*sin(a*2.2+.1*side*sin(a));
  const pleat=.007*wave(h-.085,.019)-.004*wave(h-.059,.013)+.005*wave(h-.032,.012);
  const folds=.0046*sin(19*a-y*8)*wave(y-.885,.157)+.003*cos(43*a+8*y)*wave(y-.702,.124);
  const roll=.004*wave(u-.018,.022);
  const r=raise+pleat+folds+roll;
  return new V(side*(w+r)*sin(a),y,z+(d+r)*cos(a));
}

function front(x,y,offset=0) {
  const [w,z,d]=section(shape,y);
  const a=x/w;
  const h=y+.028*a*a+.022*a;
  const crumple=.005*sin(108*h)*wave(h-.707,.073)+.001*sin(147*h)*wave(h-.806,.126);
  return new V(x,y,z+(d-.009+crumple)*sqrt(max(.001,1-a*a))+offset);
}

const skirt=[
  [0, .145,.642,.246, .196,.609,.329, .222,.587,.413, .233,.575,.465],
  [.075,.192,.623,.211, .229,.578,.297, .252,.532,.379, .258,.491,.440],
  [.16,.215,.591,.164, .239,.518,.248, .259,.466,.344, .262,.350,.388],
  [.203,.220,.567,.143, .241,.493,.222, .258,.428,.326, .267,.308,.350],
  [.24,.221,.561,.121, .240,.480,.199, .260,.422,.313, .272,.366,.324],
  [.28,.225,.553,.102, .233,.475,.170, .257,.422,.269, .268,.417,.304],
  [.37,.225,.551,.052, .229,.473,.099, .237,.426,.151, .251,.416,.200],
  [.46,.217,.558,.003, .224,.475,.021, .222,.424,.028, .239,.415,.046],
  [.59,.198,.557,-.065, .202,.470,-.087, .200,.424,-.126, .216,.414,-.140],
  [.72,.156,.551,-.120, .154,.470,-.160, .169,.422,-.222, .191,.415,-.281],
  [.758,.139,.550,-.130, .138,.470,-.176, .155,.422,-.265, .183,.409,-.317],
  [.812,.111,.555,-.143, .112,.459,-.177, .126,.425,-.292, .142,.329,-.338],
  [.895,.064,.554,-.150, .069,.463,-.182, .074,.424,-.303, .083,.293,-.340],
  [1,0,.553,-.155, 0,.461,-.186, 0,.426,-.302, 0,.322,-.337]
];

function tail(side,u,v) {
  const coords=section(skirt,u),p=jacket(side,u,.652);
  const rows=[[0,p.x*side,p.y,p.z]];
  for(let i=0;i<4;i++)rows.push([(i+1)/4,...coords.slice(i*3,i*3+3)]);
  const [x,y,z]=section(rows,v);
  const r=v*(.005*sin(55*u+7*v+side*(1-u))+.003*sin(83*u+6*v));
  const depth=z+r*cos(PI*u),drape=ease(.309,.339,abs(depth));
  const pressure=.0116*wave(depth-.304,.049)*wave(u,.084);
  return new V(side*(x+r*sin(PI*u)),max(y+r*.32-pressure,.414-.20*drape),depth);
}

export function trench(root,envMap) {
  const hide=[],cloth=[],alloy=[];
  function paint(batch,g,color,tint) {
    const p=g.attributes.position,c=new T.Color(color),rgb=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const tone=tint?tint(i,p.getX(i),p.getY(i),p.getZ(i)):1;
      rgb[i*3]=c.r*tone;
      rgb[i*3+1]=c.g*tone;
      rgb[i*3+2]=c.b*tone;
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    g.deleteAttribute('uv');
    batch.push(g);
  }
  function patch(batch,color,n,m,fn,tint) {
    const g=new T.BufferGeometry(),vertices=[],index=[];
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const p=fn(i/n,j/m);
      vertices.push(p.x,p.y,p.z);
      if(i*j){
        const c=(n+1)*j+i,a=c-n-2;
        index.push(a,a+1,c,c,c-1,a);
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setIndex(index);
    g.computeVertexNormals();
    paint(batch,g,color,tint);
  }
  function cord(batch,color,r,fn,n=20) {
    const points=Array.from({length:n+1},(_,i)=>fn(i/n));
    const c=new T.CatmullRomCurve3(points);
    paint(batch,new T.TubeGeometry(c,n,r,5),color);
  }
  const grain=(i,x,y,z)=>.95+.085*sin(913*x+433*y+121*z)+.045*sin(1711*z+911*y);
  const seam=(r,fn,n)=>cord(hide,0x15151b,r,fn,n);
  const piping=(r,fn,n)=>cord(hide,0x37393d,r,fn,n);
  const gold=(r,fn,n)=>cord(alloy,0xc7965d,r,fn,n);
  const seatStart=.652;
  const knit=(u,v)=>{
    const y=mix(.574,1.038+.051*ease(.19,.46,abs(u-.5)),v);
    const x=(u-.5)*(.239+.121*(1-ease(.650,.739,y))-.056*ease(1.033,1.089,y));
    const w=x+.0018*sin(24*y+x*22);
    const scoop=.039*ease(1.035,1.083,y)*(1-ease(.049,.093,abs(x)));
    return front(x,y,.00082*cos(2*PI*w/.00645)-.003*wave(y-.61,.006)-scoop);
  };
  patch(cloth,0x242429,148,45,knit,(i,x,y,z)=>.84+.24*cos(2*PI*(x+.0018*sin(24*y+x*22))/.00645)+.035*cos(706*y));
  cord(cloth,0x16171b,.0025,t=>knit(t,0),30);
  patch(cloth,0x191a1e,48,5,(u,v)=>{
    const p=knit(u,0);
    return p.add(new V(-.029*v*p.x/.18,-.007*sin(PI*v),-.060*v));
  });
  patch(cloth,0x1c1d21,48,4,(u,v)=>new V((.052+.046*v)*sin(mix(.94,2*PI-.94,u)),
    1.093-.007*v,.106+(.052+.039*v)*cos(mix(.94,2*PI-.94,u))));
  for(const s of [-1,1]) {
    const coat=(u,v)=>jacket(s,u,mix(seatStart,1.102,v));
    patch(hide,0x27282e,56,48,coat,grain);
    patch(hide,0x24262a,56,28,(u,v)=>tail(s,u,v),grain);
    seam(.0021,t=>tail(s,0,t),19);
    piping(.00135,t=>tail(s,t,1),54);
    seam(.0015,t=>tail(s,t,.966),54);
    for(const u of [.259,.473,.776,.992]){
      seam(.0018,t=>jacket(s,u,mix(seatStart,1.082,t)),24);
      piping(.00097,t=>jacket(s,u-.007,mix(seatStart,1.080,t),.0006),24);
      seam(.0013,t=>tail(s,u,t),14);
    }
    seam(.0026,t=>coat(0,t),24);
    piping(.00120,t=>jacket(s,.010,mix(seatStart,1.076,t),.0013),32);
    const tab=(u,v)=>jacket(s,.048+.952*u,.673+v*.038-.007*u,.0045+.0022*sin(v*PI));
    patch(hide,0x1c1e23,54,5,tab);
    for(const v of [.06,.94])piping(.0008,t=>tab(t,v),38);
    for(const u of [.106,.342,.630,.788]){
      patch(hide,0x323339,4,6,(a,b)=>jacket(s,u+a*.025,.659+b*.064,.009+.002*sin(PI*b)));
    }
    const back=(t)=>jacket(s,mix(.42,.998,t),.944+.059*abs(1-t)+.007*sin(t*PI),.002);
    seam(.0031,back,30);
    piping(.00095,t=>back(t).add(new V(0,.004,0)),30);
    const collar=(u,v,e=0)=>{
      const a=mix(.665,PI,u);
      const x=mix(.108,.139,v)+.009*wave(u,.119);
      const z=mix(.083,.102,v),depth=mix(.125,.131,v);
      const y0=1.017+.053*ease(0,.53,u);
      const y1=1.134+.05*ease(0,.54,u)-.007*ease(.81,1,u);
      return new V(s*(x*sin(a)+.030*wave(u,.153)*(1-v*.5)+e*sin(a)),mix(y0,y1,v),z+depth*cos(a)+e*cos(a));
    };
    patch(hide,0x202126,34,12,collar,grain);
    patch(cloth,0x3e3734,34,10,(u,v)=>collar(u,v,-.003),grain);
    for(const u of [0,.39,.74])piping(.00165,t=>collar(u,t),9);
    seam(.00265,t=>collar(t,1,-.0015),34);
    gold(.00083,t=>collar(t,.95,-.0035),34);
    for(let i=0;i<12;i++) {
      const a=i/12,b=a+1/12,v=i%2?.70:.93;
      gold(.00058,t=>collar(mix(a,b,t),mix(v,1.63-v,t),-.0039),5);
      if(!(i%3))patch(alloy,0x846740,4,4,(u,w)=>collar(mix(a,b,u),mix(v,1.63-v,(.015+.985*u)*w),-.0037));
    }
    const lapelShape=[
      [.724,.081,.087,.012],[.802,.064,.114,.017],
      [.896,.060,.156,.024],[.955,.070,.172,.026],
      [.984,.078,.147,.020],[1.002,.088,.158,.017],
      [1.045,.092,.124,.011],[1.068,.090,.101,.007]
    ];
    const fold=(u,v,dz=0)=>{
      const y=mix(.724,1.068,v);
      const [edge,out,r]=section(lapelShape,y);
      const x=s*mix(edge,out,u);
      return front(x,y,.021+r*(.21+.54*u+.45*sin(PI*u))+dz);
    };
    patch(hide,0x303035,14,38,fold,grain);
    for(const u of [0,1]) {
      seam(.002,t=>fold(u,t),34);
      patch(hide,0x18191d,3,34,(w,v)=>fold(u,v,-w*.018));
    }
    piping(.001,t=>fold(.93,t,.001),38);
    gold(.00068,t=>fold(.12,.17+t*.80,.0011),26);
    patch(hide,0x1b1b20,6,20,(u,v)=>fold(mix(.135,.464,u),.32+v*.44,.00085));
    for(let i=0;i<6;i++) {
      const a=.33+i*.069;
      const stripe=(u,v)=>fold(mix(.154,.435,u),a+v*.069,.0019);
      const angle=i===0||i===3||i===4;
      gold(.0006,t=>stripe(angle?t:1-t,t),5);
      gold(.00044,t=>stripe(t,0),5);
      if(i%2)patch(alloy,0x705640,4,4,(u,v)=>stripe(mix(angle?.10:.87,angle?.87:.10,u*(.015+.985*v)),.08+.80*v));
    }
    const lapelTip=(u,v)=>{
      const a=fold(u,.76,.0025);
      const b=collar(.009+.131*u,.37,.003);
      return a.lerp(b,v).add(new V(s*(.034*u*wave(v-.35,.225)),0,.016*sin(PI*v)));
    };
    patch(hide,0x292a30,10,15,lapelTip,grain);
    seam(.00195,t=>lapelTip(1,t),16);
    gold(.00083,t=>lapelTip(.06,t),16);
    for(const y of [.753,.828,.903]){
      const p=jacket(s,.166,y,.002);
      const axis=new V(s*.73,.1,.69).normalize();
      const rot=new T.Quaternion().setFromUnitVectors(new V(0,0,1),axis);
      function boss(batch,color,radius,h,dist) {
        const g=new T.CylinderGeometry(radius,radius,h,16).rotateX(PI/2).applyQuaternion(rot);
        g.translate(...p.clone().addScaledVector(axis,dist).toArray());
        paint(batch,g,color);
      }
      boss(hide,0x101014,.011,.006,.001);
      boss(alloy,0x906e46,.009,.002,.004);
      boss(hide,0x282a2e,.0078,.002,.005);
      boss(alloy,0x6e553c,.003,.001,.006);
    }
    const knitV=t=>front(s*(.003+.072*t),.948+.122*t,.003);
    cord(cloth,0x131419,.0059,knitV,17);
    cord(cloth,0x323236,.0027,t=>knitV(t).add(new V(.006*s,.001,.001)),17);
    const white=(u,v)=>{
      const x=s*(.003+.073*v)*u,y=mix(.949,1.064+.033*u,v);
      const p=front(x,y,.004+.0014*sin(8*u+3*v));
      p.z=mix(p.z,.181-.033*u*u,ease(1.034,1.064+.028*u,y));
      return p;
    };
    patch(cloth,0xc7c6c4,16,20,white,grain);
    const polo=(u,v)=>{
      const inner=new V(s*mix(.013,.046,u),mix(1.061,1.009,u),mix(.199,.22,u));
      const outer=new V(s*mix(.061,.078,u),mix(1.102,1.051,u),mix(.154,.183,u));
      return inner.lerp(outer,v).add(new V(.004*s*sin(PI*v),.003*sin(PI*u),.011*sin(PI*v)+.003*sin(PI*u)));
    };
    patch(cloth,0xeeece8,10,12,polo,grain);
    for(const u of [0,1])cord(cloth,0xe3e0d9,.00165,t=>polo(u,t),12);
    cord(cloth,0xfffbf2,.0018,t=>polo(t,0),9);
    const shirtBand=(u,v)=>{
      const a=PI*(.22+u*.78);
      return new V(s*(.082-.005*v)*sin(a),1.032+.068*v,.103+(.086-.005*v)*cos(a));
    };
    patch(cloth,0xdfddd8,24,5,shirtBand);
  }
  cord(cloth,0xd5d4d2,.00114,t=>front(.007,.956+t*.081,.006),12);
  for(const y of [.975,1.009]) {
    const p=front(.001,y,.008);
    paint(cloth,new T.SphereGeometry(1,12,6).scale(.0056,.0056,.0028).translate(...p.toArray()),0xfdf6e9);
  }
  function finish(parts,name,roughness,metalness,envMapIntensity) {
    const mat=new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity,roughness,metalness,side:T.DoubleSide});
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
  finish(hide,'Storm leather',.335,.115,.86);
  finish(cloth,'Polo and ribbed cashmere',.68,.01,.39);
  finish(alloy,'Antique brass inlay',.28,.74,1.12);
}
