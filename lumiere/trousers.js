import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {sin,cos,PI,exp,abs,min,max}=Math;
const {smoothstep}=T.MathUtils;
const tau=2*PI;
const soft=x=>exp(-x*x);

function cloth(knit,envMap) {
  const n=128,grain=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++) {
    const x=i%n,y=Math.floor(i/n),u=x*tau/n,v=y*tau/n;
    const thread=knit?26*cos(14*u+.26*sin(v*22))+10*cos(42*u+1.2*sin(v*22))+8*sin(v*44)
      :15*sin(36*u+24*v)+8*cos(48*u-8*v)+6*cos(56*v);
    const wet=sin(4*u+sin(v*3))+.6*cos(5*v+sin(2*u))+.4*sin(17*u+8*v);
    const f=209+thread+13*sin(i*420.73+cos(i*17))-21*smoothstep(wet,.02,1.31);
    grain[4*i]=grain[4*i+1]=grain[4*i+2]=f;
    grain[4*i+3]=255;
  }
  const map=new T.DataTexture(grain,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return new T.MeshStandardMaterial({color:knit?0x222229:0x29292f,map,bumpMap:map,bumpScale:knit?.14:.105,
    vertexColors:true,roughness:knit?.72:.65,side:T.DoubleSide,envMap,envMapIntensity:knit?.24:.29});
}

function sheet(side,n,m,point) {
  const geom=new T.BufferGeometry(),pos=[],uv=[],indices=[],color=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const [x,y,z,f,u,v]=point(i/n,j/m);
    pos.push(x*.001,y*.001,z*.001);
    color.push(f,f,f);
    uv.push(u,v);
    if(i*j){
      const c=j*(n+1)+i,a=c-n-2;
      if(side>0)indices.push(a,c-1,c,a,c,a+1);
      else indices.push(a,c,c-1,a,a+1,c);
    }
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const normals=geom.attributes.normal,v=new T.Vector3(),w=new T.Vector3();
  for(let j=0;j<=m;j++){
    const k=j*(n+1);
    if(v.fromArray(pos,k*3).distanceToSquared(w.fromArray(pos,(k+n)*3))>1e-10)continue;
    v.fromBufferAttribute(normals,k).add(w.fromBufferAttribute(normals,k+n)).normalize();
    for(const i of [k,k+n])normals.setXYZ(i,v.x,v.y,v.z);
  }
  return geom;
}

function arc(rows,t) {
  const last=rows.length-1,i=min(Math.floor(t),last-1),f=t-i;
  const a=rows[max(i-1,0)],b=rows[i],c=rows[i+1],d=rows[min(last,i+2)];
  return b.map((v,j)=>v+.5*f*(c[j]-a[j]+f*(2*a[j]-5*v+4*c[j]-d[j]+f*(3*(v-c[j])+d[j]-a[j]))));
}

const seat=[
  [[0,661,135],[45,661,132],[88,661,124],[124,661,107],[152,661,87],[169,661,61],[174,661,32],
    [169,661,0],[152,661,-28],[124,661,-54],[88,661,-74],[45,661,-86],[0,661,-91]],
  [[0,624,139],[44,625,136],[88,629,126],[126,626,110],[159,620,89],[181,610,60],[190,600,24],
    [186,590,-14],[165,581,-48],[132,575,-79],[92,572,-99],[46,571,-110],[0,571,-113]],
  [[0,589,144],[44,604,141],[84,618,133],[117,620,121],[159,609,106],[191,575,79],[203,539,42],
    [194,507,-5],[176,485,-44],[136,469,-78],[89,463,-98],[47,465,-106],[0,468,-109]],
  [[0,555,150],[38,583,149],[78,611,147],[115,619,144],[161,607,132],[194,571,110],[210,522,81],
    [198,475,47],[166,432,11],[129,415,-17],[80,416,-37],[39,420,-48],[0,428,-50]],
  [[0,522,163],[24,565,163],[64,605,162],[113,618,159],[165,606,155],[201,569,149],[214,518,133],
    [201,464,117],[167,423,100],[117,410,88],[64,418,82],[24,433,77],[0,449,73]],
  [[0,492,180],[20,555,180],[60,602,180],[117,617,180],[168,603,180],[205,566,180],[216,515,180],
    [203,461,180],[168,423,180],[115,410,180],[63,421,180],[20,442,180],[0,492,180]]
];

