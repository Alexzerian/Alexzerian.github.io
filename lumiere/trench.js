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
  [1.078,.158,.084,.084,.087],[1.093,.107,.091,.082,.073],
  [1.102,.077,.103,.072,.065]
];

function jacket(side,u,y,raise=0) {
  const [w,z,d,cut]=section(shape,y);
  const a=mix(Math.asin(cut/w),PI,u);
  const h=y-.68+.052*sin(a*2.2+.1*side*sin(a));
  const pleat=.007*wave(h-.085,.019)-.004*wave(h-.059,.013)+.005*wave(h-.032,.012);
  const folds=.0032*sin(12*a-y*5)*wave(y-.885,.157)+.0019*cos(22*a+8*y)*wave(y-.702,.124);
  const roll=.004*wave(u-.018,.022);
  const r=raise+.74*pleat+folds+roll;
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
  [0, .140,.639,.246, .184,.611,.332, .207,.593,.433, .218,.527,.515],
  [.049,.175,.624,.227, .206,.597,.317, .234,.559,.408, .247,.465,.502],
  [.108,.203,.607,.198, .231,.552,.293, .255,.497,.394, .266,.340,.466],
  [.174,.217,.584,.162, .244,.518,.250, .261,.443,.355, .281,.239,.402],
  [.217,.222,.572,.138, .243,.498,.217, .271,.431,.337, .288,.226,.358],
  [.246,.224,.564,.116, .240,.486,.191, .274,.421,.302, .293,.340,.334],
  [.28,.225,.553,.102, .233,.475,.170, .257,.422,.269, .268,.417,.304],
  [.37,.225,.551,.052, .229,.473,.099, .237,.426,.151, .251,.416,.200],
  [.46,.217,.558,.003, .224,.475,.021, .222,.424,.028, .239,.415,.046],
  [.59,.198,.557,-.065, .202,.470,-.087, .200,.424,-.126, .216,.414,-.140],
  [.72,.156,.551,-.120, .154,.470,-.160, .169,.422,-.222, .191,.415,-.281],
  [.758,.139,.550,-.130, .138,.470,-.176, .155,.422,-.265, .183,.409,-.317],
  [.812,.111,.555,-.143, .112,.459,-.177, .126,.425,-.292, .142,.283,-.346],
  [.895,.064,.554,-.150, .069,.463,-.182, .074,.424,-.303, .083,.232,-.350],
  [1,0,.553,-.155, 0,.461,-.186, 0,.426,-.302, 0,.254,-.343]
];

function tail(side,u,v) {
  const coords=section(skirt,u),p=jacket(side,u,.652);
  const rows=[[0,p.x*side,p.y,p.z]];
  for(let i=0;i<4;i++)rows.push([(i+1)/4,...coords.slice(i*3,i*3+3)]);
  const [x,y,z]=section(rows,v);
  const r=v*(.005*sin(44*u+5*v+side*(1-u))+.003*sin(68*u+3*v));
  const depth=z+r*cos(PI*u),drape=ease(.309,.339,abs(depth));
  const pressure=.0116*wave(depth-.304,.049)*wave(u,.084);
  const knee=.013*wave(depth-.469,.086)*wave(y-.544,.082);
  return new V(side*(x+r*sin(PI*u)+knee),max(y+r*.32-pressure,.414-.22*drape),depth);
}

