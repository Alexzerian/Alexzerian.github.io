import * as T from 'three';
import {sockets,sight} from './eyes.js?v=14';
import {rigMouth,innerColor,bite} from './speech.js?v=11';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import {riders} from './roster.js?v=8';

const {abs,exp,sin,cos,PI}=Math;
const earFit=[
  [78,77,286,599,40,49],[75,80,1024,428,50,56],[75,77,1034,424,48,60],[75,77,1028,465,43,57],
  [94,77,1011,432,48,66],[81,76,1028,450,51,62],[74,76,997,395,48,55],
  [79,80,1034,418,48,58],[78,77,1010,453,48,58],[75,77,1038,442,45,65],
  [81,76,1027,395,48,55],[81,79,1056,409,43,56]
];
export const sheets=[];
const builds=[];
export function prepareHeads(ids){
  const loader=new T.TextureLoader();
  return Promise.all(riders.slice(1).filter(({i})=>!ids||ids.includes(i)).map(async({i,id})=>{
    const [map,data]=await Promise.all([
      loader.loadAsync('/snow/look-'+id+'.webp'),
      fetch('/snow/mask-'+id+'.bin?v=14').then(async r=>{
        if(!r.ok)throw Error('Portrait data unavailable');
        return gunzipSync(new Uint8Array(await r.arrayBuffer()));
      })
    ]);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    sheets[i]=map;builds[i]=data;
  }));
}
export function face(i){
  const data=builds[i];
  const u=new Uint16Array(data.buffer,data.byteOffset,data.byteLength/2);
  const s=new Int16Array(u.buffer,u.byteOffset,u.length);
  const count=u[0],end=2+u[1],positions=[],uv=[],profile=[],indices=Array.from(u.subarray(2,end));
  if(count*8+end!==u.length)throw Error('Invalid portrait geometry');
  for(let k=end;k<u.length;k+=8) {
    positions.push(s[k]/64,s[k+1]/64,s[k+2]/64);
    uv.push(u[k+3]/65535,u[k+4]/65535);
    profile.push(u[k+5]/65535,u[k+6]/65535,u[k+7]/65535);
  }
  const g=new T.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('portraitUV',new T.Float32BufferAttribute(profile,3));
  const detail=sculptFace(g,i);
  // Fixed landmark UVs on the moving mesh. Keep the nose, eyes and lip line
  // within one projection. Blend into the profile across the cheekbone.
  const mat=new T.MeshStandardMaterial({map:sheets[i],roughness:.71});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 portraitUV; varying vec3 secondView; attribute vec2 lining; varying vec4 inside;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nsecondView=portraitUV;'+bite);
    shader.fragmentShader='varying vec4 inside; varying vec3 secondView;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 front=texture2D(map,vMapUv).rgb;
      vec3 side=texture2D(map,secondView.xy).rgb;
      float spill=smoothstep(.008,.08,side.g-max(side.r,side.b));
      vec3 skin=mix(front,side,max(secondView.z,0.)*(1.-spill))*(1.+min(secondView.z,0.));
      skin.g=min(skin.g,max(skin.r,skin.b)*1.11+0.004);
      diffuseColor.rgb*=skin;
      ${innerColor}
    `);
  };
  sight(g,mat,i,detail);
  const head=new T.Mesh(g,mat);head.name='Portrait';
  return head;
}

// Positions are in the common millimetre head frame while fitting.
// Append to the portrait buffer so the extra anatomy shares one draw.
export function sculptFace(g,id){
  const a=g.attributes;
  const p=Array.from(a.position.array),uv=Array.from(a.uv.array),index=Array.from(g.index.array);
  const profile=a.portraitUV?Array.from(a.portraitUV.array):null,edge=a.edge?Array.from(a.edge.array):null;
  function vertex(source,x,y,z){
    const i=p.length/3;
    p.push(x,y,z);
    uv.push(uv[2*source],uv[2*source+1]);
    if(edge)edge.push(edge[source]);
    if(profile)profile.push(profile[3*source],profile[3*source+1],profile[3*source+2]);
    return i;
  }
  function stitch(rows,flip){
    for(let k=1;k<rows.length;k++){
      const a=rows[k-1],b=rows[k];
      for(let j=1;j<a.length;j++){
        const w=a[j-1],x=a[j],y=b[j],z=b[j-1];
        if(flip)index.push(w,y,x,w,z,y);
        else index.push(w,x,y,w,y,z);
      }
    }
  }
  const model={p,uv,index,vertex,stitch};
  const {blink,detail}=sockets(model,id);
  relief(model,detail,id);
  ears(model,detail,id,profile,edge);
  g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  if(profile)g.setAttribute('portraitUV',new T.Float32BufferAttribute(profile,3));
  if(edge)g.setAttribute('edge',new T.Uint8BufferAttribute(edge,1,true));
  g.computeVertexNormals();
  rigMouth(g,id,blink);
  return detail;
}

function relief({p},detail,id){
  const {smoothstep}=T.MathUtils;
  const bridge=p[6*3],brow=p[6*3+1],base=p[2*3+1];
  const female=riders[id].female,noseWidth=(p[60*3]-p[290*3])/18.5;
  const cheek=id===4?.72:female?1.39:1.07;
  for(const root of [60,290]){
    // Shape the inside of the nostril in a tilted plane through its
    // local landmark. Project inward and upward under the alar rim.
    const anchor=3*root,cx=p[anchor],cy=p[anchor+1],cz=p[anchor+2];
    const sign=Math.sign(cx);
    for(let k=0;k<p.length;k+=3){
      const x=(p[k]-cx)*sign,y=p[k+1]-cy,z=p[k+2]-cz;
      if(abs(x)>14||abs(y)>12||abs(z)>13)continue;
      const u=(.954*x+.3*z)/(4.8*noseWidth);
      const v=(.52*y-.80*z+.24*x-.66)/3.73;
      const radius=Math.hypot(u,v);
      const wall=smoothstep(radius,.53,1.04);
      const rim=exp(-(((radius-1.41)*2.88)**2));
      const lift=exp(-((x-6)**2+(y-4.75)**2+(z+2.65)**2)*.023);
      const recess=(1-wall)*smoothstep(y,-6,-1.5);
      p[k+1]+=3.3*recess-.41*rim;
      p[k+2]+=1.69*recess-.59*rim-1.23*lift;
      if(recess>.04)detail.set(k/3,[1-.914*recess,0,0,-1]);
    }
  }
  for(let k=0;k<p.length;k+=3){
    const x=p[k]-bridge,y=p[k+1],z=p[k+2],u=abs(x);
    if(z>-28||u>86||detail.has(k/3))continue;
    const front=smoothstep(-z,28,68);
    // Emphasise the nasal ridge, lateral cheek plane, hollow under the
    // zygomatic arch, and the angle of the mandible on the profile.
    const ridge=smoothstep(y,base+7,base+21)*(1-smoothstep(y,brow+1,brow+13));
    const bone=exp(-(((u-43)/17)**2+((y-brow+20)/13.1)**2));
    const hollow=exp(-(((u-49)/14)**2+((y-brow+45)/18.1)**2));
    p[k+2]-=front*(ridge*(.72*exp(-x*x/36)-.45*exp(-((u-10)**2)/21))+cheek*bone-.59*hollow);
    const angle=exp(-(((u-53)/13.8)**2+((y-29)/17)**2+((z+36)/27)**2));
    p[k]+=Math.sign(x)*((female?.55:1.31)*angle+front*(.52*bone-.77*hollow));
  }
}

function ears({vertex,p,uv,stitch},detail,id,profile,edge){
  const [radius,height,cx,cy,w,h]=earFit[id];
  // The side projection contains a baked ear of its own. Tuck that
  // landmark under the sculpted helix so the cheek never shows a
  // second lobe when the camera comes round from the front.
  if(profile){
    for(let k=0;k<p.length;k+=3){
      if(abs(p[k])<44)continue;
      const falloff=1-T.MathUtils.smoothstep(Math.abs(p[k+1]-height),20,43);
      const side=1-T.MathUtils.smoothstep(Math.abs(p[k+2]+10),18,43);
      profile[k]+=falloff*side*41/2172;
    }
  }
  for(const s of [-1,1]){
    // A rolled helix curves into the earlobe. The antihelix splits
    // above a recessed concha, behind the forward tragus.
    const rows=[],splat=(v,r)=>exp(-((v/r)**2));
    for(let j=0;j<=18;j++){
      const row=[],beta=PI*(j/18-.5),v=sin(beta);
      for(let i=0;i<=32;i++){
        const a=2*PI*i/32,u=sin(a)*cos(beta),out=cos(a)*cos(beta);
        const distance=Math.hypot(u,v);
        const helix=splat(distance-.84,.114);
        const bowl=splat((u+.17),.435)*splat(v+.074,.458);
        const branch=splat(u-.38+.43*v*v,.135)*splat(v-.015,.61);
        const fork=splat(u+v*.85-.322,.121)*splat(v-.412,.211);
        const tragus=splat(u+.581,.188)*splat(v+.153,.174);
        const fold=(3.1*helix+2.75*branch+1.85*fork+3.69*tragus-5.47*bowl)*Math.max(0,out);
        const lower=id?1-T.MathUtils.smoothstep(v,.12,.82):0;
        const x=s*(radius-lower*2.7+out*(id?10:12)+fold+v*1.82+u*3.31);
        const z=(id?-6:-15)-lower*4.3+(id?15.2:16)*u*(.98+.188*v)+6*v+(id?6:9)*out;
        const k=vertex(0,x,height+26.8*v,z);
        const su=id?(cx-w*u-11*v)/2172:((s>0?282:631)-s*(14.6*u+11.8*out+8*v))/1774;
        const sv=1-(cy-h*v)/(id?724:887);
        uv[k*2]=su;uv[k*2+1]=sv;
        if(edge)edge[k]=0;
        if(profile){profile[3*k]=su;profile[3*k+1]=sv;profile[3*k+2]=0}
        detail.set(k,[.988-.341*bowl+.081*helix,0,0,-1]);
        row.push(k);
      }
      rows.push(row);
    }
    stitch(rows,s>0);
  }
}