function slacks(s,parts) {
  const r=s>0?1:0;
  const rows=[
    [121,99,615,202,410,202],[130,98,611,247,410,247],[141,96,606,300,410,300],
    [148,94,603,347,410,322],[152,93,601,380,409,333],[154,92,600,420,406,342],
    [155,91,599,445,402,348],[155,91,596,470,397,352],[155,91,584,500,391,355],
    [155,90,555,528,384,357+r*3],[156,88,527,538,377,358+r*7],
    [157,86,505,539,370,358+r*14],[159,84,469,534+r*10,360,356+r*22],
    [162,82,427,527+r*26,345,351+r*37],[166,79,387,517+r*46,324,343+r*54],
    [172-r*4,77,343,507+r*69,298,337+r*73],[178-r*7,74,299,498+r*88,266,337+r*91],
    [185-r*12,71,252,491+r*107,231,340+r*105],[191-r*16,66,206,485+r*123,195,349+r*115],
    [196-r*20,65,168,484+r*131,158,352+r*124],[198-r*21,67,145,487+r*130,139,350+r*127],
    [200-r*23,65,128+r*6,488+r*130,119+r*4,353+r*129],
    [201-r*24,65,122+r*6,488+r*130,113+r*4,353+r*129],
    [201-r*24,63,121+r*6,486+r*130,112+r*4,355+r*129],
    [201-r*24,60,132+r*6,482+r*130,123+r*4,358+r*129],
    [201-r*24,36,158+r*6,454+r*130,145+r*4,381+r*129]
  ];
  const end=seat.length+rows.length-1,cache=new Map();
  function leg(u,t,lift=0) {
    const a=(u-.25)*tau,b=sin(a),c=cos(a);
    if(!cache.has(u)){
      const path=seat.map(row=>arc(row,u*12));
      for(const [x,w,fy,fz,by,bz] of rows){
        path.push([x+w*b,by+(fy-by)*(.5+.5*c),bz+(fz-bz)*(.5+.5*c)]);
      }
      cache.set(u,path);
    }
    const path=cache.get(u);
    let [x,y,z]=arc(path,t);
    if(t>5&&t<6) {
      const f=(t-5)*(6-t)**2*.5*soft(min(u,1-u)/.07);
      y+=f*(path[4][1]-489);
      z+=f*(path[4][2]-118);
    }
    const front=max(0,c),back=max(0,-c);
    const settled=smoothstep(t,0,5),ankle=smoothstep(t,22,27);
    const seam=smoothstep(min(u,1-u),0,.048);
    const trim=1-smoothstep(t,26,28);
    const edge=soft((u-.5)*85);
    const lap=soft((t-5)/3.7),bend=soft((t-15)/4.2),shin=soft((t-22)/3.4);
    const diagonal=4.8*t+2.6*b+1.6*c+.31*s;
    const pinch=2.1*t+2.4*sin(a-.45)+cos(3*a)+s*.77;
    const breakLine=2.7*(t-25.1)+2.1*s*b+.51*cos(2*a);
    const fold=seam*trim*(
      lap*(2.45*sin(diagonal*.68)+1.2*cos(2.6*t-4*b+.39*s)+1.1*sin(6*a+t))+
      bend*(1-.94*front)*(3.5*sin(pinch)+1.35*cos(1.61*pinch+sin(a)))+
      shin*(2.4*cos(7*a+t*.53)+2.1*cos(4*a-t*.23)+1.9*sin(2.75*t+2.1*s*b))+
      soft((t-25.1)/1.65)*(4.7*sin(breakLine)+2.8*cos(1.9*breakLine+2*c))
    );
    const crease=soft((a-.062*sin(t*.43))/.128);
    const d=lift+fold-1.1*edge+crease*(1.7*shin+.8*lap);
    const phi=(1-settled)*PI*.5+smoothstep(t,10,20)*PI*.5;
    const theta=PI*u*(1+settled)-settled*PI*.5;
    x=max(0,x+sin(theta)*d);
    y+=cos(phi)*cos(theta)*d+ankle*(2.6*sin(2*a+s)+3.4*sin(a+.49*s));
    z+=sin(phi)*cos(theta)*d;
    y=max(y,410-350*smoothstep(z,306,341));
    const shadow=.37*lap*max(-b,0)+.31*back*bend+.32*soft((t-11.6)/3.2)*soft(a/.59);
    const shade=.99+.032*fold+.16*crease-.26*edge-shadow-.46*(1-seam)*lap-.55*smoothstep(t,28,30);
    return [s*x,y,z,max(.22,shade),u*5+.31*s,t*.27];
  }
  parts.push(sheet(s,48,end*4,(u,v)=>leg(u,v*end)));
  function binding(n,m,path) {
    parts.push(sheet(s,n,m,(u,v)=>{
      const p=path(u,v);
      p[3]*=.69+.86*sin(PI*u);
      return p;
    }));
  }
  binding(4,112,(u,v)=>leg(.5+(u-.5)*.007,v*28,.49+.76*sin(PI*u)));
  binding(4,48,(u,v)=>leg(v,26.42-.11*u,.47+.59*sin(PI*u)));
}

