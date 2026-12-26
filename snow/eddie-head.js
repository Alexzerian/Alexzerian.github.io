import {rigMouth,innerColor} from './speech.js?v=5';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';
import {updo} from './updos.js?v=5';
import {spikes} from './spikes.js?v=5';
import {helmet} from './helmets.js?v=5';
import {sweep} from './sweep.js?v=5';
import {face,sheets,prepareHeads} from './face-fit.js?v=7';
import * as T from 'three';
import {copperHair,hat,glassMaterial} from './copper.js?v=5';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const {PI,sin,cos,pow,abs,max,min,exp}=Math;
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
  const tint=i===7?0xb91e27:i===5?0x9b9ca5:0x2053cd;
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
      uniform sampler2D ridge;
      uniform vec3 tint;
      void main(){
        vec3 r=reflect(-normalize(eye),normalize(slope));
        vec3 sky=texture2D(ridge,clamp(.5+.51*r.xy,vec2(.01),vec2(.99))).rgb;
        vec3 col=(.038+.48*smoothstep(.39,.88,r.y)+.17*(1.-smoothstep(-.54,.2,r.y)))*tint;
        col+=sky*(.026+.54*tint);
        col+=pow(max(0.,dot(r,normalize(vec3(-.36,.41,1.)))),64.)*vec3(.82,.94,1.);
        col+=pow(max(0.,dot(r,normalize(vec3(.47,.23,1.)))),86.)*vec3(.32,.47,.9);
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
  const r=await fetch('/snow/heads.bin');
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
  g.computeVertexNormals();
  rigMouth(g);
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
    map:copper,roughness:.67
  }));
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.skin={value:new T.Color(skin).multiplyScalar(.82)};
    shader.vertexShader='attribute vec2 lining; varying vec2 inside; attribute float edge; varying float sideMix;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nsideMix=edge;inside=lining;');
    shader.fragmentShader='varying vec2 inside; uniform vec3 skin; varying float sideMix;\n'+shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,skin,smoothstep(.012,.36,sideMix));'+innerColor);
  };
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
    const x=s*(i===7?83:79),y=[0,56,53,53,0,0,52,56][i];
    const radius=large?16:i===6?7:i===7?8:10;
    const wire=large?2.65:i===6?1.25:1.6;
    oval(metal,x,y,-11,wire+1.3,wire+1.6,3.3);
    add(new T.TorusGeometry(radius,wire,8,32)
      .rotateY(-s*(large?.67:.9)).translate(x+s*1.5,y-radius,-10),metal);
  }
  function shades() {
    const rim=steel;
    const points=[[8,122],[13,133],[30,139],[58,140],[73,134],[78,121],[76,105],
      [69,94],[55,90],[40,92],[24,100],[13,112]];
    const depth=x=>-113+33*pow(abs(x)/84,2.18);
    for(const s of [-1,1]) {
      const path=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(s*x,y,depth(x))),true);
      add(new T.TubeGeometry(path,40,1.55,6,true),rim);
      const glass=grid(40,12,(u,v)=>{
        const p=path.getPoint(u),x=44*s+(p.x-44*s)*v, y=116*(1-v)+p.y*v;
        const edge=depth(x)-6.3*(1-v*v);
        const band=exp(-(((y-(111+x*.036+4*cos(x*.068)))/7)**2));
        const light=max(.04,min(1,(135-y)/42));
        const col=new T.Color(0x081341).lerp(new T.Color(0x5f8df9),light*.86)
          .lerp(new T.Color(0xb1e9ff),band*.5);
        return [x,y,edge,col,1-.24*v*v];
      });
      lenses.push(glass);
      line(rim,1.65,[[s*75,128,-87],[s*79,127,-56],[s*79,125,-14],[s*77,114,11]]);
    }
    line(rim,1.9,[[-10,123,-113],[0,128,-114],[10,123,-113]]);
    line(rim,1.25,[[-23,137,-111],[0,139,-112],[23,137,-111]]);
  }
  if(i===0) {
    const band=hat(copper),red=band.material;
    let yellow;
    group.userData.changeBand=variant=>{
      if(variant!==1){band.material=red;return}
      if(!yellow){
        yellow=red.clone();
        yellow.onBeforeCompile=shader=>{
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
    for(const s of [-1,1]){
      const temple=grid(10,10,(u,v)=>{
        const z=(u-.5)*75;
        return [s*(73+7*v-12*u+4*sin(6*v)),91+67*v-12*u,-17+z+15*v,0x64351c];
      });
      for(let j=0;j<temple.attributes.uv.count;j++){
        const {x,y}=new T.Vector2().fromBufferAttribute(temple.attributes.uv,j);
        temple.attributes.uv.setXY(j,(1146+x*118)/1774,1-(514-118*y)/887);
      }
      group.add(new T.Mesh(temple,new T.MeshStandardMaterial({map:copper,side:T.DoubleSide,color:0xaa908b})));
      const ear=grid(24,12,(u,v)=>{
        const a=2*PI*u,b=(v-.5)*PI,x=sin(a)*cos(b);
        const y=sin(b),z=-cos(a)*cos(b);
        return [s*(78+13*x+4*y),77+26*y,-15+16*z+x*9,skin];
      });
      const p=ear.attributes.position;
      for(let j=0;j<p.count;j++) {
        const x=(p.getX(j)*s-78)/15,y=(p.getY(j)-77)/26;
        ear.attributes.uv.setXY(j,((s>0?286:629)-s*28*x)/1774,1-(599-54*y)/887);
      }
      group.add(new T.Mesh(ear,new T.MeshStandardMaterial({map:copper,side:T.DoubleSide})));
    }
    shades();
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
    if([1,4,5,7].includes(i)){
      const orange=i===4,visor=i===5,sport=i===7;
      const rim=orange?0xe7cca3:sport?0x4a1220:visor?0x676169:0xe4efff;
      const depth=orange?119:visor?107:sport?108:103;
      const width=orange?102:visor?86:sport?80:78;
      const z=x=>-depth+(orange?48:visor?45:41)*pow(abs(x)/width,2.15);
      if(orange||visor) {
        // One continuous lens avoids a visible seam in the reflection over
        // the bridge of the nose. Each section stores X, upper Y and lower Y.
        const rows=orange?[[0,157,122],[7,157,119],[17,158,104],[26,159,92],[40,160,84],
          [65,158,81],[85,152,83],[96,143,90],[101,132,101],[102,117,117]]:
          [[0,144,117],[6,144,114],[11,144,103],[18,144,96],[31,144,92],
          [58,142,91],[74,138,95],[82,133,100],[85,126,107],[86,117,117]];
        const path=new T.CatmullRomCurve3(rows.map(row=>new T.Vector3(...row)));
        const focus=orange?115:111,offset=orange?10:4;
        const lensPoint=(u,v)=>{
          const t=2*u-1,{x,y:top,z:bottom}=path.getPoint(abs(t));
          const y=bottom+(top-bottom)*v-(orange?4:6);
          const depth=z(x)-offset+(y-focus)**2*(orange?.0039:.007);
          return new T.Vector3(Math.sign(t)*x,y,depth);
        };
        const outline=[];
        for(let k=0;k<40;k++)outline.push(lensPoint(k/40,1));
        for(let k=40;k>0;k--)outline.push(lensPoint(k/40,0));
        const frame=new T.CatmullRomCurve3(outline,true);
        add(new T.TubeGeometry(frame,88,orange?3.6:2.85,7,true),rim);
        if(orange){
          frame.points.forEach(p=>p.z+=7);
          add(new T.TubeGeometry(frame,88,9,7,true),0x2d211e);
        }
        const lens=grid(48,12,(u,v)=>[...lensPoint(u,v).toArray(),0xffffff]);
        const uv=lens.attributes.uv;
        for(let j=0;j<uv.count;j++)uv.setY(j,max(abs(uv.getX(j)*2-1),abs(uv.getY(j)*2-1)));
        lenses.push(lens);
      } else {
        const path=sport?
          [[7,118],[16,128],[50,131],[76,130],[80,117],[72,98],[53,94],[28,94],[14,102]]:
          [[6,117],[18,125],[54,131],[77,131],[75,114],[65,101],[48,98],[27,99],[15,105]];
        for(const s of [-1,1]){
          const frame=new T.CatmullRomCurve3(path.map(([x,y])=>new T.Vector3(s*x,y,z(x))),true);
          add(new T.TubeGeometry(frame,44,sport?2.9:2.25,7,true),rim);
          lenses.push(grid(36,9,(u,v)=>{
            const p=frame.getPoint(u),x=42*s*(1-v)+p.x*v;
            return [x,113+(p.y-113)*v,z(x)-6*(1-v*v),0xffffff];
          }));
        }
        line(rim,sport?3:2.3,[[-9,119,z(9)],[0,122,z(0)-1],[9,119,z(9)]]);
      }
      for(const s of [-1,1]){
        const hinge=width-2;
        const points=orange?
          [[s*99,126,z(99)-6],[s*108,128,-56],[s*116,126,-24],[s*116,121,2]]:
          [[s*hinge,121,z(hinge)-(visor?3:0)],[s*(width+3),122,-50],
            [s*(width+1),114,-26],[s*width,103,-6],[s*(width-2),91,8]];
        line(orange?0x31241e:rim,orange?7:visor?4:3.05,points);
        if(!orange){
          oval(steel,s*(width+3),122,-49,1.6,2.4,5.6);
          oval(rim,s*hinge,121,points[0][2],4.1,4.6,4.1);
        }
      }
    }
  }
  if(parts.length)group.add(new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.64,side:T.DoubleSide
  })));
  if(lenses.length)group.add(new T.Mesh(mergeGeometries(lenses),i===0?glassMaterial(ridge):visorMaterial(ridge,i)));
  for(const part of group.children) {
    part.geometry.scale(.001,.001,.001);
    part.castShadow=part.receiveShadow=true;
  }
  return group;
}
