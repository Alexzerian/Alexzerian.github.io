import * as T from 'three';
import {hideSurface} from './textiles.js?v=11';
import {colorsFor} from './roster.js?v=8';

// The glove shell is a single subdivided surface. All four finger webs,
// thumb and padded back share vertices in each of the seven poses.
// The strap stays on the forearm while the hand pivots inside its opening.
let loaded,grain,shapes;
export function loadGloves(){
  if(!loaded)loaded=Promise.all([
    fetch('/snow/glove.bin?v=73').then(r=>{
      if(!r.ok)throw Error('Cannot load glove geometry');
      return r.arrayBuffer();
    }),
    new T.TextureLoader().loadAsync('/snow/grain.webp?v=10')
  ]).then(([buffer,map])=>{
    grain=map;grain.flipY=false;grain.anisotropy=4;
    let cursor=0;
    function read(Type,n){
      const a=new Type(buffer,cursor,n);
      cursor+=a.byteLength;
      return a;
    }
    shapes=Array.from({length:2},()=>{
      const [n,triangles,poses]=read(Uint32Array,3);
      const index=read(Uint16Array,3*triangles),uv=read(Uint16Array,2*n);
      const frames=[];
      for(let i=0;i<poses;i++){
        frames.push({points:read(Int16Array,3*n),dirs:read(Int8Array,3*n)});
        cursor+=n%2;
      }
      return {index,uv,frames};
    });
    if(cursor!==buffer.byteLength)throw Error('Glove file length mismatch');
  });
  return loaded;
}
function gloveMesh({index,uv,frames},side,fit){
  const g=new T.BufferGeometry();
  const order=index.slice();
  if(side<0)for(let j=0;j<order.length;j+=3){
    const swap=order[j];order[j]=order[j+1];order[j+1]=swap;
  }
  g.setIndex(new T.BufferAttribute(order,1));
  g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
  const size=fit*.00001;
  for(const {points,dirs} of frames){
    const p=new Float32Array(points.length),n=new Float32Array(points.length);
    for(let j=0;j<p.length;j+=3){
      p[j]=points[j]*size*side;p[j+1]=points[j+1]*size-.275;p[j+2]=points[j+2]*size;
      n[j]=dirs[j]*side/127;n[j+1]=dirs[j+1]/127;n[j+2]=dirs[j+2]/127;
    }
    for(const [name,values] of [['position',p],['normal',n]]){
      const attr=new T.BufferAttribute(values,3);
      if(!g.attributes[name])g.setAttribute(name,attr);
      else (g.morphAttributes[name]??=[]).push(attr);
    }
  }
  return g;
}
export function curlGlove(mitt,curl=.29,grip=0,angle=0){
  const q=mitt.morphTargetInfluences;
  const x=3*T.MathUtils.clamp(curl,0,1);
  // The last three shapes wrap a 15 mm laminate at different wrist
  // angles. The thumb goes over the top and the fingers hook under it.
  const u=T.MathUtils.clamp((angle+.35)/.66,0,2);
  for(let i=0;i<3;i++){
    q[i]=(1-grip)*Math.max(0,1-Math.abs(x-1-i));
    q[3+i]=grip*Math.max(0,1-Math.abs(u-i));
  }
}
export function winterGlove(parent,side,profile,accents){
  const {i,female,girth}=profile;
  const fit=female?.945:i===4?1.115:1+(girth-1)*.28;
  const leather=new T.MeshStandardMaterial({map:grain,roughness:.57,bumpMap:grain,bumpScale:.00043});
  const tape=new T.Color(profile.trim);
  leather.customProgramCacheKey=()=>'winter-hide';
  leather.userData.textile=true;
  leather.onBeforeCompile=shader=>{
    shader.uniforms.binding={value:tape};
    shader.fragmentShader='uniform vec3 binding;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 cloth = texture2D(map,vMapUv).rgb;
      vec3 hide = mix(vec3(.012,.014,.023),diffuseColor.rgb,smoothstep(.123,.92,cloth.g));
      diffuseColor.rgb = mix(hide,binding,cloth.b*.89) * max(.084,1.+(cloth.r-.566)*2.74);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.642-.136*cloth.g+.49*(.54-cloth.r),.31,.84);
    `);
    hideSurface(shader);
  };
  function dye(variant){
    const kit=colorsFor(profile,variant);
    leather.color.set(i===0?(variant?0x30bdeb:0xc11e32):kit.glove);
    tape.set(i===0?0xffd77f:kit.trim);
  }
  dye(0);accents.push(dye);
  const mitt=new T.Mesh(gloveMesh(shapes[0],side,fit),leather);
  const cuff=new T.Mesh(gloveMesh(shapes[1],side,Math.max(1,fit)),leather);
  mitt.userData.fit=fit;
  mitt.name='Leather snow glove';cuff.name='Neoprene wrist cinch';
  // Keep the hand rigid if the fitted forearm is a little longer/shorter.
  const hinge=new T.Group();
  parent.add(cuff,hinge);hinge.add(mitt);
  for(const part of [cuff,mitt])part.castShadow=part.receiveShadow=true;
  curlGlove(mitt);
  return mitt;
}