export function longcoat(root,envMap) {
  const wool=[],cloth=[];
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
  const grain=(i,x,y,z)=>.95+.043*sin(913*x+433*y+121*z)+.024*sin(1711*z+911*y);
  const seam=(r,fn,n)=>cord(wool,0x191a1e,r,fn,n);
  const edge=(r,fn,n)=>cord(wool,0x26272a,r,fn,n);
  const seatStart=.652;
  const knit=(u,v)=>{
    const y=mix(.574,1.005+.067*ease(.065,.354,abs(u-.5)),v);
    const x=(u-.5)*(.239+.121*(1-ease(.650,.739,y))-.056*ease(1.033,1.089,y));
    const w=x+.0018*sin(24*y+x*22);
    const scoop=.055*ease(1.011,1.067,y)*(1-ease(.023,.059,abs(x)));
    return front(x,y,.00082*cos(2*PI*w/.00645)-.003*wave(y-.61,.006)-scoop);
  };
  patch(cloth,0x242429,148,45,knit,(i,x,y,z)=>.84+.24*cos(2*PI*(x+.0018*sin(24*y+x*22))/.00645)+.035*cos(706*y));
  cord(cloth,0x16171b,.0025,t=>knit(t,0),30);
  patch(cloth,0x191a1e,48,5,(u,v)=>{
    const p=knit(u,0);
    return p.add(new V(-.029*v*p.x/.18,-.007*sin(PI*v),-.060*v));
  });
  for(const s of [-1,1]) {
    const coat=(u,v)=>jacket(s,u,mix(seatStart,1.086,v));
    patch(wool,0x202126,56,42,coat,grain);
    patch(wool,0x202126,60,29,(u,v)=>tail(s,u,v),grain);
    const hem=(t,v)=>{
      const p=tail(s,t,1);
      return p.lerp(tail(s,t,.966),v*v).add(new V(-s*.004*v*sin(t*PI),-.002*sin(PI*v),-.004*v*cos(t*PI)));
    };
    patch(wool,0x191a1e,60,4,hem);
    edge(.002,t=>tail(s,t,1),60);
    seam(.0018,t=>tail(s,0,t),29);
    seam(.0019,t=>coat(0,t),30);
    if(s>0){
      seam(.00145,t=>coat(1,t),28);
      seam(.00145,t=>tail(s,1,t),24);
    }
    const welt=(u,v)=>jacket(s,.148+.080*v+.029*u,.665+.139*v-.006*u,.002+.004*sin(PI*u));
    patch(wool,0x24252a,5,16,welt);
    seam(.0019,t=>welt(1,t),16);
    const lapel=[
      [0,.061,.780,.065,.78],[.22,.061,.834,.093,.831],
      [.53,.070,.915,.131,.893],[.781,.080,.982,.154,.963],[.82,.081,.992,.157,.974],
      [.856,.082,1.004,.150,.980],
      [1,.085,1.053,.110,1.004]
    ];
    const fold=(u,v,drop=0)=>{
      const [a,b,c,d]=section(lapel,v);
      const x=s*mix(a,c,u),y=mix(b,d,u);
      const roll=.011*sin(PI*u)*ease(0,.41,v)+.003*wave(u-.08,.17);
      return front(x,y,.018+roll+.004*u-drop);
    };
    patch(wool,0x26272b,14,44,fold,grain);
    for(const u of [0,1]){
      patch(wool,0x191a1e,2,44,(t,v)=>fold(u,v,.023*t));
      edge(.0018,t=>fold(u,t),44);
    }
    const collar=[
      [0,.085,1.053,.212, .110,1.004,.211],
      [.067,.084,1.073,.189, .138,1.011,.196],
      [.09,.084,1.078,.181, .146,1.014,.193],[.115,.084,1.084,.175,.146,1.021,.184],
      [.22,.090,1.095,.148, .142,1.052,.135],
      [.42,.096,1.113,.098, .143,1.064,.061],
      [.69,.069,1.114,.020, .099,1.058,-.019],
      [.85,.038,1.115,.005, .049,1.062,-.034],
      [1,0,1.115,0, 0,1.062,-.041]
    ];
    const turn=(u,v)=>{
      const [x,y,z,a,b,c]=section(collar,u);
      const p=new V(s*mix(x,a,v),mix(y,b,v),mix(z,c,v));
      const bulge=sin(PI*v);
      p.y+=.005*bulge;
      p.x+=s*.005*bulge*sin(PI*u);
      p.z+=.007*bulge*cos(PI*u);
      return p.lerp(fold(v,1),1-ease(0,.075,u));
    };
    patch(wool,0x25262a,44,10,turn,grain);
    patch(wool,0x1b1c20,44,3,(u,v)=>turn(u,1).lerp(turn(u,0).add(new V(0,-.060,0)),v));
    patch(wool,0x1d1e22,36,4,(u,v)=>turn(u,0).lerp(new V(s*.077*sin(.85+u*(PI-.85)),1.080,.104+.080*cos(.85+u*(PI-.85))),v));
    edge(.0025,t=>turn(t,0),44);
    edge(.0019,t=>turn(t,1),44);
    seam(.0012,t=>fold(t,1),12);
    for(const y of [.678,.756,.834]){
      const u=.062;
      const pin=jacket(s,u,y,.003);
      if(s<0){
        seam(.0013,t=>jacket(s,u+.041*(t-.5),y,.001),7);
        continue;
      }
      const axis=jacket(s,u,y,1).sub(jacket(s,u,y)).normalize();
      const rotation=new T.Quaternion().setFromUnitVectors(new V(0,0,1),axis);
      const button=(g,color,x,z)=>paint(wool,g.translate(x,0,z).applyQuaternion(rotation).translate(...pin.toArray()),color);
      button(new T.CylinderGeometry(.0105,.0109,.0045,24).rotateX(PI/2),0x101013,0,0);
      button(new T.TorusGeometry(.0089,.0012,5,24),0x2c2c30,0,.002);
      for(const i of [-1,1])button(new T.CircleGeometry(.00165,8),0x070709,.0027*i,.0024);
    }
    const knitV=t=>front(s*(.003+.072*t),.948+.122*t,.003);
    cord(cloth,0x131419,.0059,knitV,17);
    cord(cloth,0x323236,.0027,t=>knitV(t).add(new V(.006*s,.001,.001)),17);
    const band=[
      [0,0,1.049,.171],[.14,.035,1.077,.164],
      [.28,.063,1.098,.149],[.42,.087,1.104,.114],
      [.56,.092,1.105,.081],[.76,.069,1.105,.037],[1,0,1.104,.018]
    ];
    const shirtBand=(u,v)=>{
      const [x,y,z]=section(band,u);
      return new V(s*x*(1+.05*(1-v)),y-.055*(1-v),z+(z-.103)*.12*(1-v));
    };
    patch(cloth,0xd8d5d1,44,6,shirtBand);
    patch(cloth,0xdad8d4,44,5,(u,v)=>{
      const p=shirtBand(u,1);
      p.x*=1-.43*v;
      p.z=mix(p.z,.103,.43*v);
      p.y-=.011*v*v;
      return p;
    });
    cord(cloth,0xe1dfdb,.0014,t=>shirtBand(t,1),44);
    const white=(u,v)=>{
      const top=shirtBand(.31*u,1);
      const x=mix(s*.003*u,top.x,v),y=mix(.949,top.y,v);
      const p=front(x,y,.004+.0014*sin(8*u+3*v));
      p.z=mix(p.z,top.z,ease(1.013+.019*u,top.y,y));
      return p;
    };
    patch(cloth,0xceccc9,16,20,white,grain);
    const polo=(u,v)=>{
      const tip=new V(s*mix(.041,.085,v),1.012+.048*v,.222-.036*v);
      const seam=shirtBand(.069+.314*v,1);
      seam.z+=.005;
      return seam.lerp(tip,u).add(new V(.004*s*sin(PI*v),.003*sin(PI*u),.011*sin(PI*v)+.009*sin(PI*u)));
    };
    patch(cloth,0xeeece8,14,18,polo,grain);
    for(const u of [0,1])cord(cloth,0xe3e0d9,.0014,t=>polo(u,t),18);
    cord(cloth,0xfffbf2,.0015,t=>polo(t,0),14);
    if(s===1)cord(cloth,0xc0bcb8,.0009,t=>white(.007/(.003+.078*(.118+.52*t)),.118+.52*t),16);
  }
  for(const y of [.976,1.012]) {
    const p=front(.001,y,.008);
    paint(cloth,new T.CylinderGeometry(.00485,.00515,.0022,20).rotateX(PI/2).translate(...p.toArray()),0xddd8cf);
    paint(cloth,new T.TorusGeometry(.00443,.00058,5,20).translate(p.x,p.y,p.z+.0011),0xefe9e1);
    for(const x of [-1,1])paint(cloth,new T.CircleGeometry(.00085,8).translate(p.x+.00129*x,p.y,p.z+.00125),0x797779);
  }
  function finish(parts,name,roughness,metalness,envMapIntensity) {
    const mat=new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity,roughness,metalness,side:T.DoubleSide});
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
  finish(wool,'Black wool overcoat',.82,0,.36);
  finish(cloth,'Polo and ribbed cashmere',.68,.01,.39);
}