const foot=[
  [0,38,187,41,187,-44],[0,38,140,41,140,-46],[0,39,118,44,112,-49],
  [0,39,104,50,87,-57],[0,38,93,62,63,-65],[0,38,81,79,41,-66],
  [1,38,72,96,22,-58],[3,39,66,108,13,-41],[5,41,61,118,12,-16],
  [5,45,57,129,12,23],[3,49,54,139,12,62],[0,52,52,147,12,99],
  [-2,52,49,156,12,130],[-4,50,46,167,12,153],[-6,47,43,178,12,169],
  [-11,41,40,186,13,181],[-16,34,37,192,16,190],[-22,25,33,196,20,196],
  [-25,15,30,198,23,198],[-26,.1,27,199,26.8,199]
];

function sock(s) {
  const yaw=s<0?-.2:.135,az=s<0?418:548,ax=s<0?-201:177;
  return sheet(s,40,57,(u,v)=>{
    const t=v*(foot.length-1),a=(u-.25)*tau,b=sin(a),c=cos(a);
    const [cx,w,fy,fz,by,bz]=arc(foot,t);
    const toe=smoothstep(t,11,16)*(1-smoothstep(t,16,19));
    const join=soft((t-12.85-.63*b)/.16);
    const ankle=soft((t-3)/1.38),wrinkle=ankle*(.9*sin(8*t+4*b)+.68*cos(5*t+2*c));
    const x=s*(cx+b*(w+wrinkle+.64*join));
    const arch=soft((t-9)/1.31)*max(0,-b+.4)*max(0,-c);
    const load=(6*soft((t-7.6)/1.32)+4.6*soft((t-12.25)/1.9))*max(-c,0)**2;
    const y=max(12,by+(fy-by)*(.5+.5*c)+arch*14-load+join*.84*c-3*toe*b*max(c,0));
    const z=bz+(fz-bz)*(.5+.5*c)+wrinkle*c-toe*10*b;
    const shade=.54+.46*smoothstep(y,12,34)-.36*smoothstep(y,79,129)
      -.12*join+.05*wrinkle-.13*soft((t-6)/1.9)*max(-c,0);
    return [ax+x*cos(yaw)+z*sin(yaw),y,az-x*sin(yaw)+z*cos(yaw),shade,u*4,t*.31];
  });
}

export function trousers(root,envMap) {
  const pants=[],socks=[];
  for(const s of [-1,1]){
    slacks(s,pants);
    socks.push(sock(s));
  }
  for(const group of [pants,socks]){
    const knit=group===socks;
    const mesh=new T.Mesh(mergeGeometries(group),cloth(knit,envMap));
    mesh.name=knit?'Black ribbed socks':'Black twill trousers';
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
  }
}
