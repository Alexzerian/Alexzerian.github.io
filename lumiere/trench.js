import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {twillRain} from './moisture.js';

// Match wet wool on the sleeves and lapels. Filter the weave before it is
// smaller than a screen pixel so it doesn't sparkle on distant camera moves.
export function woolRain(shader){
  twillRain(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',`
    float pixel=length(fwidth(clothSite));
    float detail=1.-smoothstep(.69,2.3,pixel);
    float herringbone=abs(fract((at.x+.26*at.z)/9.5)-.5)*9.5;
    float twill=(herringbone+at.y+.15*at.z)*.74;
    float thread=cos(twill*6.2832)*(1.-smoothstep(.29,.88,fwidth(twill)));
    vec3 fibres=showerHash(floor(at*1.17))-.5;
    float felt=dot(fibres,vec3(.36,.46,.18));
    float rim=1.-max(0.,dot(normal,normalize(vViewPosition)));
    diffuseColor.rgb*=1.21+.12*thread+detail*.46*felt;
    normal=normalize(normal+detail*.225*fibres+vec3(thread*.019));
    roughnessFactor=min(.98,roughnessFactor+.048+.12*detail*felt);
    totalEmissiveRadiance+=vec3(.012,.0125,.015)*rim*rim*(1.+detail*felt);
    #include <clearcoat_normal_fragment_begin>`);
}

function knitwear(shader){
  shader.vertexShader='varying vec3 clothMM;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nclothMM=position*1000.;');
  shader.fragmentShader='varying vec3 clothMM;\n'+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',`
    vec3 p=clothMM;
    float pixel=length(fwidth(p));
    float fine=1.-smoothstep(.34,1.26,pixel);
    float cotton=smoothstep(.1,.34,diffuseColor.r);
    // Alternate the slant of each leg of the knit stitch. A finer horizontal
    // weft crosses the cotton pique of the polo.
    float column=(p.x+.024*p.y+.08*p.z+1.2*sin(p.y*.027))/3.15;
    float row=p.y*.69+.041*p.z;
    float loop=abs(fract(column)-.5);
    float cord=sin(6.2832*(row-loop*1.15))*(1.-smoothstep(.35,.91,fwidth(row)));
    float rib=cos(6.2832*column)*(1.-smoothstep(.32,.96,fwidth(column)));
    vec3 noise=fract(floor(p*1.23)*vec3(.1031,.0937,.1213));
    noise+=dot(noise,noise.yzx+27.16);
    vec3 fuzz=fract((noise.xxy+noise.yxx)*noise.zyx)-.5;
    float stitch=mix(.21*rib+.15*cord,.074*cord+.03*rib,cotton);
    normal=normalize(normal+vec3(stitch*.25,.07*cord,0.)+.21*fine*fuzz);
    diffuseColor.rgb*=1.+stitch+.23*fine*fuzz.x;
    roughnessFactor=clamp(roughnessFactor+.08*stitch+.12*fine*fuzz.y,.49,.94);
    #include <clearcoat_normal_fragment_begin>`);
}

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
  const h=y+.028*a*a+.022*a+.006*sin(14*x+1.9)*wave(y-.806,.14);
  const crumple=.0062*sin(108*h)*wave(h-.707,.073)+.0014*sin(147*h)*wave(h-.806,.126)+.0022*cos(86*h+13*x)*wave(h-.914,.09);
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
    // Fold the soft polo over a separate neck band. Each side has a slightly
    // different roll and tip, like an unbuttoned collar under a heavy sweater.
    const band=[
      [0,0,1.023,.201],[.11,.021,1.054,.196],[.21,.032,1.075,.183],
      [.30,.043,1.089,.168],[.42,.064,1.096,.145],[.56,.078,1.104,.101],
      [.76,.058,1.105,.052],[1,0,1.104,.031]
    ];
    const shirtBand=(u,v)=>{
      const [x,y,z]=section(band,u);
      const lift=.004*s*wave(u-.28,.16);
      v=1-(1-v)*ease(.293,.56,u);
      return new V(s*x*(1+.07*(1-v)),y+lift-.048*(1-v),z+(z-.102)*.13*(1-v));
    };
    patch(cloth,0xb9b6af,29,6,(u,v)=>shirtBand(.293+.707*u,v));
    patch(cloth,0xcac7c0,40,5,(u,v)=>{
      const p=shirtBand(u,1);
      p.x*=1-.39*v;
      p.z=mix(p.z,.103,.39*v);
      p.y-=.015*v*v;
      return p;
    });
    const white=(u,v)=>{
      const top=shirtBand(.392*u,1);
      const x=mix(s*.005*u,top.x,v),y=mix(.969,top.y,v);
      const crease=.003*sin(8*u+4*v)*sin(PI*u)*sin(PI*v);
      const p=front(x,y,.005+crease+.0016*sin(82*y+u)*u);
      p.z=mix(p.z,top.z,ease(1.005+.016*u,top.y,y));
      return p;
    };
    patch(cloth,0xd6d4cd,24,19,white,(i,x,y,z)=>grain(i,x,y,z)*(.71+.22*wave(x,.027)));
    cord(cloth,0xe4e2dc,.001,t=>shirtBand(t,1),39);
    if(s>0){
      const placket=(u,v)=>{
        const y=.975+.047*v+.009*Math.abs(u-.66)*v,x=.006-.015*u+.003*v*v;
        return front(x,y,.009+.001*sin(PI*u)-.003*v*v);
      };
      patch(cloth,0xdeddd6,6,10,placket);
      for(const u of [0,1])cord(cloth,0xbebcb4,.0006,t=>placket(u,t),12);
    }
    const openEdge=[
      [0,.036,1.022,.222],[.19,.048,1.034,.218],[.39,.058,1.053,.207],
      [.60,.065,1.071,.174],[.79,.073,1.070,.112],[1,.072,1.062,.074]
    ];
    const polo=(u,v)=>{
      const p=shirtBand(.112+.467*v,1);
      const [x,y,z]=section(openEdge,v);
      const roll=sin(PI*u),tip=wave(v,.41);
      const outer=new V(s*x+.004*tip,y+s*.005*tip,z-.006*s*tip);
      const crease=.008*wave(v-.18,.19)*sin(PI*u*1.63);
      p.lerp(outer,u);
      p.y+=.007*roll-.006*wave(v-.2,.25)*u;
      p.x+=s*(.006*roll+.003*sin(4.5*v)*u);
      p.z+=.002+.012*roll+.003*u+(crease+.003*s*roll)*tip;
      return p;
    };
    patch(cloth,0xeceae2,20,28,polo,(i,x,y,z)=>grain(i,x,y,z)*(.8+.2*ease(.139,.212,z)));
    // Slightly rolled edge and recessed stitch line.
    const edgePoint=t=>polo(1,t);
    patch(cloth,0xb9b5ac,5,28,(u,v)=>{
      const p=edgePoint(v);
      return p.add(new V(.001*s*sin(u*PI),-.002*u,-.004*u));
    });
    cord(cloth,0xe6e4de,.00115,edgePoint,32);
    cord(cloth,0xf1eee6,.001,t=>polo(t,0),20);
    cord(cloth,0xcecbc4,.00038,t=>polo(.91,t).add(new V(s*.0003,0,.0004)),30);
    // Ribbed, open sweater placket, carried up into the stand collar.
    const rib=(u,v)=>{
      const offset=.016*u;
      const h=.963+.119*v;
      const x=s*(-.004+.065*v-.003*sin(PI*v)+offset+.014*ease(.72,1,v))-.005*(1-v);
      const y=h-.011*u+.003*s*v+.002*s;
      const height=.010+.004*sin(PI*u)+.00069*cos(7*PI*u);
      const p=front(x,y,height+.001*s);
      p.z+=.005*wave(v-.66,.21)+.003*ease(.64,1,v)+.001*s;
      return p;
    };
    patch(cloth,0xc6c2b9,4,23,(u,v)=>{
      const p=white(1,v).lerp(rib(.62,v),u);
      p.z-=.012*u;
      return p;
    },(i,x,y,z)=>.71+.15*wave(x,.024));
    patch(cloth,0x25252a,14,23,rib,(i,x,y,z)=>.85+.18*cos(800*(x-s*y*.55)));
    cord(cloth,0x16161b,.002,t=>rib(0,t),25);
    cord(cloth,0x2d2d33,.0012,t=>rib(.96,t),25);
    for(const v of [.15,.48]){
      if(s>0){
        cord(cloth,0x101012,.0013,u=>rib(.15+.69*u,v-.042+.084*u).add(new V(0,0,.001)),8);
        continue;
      }
      const p=rib(.53,v);
      paint(cloth,new T.CylinderGeometry(.0077,.008,.0037,20).rotateX(PI/2).translate(p.x,p.y,p.z+.003),0x0f1014);
      paint(cloth,new T.TorusGeometry(.0064,.00098,6,20).translate(p.x,p.y,p.z+.005),0x39393c);
      for(const x of [-1,1])for(const a of [-1,1]){
        paint(cloth,new T.CircleGeometry(.00092,7).translate(p.x+x*.00166,p.y+a*.0016,p.z+.0051),0x050508);
      }
    }
    const stand=(u,v)=>{
      const [x,y,z]=section([
        [0,.075,1.085,.167],[.17,.081,1.11,.151],[.34,.089,1.13,.128],
        [.55,.087,1.13,.076],[.74,.062,1.128,.036],[1,0,1.123,.019]
      ],u);
      const f=.0008*sin(2*PI*39*u);
      const p=new V(s*(x+(.003+f+.009*v)*sin(PI*u)),y-.068*v,z+.007*cos(PI*u)*v+f);
      p.z+=.001*v*wave(u,.29);
      return p.lerp(rib(v,1),1-ease(0,.14,u));
    };
    patch(cloth,0x222327,120,10,stand,i=>.89+.28*sin(i%121*2*PI*39/120));
    cord(cloth,0x1c1c20,.0024,t=>stand(t,0),53);
    patch(cloth,0x16161a,52,3,(u,v)=>stand(u,0).lerp(shirtBand(.448+.552*u,1),v*ease(.11,.28,u)));
    cord(cloth,0x2f3035,.00135,t=>rib(0,t).add(new V(-.001*s,0,.001)),28);
  }
  {
    const p=front(-.001,1.003,.011);
    paint(cloth,new T.CylinderGeometry(.00485,.00515,.0022,20).rotateX(PI/2).translate(...p.toArray()),0xdad7ce);
    paint(cloth,new T.TorusGeometry(.00443,.00058,5,20).translate(p.x,p.y,p.z+.0011),0xefe9e1);
    for(const x of [-1,1])paint(cloth,new T.CircleGeometry(.00085,8).translate(p.x+.00129*x,p.y,p.z+.00125),0x797779);
  }
  function finish(parts,name,roughness,metalness,envMapIntensity) {
    const mat=new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity,roughness,metalness,side:T.DoubleSide});
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  finish(wool,'Black wool overcoat',.82,0,.36);
  finish(cloth,'Polo and ribbed cashmere',.79,0,.34).material.onBeforeCompile=knitwear;
}
