import * as T from 'three';
import {sockets,sight} from './eyes.js?v=10';
import {rigMouth,innerColor,bite} from './speech.js?v=10';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import {riders} from './roster.js?v=8';

const {abs,exp,sin,cos,PI}=Math;
const earFit=[
  null,[75,80,1024,428,50,56],[75,77,1034,424,48,60],[75,77,1028,465,43,57],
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
      fetch('/snow/mask-'+id+'.bin').then(async r=>{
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
  // A cartilage rim, hollow concha and forward tucked lobule. Both ears
  // take their colour from the rider's side view.
  const [radius,height,cx,cy,w,h]=earFit[i];
  const A=28,B=16;
  for(const side of [-1,1]){
    const start=positions.length/3;
    for(let y=0;y<=B;y++)for(let x=0;x<=A;x++){
      const angle=x/A*PI*2,latitude=(y/B-.5)*PI;
      const v=sin(latitude),f=sin(angle)*cos(latitude),out=cos(angle)*cos(latitude);
      const rim=1.6*exp(-((abs(out)-.47)**2)*38);
      const bowl=exp(-6.6*(f*f+v*v));
      const z=-6+15.2*f*(.98+.2*v)+6*v+6*out;
      positions.push(side*(radius+out*(10+rim-5*bowl)+v*1.15+f*3.5),height+26.8*v,z);
      const a=(cx-w*f-11*v)/2172,b=1-(cy-h*v)/724;
      uv.push(a,b);profile.push(a,b,0);
      if(!x||!y)continue;
      const d=start+x+y*(A+1),a0=d-A-2,b0=d-A-1,c0=d-1;
      if(side<0)indices.push(a0,b0,d,a0,d,c0);
      else indices.push(a0,d,b0,a0,c0,d);
    }
  }
  const area=[2,3,6,8,9,10,11].includes(i)?sockets(positions,i):null;
  const g=new T.BufferGeometry();
  g.setIndex(indices);
  const attr=(key,a,n)=>g.setAttribute(key,new T.Float32BufferAttribute(a,n));
  attr('position',positions,3);attr('uv',uv,2);attr('portraitUV',profile,3);
  g.computeVertexNormals();
  if(area){
    g.morphTargetsRelative=true;
    g.morphAttributes.position=[new T.BufferAttribute(area.blink,3)];
  }
  rigMouth(g,i===7?1.4:i===1?.8:0);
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
  if(area)sight(g,mat,i,area.eye);
  const head=new T.Mesh(g,mat);head.name='Portrait';
  return head;
}
