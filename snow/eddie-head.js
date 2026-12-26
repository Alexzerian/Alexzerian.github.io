import {innerColor,bite} from './speech.js?v=11';
import {sight} from './eyes.js?v=14';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import {updo} from './updos.js?v=14';
import {eyewear,coating} from './eyewear.js?v=12';
import {spikes} from './spikes.js?v=14';
import {helmet} from './helmets.js?v=14';
import {sweep} from './sweep.js?v=14';
import {face,sheets,prepareHeads,sculptFace} from './face-fit.js?v=14';
import * as T from 'three';
import {copperHair,hat,glassMaterial} from './copper.js?v=14';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {PI,sin,cos,abs,max,min,exp}=Math;
const steel=0xe5e9f5;
const turn=PI*2;
function grid(nx,ny,sample) {
  const pos=[],idx=[],colors=[],uv=[];
  const color=new T.Color();
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++) {
    const u=i/nx,v=j/ny;
    const [x,y,z,c,strength=1]=sample(u,v,i,j);
    pos.push(x,y,z);uv.push(u,v);
    color.set(c).multiplyScalar(strength).toArray(colors,colors.length);
    if(i&&j) {
      const n=j*(nx+1)+i;
      idx.push(n-nx-2,n-1,n,n-nx-2,n,n-nx-1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function visorMaterial(sky,i){
  const tint=i===7?0xb91e27:i===5?0x9b9ca5:0x1b4caa;
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{ridge:{value:sky},tint:{value:new T.Color(tint)}},
    vertexShader:`
      varying vec3 eye;
      varying vec3 slope;
      varying float edge;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        eye=-p.xyz;slope=normalMatrix*normal;edge=uv.y;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 eye;
      varying vec3 slope;
      varying float edge;
      ${coating}
      uniform sampler2D ridge;
      uniform vec3 tint;
      void main(){
        vec3 r=reflect(-normalize(eye),normalize(slope));
        vec3 sky=texture2D(ridge,clamp(.5+.51*r.xy,vec2(.01),vec2(.99))).rgb;
        vec3 col=(.038+.48*smoothstep(.39,.88,r.y)+.17*(1.-smoothstep(-.54,.2,r.y)))*tint;
        float fresnel=pow(1.-abs(dot(normalize(eye),normalize(slope))),2.);
        col+=sky*(.071+.48*tint+.24*fresnel);
        vec3 horizon=vec3(.34,.54,.78)*(.1+.43*fresnel);
        col+=horizon*(1.-smoothstep(0.,.164,abs(r.y+.132*r.x+.074)));
        col*=1.-.29*smoothstep(.64,1.,edge);
        col+=pow(max(0.,dot(r,normalize(vec3(-.36,.41,1.)))),64.)*vec3(.82,.94,1.);
        col+=pow(max(0.,dot(r,normalize(vec3(.47,.23,1.)))),86.)*vec3(.32,.47,.9);
        col=coated(col,eye,slope,r,edge);
        gl_FragColor=vec4(col*(1.-smoothstep(.84,1.,edge)*.68),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

// Eddie retains his original face mesh, with a skin falloff for the temple
// join. Its signed coordinates are packed at 1/64 mm.
const skin=0xe8a779;
let copper,ridge,data;
async function loadGeometry(){
  const r=await fetch('/snow/heads.bin?v=14');
  if(!r.ok)throw Error('Portrait data unavailable');
  const bytes=gunzipSync(new Uint8Array(await r.arrayBuffer()));
  data=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2);
  if(data.length!==2+data[1]+data[0]*5.5)throw Error('Invalid portrait data');
}
async function texture(name) {
  const tex=await new T.TextureLoader().loadAsync('/snow/'+name+'.webp');
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}
export async function loadPortraits(ids) {
  if(ids&&!ids.includes(0))return prepareHeads(ids);
  [copper,ridge]=await Promise.all([texture('copper'),texture('ridge'),prepareHeads(ids),loadGeometry()]);
}
function sculpt() {
  const n=data[0], tris=data[1],pos=new Float32Array(n*3),uv=new Float32Array(n*2);
  const start=2+tris, signed=new Int16Array(data.buffer,data.byteOffset,data.length);
  for(let k=0;k<n;k++){
    const v=start+k*5;
    for(let j=0;j<3;j++)pos[k*3+j]=signed[v+j]/64;
    uv[k*2]=data[v+3]/65535;uv[k*2+1]=data[v+4]/65535;
  }
  const g=new T.BufferGeometry();
  g.setIndex(new T.BufferAttribute(data.subarray(2,2+tris),1));
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute("edge",new T.BufferAttribute(new Uint8Array(data.buffer,data.byteOffset+2*start+10*n,n),1,true));
  const detail=sculptFace(g,0);
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
    map:copper,roughness:.67
  }));
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.skin={value:new T.Color(skin).multiplyScalar(.82)};
    shader.vertexShader='attribute vec2 lining; varying vec4 inside; attribute float edge; varying float sideMix;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nsideMix=edge;'+bite);
    shader.fragmentShader='varying vec4 inside; uniform vec3 skin; varying float sideMix;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      // Carry Eddie's freckled skin around the temple instead of
      // fading to a flat colour where the original portrait runs out.
      float side=sign(restMm.x);
      float cheek=358.-31.*smoothstep(-69.,18.,restMm.z);
      float plane=smoothstep(52.,73.,abs(restMm.x))*
        (1.-smoothstep(39.,64.,-restMm.z))*(1.-step(.5,-aperture.w));
      vec2 uvTemple=vec2((side>0.?cheek:913.-cheek)/1774.,
        1.-clamp(550.-1.26*(restMm.y-87.)+.11*restMm.z,508.,666.)/887.);
      vec3 temple=texture2D(map,uvTemple).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(skin,temple,.91),max(plane,smoothstep(.012,.36,sideMix)));
    `+innerColor);
  };
  sight(g,mesh.material,0,detail);
  mesh.name='Portrait';
  return mesh;
}

export function createHead(i=0) {
  const group=new T.Group(),parts=[],lenses=[];
  const portrait=i?face(i):sculpt();
  group.add(portrait);
  function add(g,tint) {
    if(!g.index)throw Error('Expected indexed head component');
    if(!g.getAttribute('color')){
      const data=new Float32Array(g.attributes.position.count*3),color=new T.Color(tint);
      for(let i=0;i<data.length;i+=3)color.toArray(data,i);
      g.setAttribute('color',new T.BufferAttribute(data,3));
    }
    g.deleteAttribute('uv');
    parts.push(g);
  }
  function oval(c,x,y,z,w,h,d,rz=0,ry=0){
    add(new T.SphereGeometry(1,10,7).scale(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),c);
  }
  function line(c,r,points){
    const path=new T.CatmullRomCurve3(points.map(q=>new T.Vector3(...q)));
    add(new T.TubeGeometry(path,points.length*2,r,5,false),c);
  }
  if([1,2,3,6,7].includes(i))for(const s of [-1,1]){
    const large=i===3;
    const metal=large||i===2?0xf3c87c:steel;
    // Seat each stud in the outer surface of its sculpted lobe.
    const x=s*(i===7?82:i===6?77:78),y=[0,57.5,54.5,54.5,0,0,53.5,57.5][i];
    const radius=large?16:i===6?7:i===7?8:10;
    const wire=large?2.65:i===6?1.25:1.6;
    oval(metal,x,y,-11,wire+1.3,wire+1.6,3.3);
    add(new T.TorusGeometry(radius,wire,8,32)
      .rotateY(-s*(large?.67:.9)).translate(x+s*1.5,y-radius,-10),metal);
  }
  if(i===0) {
    const band=hat(copper),red=band.material;
    let yellow;
    group.userData.changeBand=variant=>{
      if(variant!==1){band.material=red;return}
      if(!yellow){
        yellow=red.clone();
        yellow.onBeforeCompile=(shader,r)=>{
          red.onBeforeCompile(shader,r);
          shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
            #include <map_fragment>
            float mark=smoothstep(.064,.29,diffuseColor.g);
            diffuseColor.rgb=mix(vec3(1.,.64,.012)*(.48+diffuseColor.r),vec3(.2,.055,.003),mark);
          `);
        };
      }
      band.material=yellow;
    };
    group.add(copperHair(copper),band);
  } else {
    if([1,5,11].includes(i))group.add(sweep(i,sheets[i]));
    if([4,7,8].includes(i))group.add(helmet(i,sheets[i]));
    if(i===6||i===10)group.add(spikes(i,sheets[i]));
    if([2,3,9].includes(i))group.add(updo(i,sheets[i]));
    if(i===4){
      // A buckled leather strap lies along the rolled cuff. The binding,
      // stitches and fleece use the same shell coordinates as the webbing.
      const leather=0x40251c,brass=0xe1b884;
      const band=(a,y,d=0)=>[(119+d)*sin(a),125+y+14*cos(a),13-(138+d)*cos(a)];
      const strap=(h,width,d,c,n=4)=>add(grid(96,n,(u,v)=>{
        const a=.785+u*(turn-1.57);
        const seam=sin(PI*v);
        const light=.8+.14*seam+.04*sin(141*a+5*v);
        return [...band(a,h+width*(v-.5),d+1.3*seam),c,light];
      }));
      strap(0,32,0,leather,7);
      for(const h of [-15,15]){
        strap(h,2.1,.85,0x251810);
        strap(h*.79,1.12,1.3,0xc09269);
      }
      for(const s of [-1,1]){
        const buckle=(a,y)=>band(PI+a*s,y,4);
        const outline=[[.402,-14],[.398,13],[.426,17],[.526,17],[.553,14],
          [.553,-14],[.526,-17],[.426,-17],[.402,-14]];
        line(brass,2.25,outline.map(([a,y])=>buckle(a,y)));
        line(brass,1.65,[buckle(.487,-16),buckle(.487,0),buckle(.487,16)]);
        // Recess the ear cushions into the hat with a high-pile fleece edge.
        add(grid(58,24,(u,v)=>{
          const a=turn*u,b=PI*(v-.5),x=cos(b)*sin(a),y=sin(b),z=cos(b)*cos(a);
          const fleck=cos(31*x+44*y+23*z)*sin(23*z-65*x+44*y);
          const puff=1+.033*fleck;
          return [s*(103+(28*x+6*y)*puff),80+50*y*puff,3+38*z*puff,0xe8d3b1,.89+.21*fleck];
        }));
        add(grid(44,20,(u,v)=>{
          const a=turn*u,b=PI*(v-.5),x=cos(b)*sin(a),y=sin(b),z=cos(b)*cos(a);
          const pip=exp(-(((x-.57)*18)**2));
          return [s*(119+17*x+2*pip+4*y),84+46*y,4+32*z,0x583123,.69+.33*x+.43*pip];
        }));
        const edge=[];
        for(let j=0;j<=34;j++){
          const a=j*turn/34;
          edge.push([s*(131.8+3.1*sin(a)),84+34*sin(a),4+23.6*cos(a)]);
        }
        line(0xcd9668,.85,edge);
        line(leather,6.8,[[s*117,93,-7],[s*119,113,-15],[s*119,126,-27]]);
        oval(0x352527,s*118,124,-28,9,14,12);
        oval(brass,s*126,124,-28,3,5.5,5.5);
      }
    }
  }
  eyewear(i,{add,lenses,oval,line,grid});
  if(parts.length){
    // The aviators and hoops are polished metal. Luther's leather
    // earcups, and the other riders' acetate frames, stay softer.
    const leather=i===4,alloy=i===0||[2,3,6].includes(i);
    group.add(new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
      vertexColors:true,side:T.DoubleSide,
      roughness:leather?.585:alloy?.248:.334,
      metalness:leather?.075:alloy?.71:i===5?.39:.16
    })));
  }
  if(lenses.length)group.add(new T.Mesh(mergeGeometries(lenses),i===0?glassMaterial(ridge):visorMaterial(ridge,i)));
  for(const part of group.children) {
    part.geometry.scale(.001,.001,.001);
    part.castShadow=part.receiveShadow=true;
  }
  return group;
}
