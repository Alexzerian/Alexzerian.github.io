import * as T from 'three';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';

// One soft sun sample and one sky visibility value per Garibaldi vertex,
// baked against the 776dddc954 course mesh, tree crowns and structures.
export async function loadShadows(){
  const r=await fetch('/snow/shade-776dddc954-v1.bin');
  if(!r.ok)throw Error('No baked light');
  return gunzipSync(new Uint8Array(await r.arrayBuffer()));
}
export function lightCourse(meshes,shadows){
  const required=meshes.reduce((n,m)=>n+2*m.geometry.attributes.position.count,0);
  if(shadows?.length!==required)shadows=new Uint8Array(required).fill(255);
  let offset=0;
  for(const {geometry:g} of meshes){
    const size=g.attributes.position.count*2;
    g.setAttribute('horizon',new T.BufferAttribute(shadows.subarray(offset,offset+size),2,true));
    offset+=size;
  }
  smoothLighting(meshes);
}

// Adjacent 8x8 patches retain independent atlas UVs. Join only lighting
// attributes at matching borders, preserving the sharp corners on ramps.
function smoothLighting(meshes){
  const edges=new Map(),{round,imul,abs}=Math;
  const avg=new T.Vector3(),check=new T.Vector3();
  for(const mesh of meshes){
    const attrs=mesh.geometry.attributes;
    const {position:p,normal:n}=attrs;
    for(let i=0;i<p.count;i++){
      if(i%8!==0&&i%8!==7&&i%64>7&&i%64<56)continue;
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const k=imul(round(x*100),73856093)^imul(round(y*100),19349663)^imul(round(z*100),83492791);
      const first=edges.get(k);
      if(!first){edges.set(k,[attrs,i]);continue}
      const [a,j]=first,b=a.position;
      if(abs(b.getX(j)-x)+abs(b.getY(j)-y)+abs(b.getZ(j)-z)>.009)continue;
      if(avg.fromBufferAttribute(a.normal,j).dot(check.fromBufferAttribute(n,i))>.82)first.push(attrs,i);
    }
  }
  for(const batch of edges.values()){
    if(batch.length<4)continue;
    avg.setScalar(0);
    let direct=0,sky=0,tint=0;
    for(let j=0;j<batch.length;j+=2){
      const a=batch[j],k=batch[j+1];
      avg.add(check.fromBufferAttribute(a.normal,k));
      direct+=a.horizon.getX(k);sky+=a.horizon.getY(k);tint+=a.color.getY(k);
    }
    const inv=2/batch.length;
    avg.normalize();tint*=inv;
    for(let j=0;j<batch.length;j+=2){
      const a=batch[j],k=batch[j+1];
      a.normal.setXYZ(k,avg.x,avg.y,avg.z);
      a.horizon.setXY(k,direct*inv,sky*inv);
      a.color.setXYZ(k,tint*.95,tint,tint*1.06);
    }
  }
}

// Build a linear, high dynamic range environment around the ridge panorama.
// The image supplies the colour of the mountains. The sun, diffuse sky and
// reflected snowfield are separate, unclamped sources of light.
export function summitLight(renderer,panorama,sun,small){
  const dome=new T.Scene(),box=new T.BoxGeometry(2,2,2);
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{ridge:{value:panorama},solar:{value:sun.clone().normalize()}},
    vertexShader:`
      varying vec3 look;
      void main(){look=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 look;
      uniform sampler2D ridge;
      uniform vec3 solar;
      void main(){
        vec3 dir=normalize(look);
        float u=acos(clamp(dir.z,-1.,1.))/3.14159265;
        float h=dir.y;
        vec3 rock=texture2D(ridge,vec2(u,clamp(h*1.27+.37,.02,.99))).rgb;
        vec3 zenith=mix(vec3(1.06,1.27,1.59),vec3(.39,.67,1.25),smoothstep(.12,.85,h));
        vec3 radiance=mix(rock*1.33,zenith,smoothstep(.16,.52,h));
        radiance=mix(vec3(.59,.70,.91),radiance,smoothstep(-.23,.01,h));
        float mu=max(0.,dot(dir,solar));
        radiance+=vec3(1.,.77,.49)*(1.8*pow(mu,18.)+21.*pow(mu,350.)+240.*pow(mu,6400.));
        gl_FragColor=vec4(radiance,1.);
      }
    `
  });
  dome.add(new T.Mesh(box,material));
  const pmrem=new T.PMREMGenerator(renderer);
  const sky=pmrem.fromScene(dome,.007,.1,5,{size:small?128:256});
  pmrem.dispose();material.dispose();box.dispose();
  return sky.texture;
}

// Periodic heightfield derivatives in RG, wind-packed density in B,
// microcrystals in A. A common world-space map crosses all patch edges.
export function frostTexture(renderer){
  const n=512,field=new Float32Array(n*n),texels=new Uint8Array(n*n*4);
  let seed=314159;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const wrap=(x,y)=>((x+n)%n)+((y+n)%n)*n;
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k++){
    const a=i/n*Math.PI*2,b=j/n*Math.PI*2;
    const wind=Math.sin(a*4+b*2)+Math.cos(b*8+a)+Math.sin(b*3-a*2);
    const crust=Math.sin(a*2+Math.sin(b*3))*.44+Math.cos(b+a*3)*.35+Math.sin(b*5+a*4)*.19;
    const rake=Math.sin(a*24+wind*2)+.46*Math.sin(54*a+b*6+wind*3);
    field[k]=rake*.22+wind*.15+random()*.26;
    texels[k*4+2]=128+119*crust+6*(random()-.5);
    texels[k*4+3]=Math.floor(random()*256);
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=(j*n+i)*4;
    texels[k]=128+(field[wrap(i+1,j)]-field[wrap(i-1,j)])*110;
    texels[k+1]=128+(field[wrap(i,j+1)]-field[wrap(i,j-1)])*110;
  }
  const map=new T.DataTexture(texels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  map.generateMipmaps=true;map.needsUpdate=true;
  return map;
}

export function pisteMaterial(piste,frost){
  const surface=new T.MeshStandardMaterial({map:piste,vertexColors:true,side:T.DoubleSide});
  surface.onBeforeCompile=shader=>{
    shader.uniforms.flakes={value:frost};
    shader.vertexShader='attribute vec2 horizon;varying vec2 exposureMap;varying vec3 fieldPos;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfieldPos=position;exposureMap=horizon;');
    shader.fragmentShader='uniform sampler2D flakes;varying vec2 exposureMap;varying vec3 fieldPos;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 run=fieldPos.xz+fieldPos.y*vec2(.18,-.46);
        vec4 wind=texture2D(flakes,run*vec2(.056,.037));
        vec4 cut=texture2D(flakes,mat2(.85,-.53,.53,.85)*run*.191);
        vec4 fine=texture2D(flakes,run*.729);
        // Stable world coordinates let long cuts cross 8x8 patch seams.
        // Project the vertical section of a half-pipe onto the same field.
        vec2 lane=mat2(.8,-.6,.6,.8)*run;
        vec4 strata=texture2D(flakes,lane*vec2(.143,.008));
        vec4 edgeCut=texture2D(flakes,(lane+vec2(.11*wind.b,.16*cut.b))*vec2(.61,.029));
        float rangeFade=1.-smoothstep(10.,64.,length(vViewPosition));
        float groove=rangeFade*(edgeCut.g-.5)*smoothstep(.29,.69,strata.b);
        float milk=smoothstep(.22,.69,min(diffuseColor.r,diffuseColor.g));
        float glaze=smoothstep(.47,.84,wind.b*.77+cut.b*.23);
        float frozen=smoothstep(.125,.4,diffuseColor.b-diffuseColor.r);
        float ice=clamp(glaze*.54+frozen*.92,0.,1.);
        // Fine seams between packed layers feather at grazing angles.
        float wave=strata.b+.13*(cut.b-.5)+.021*(fine.b-.5);
        float aa=clamp(fwidth(wave),.003,.077);
        float vein=(1.-smoothstep(.002,.015+aa,abs(wave-.532)))*(.014/(.014+aa))*rangeFade*frozen;
        float hardSnow=max(milk,frozen);
        float powder=milk*smoothstep(.48,.86,wind.b+.46*(cut.b-.5));
        // Replace low-frequency mottling in white tiles without washing
        // out coloured race lines, hazard arrows or the ice chute.
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.772,.829),milk*.65);
        diffuseColor.rgb*=.939+.125*cut.b+.088*(fine.a-.5)+.021*wind.b;
        diffuseColor.rgb*=mix(vec3(1.),vec3(.79,.91,.99),ice);
        // Keep the painted arrows intact. Break up the blue PS2 ice tiles
        // with layers of trapped air, glazed patches and snowboard scrapes.
        vec3 blueIce=mix(vec3(.048,.142,.291),vec3(.27,.536,.755),.47*wind.b+.53*cut.b);
        diffuseColor.rgb=mix(diffuseColor.rgb,blueIce,.49*frozen);
        diffuseColor.rgb+=vec3(.214,.326,.387)*vein;
        diffuseColor.rgb*=1.+hardSnow*(.21*(strata.b-.5)+.34*groove);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.925,.985),powder*.39);
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp(.897-.65*ice+.18*(strata.b-.5)+.11*(fine.b-.5)+.17*powder+.15*vein,.19,.97);
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 snowNormal=.23*(wind.rg-.5)+.28*(cut.rg-.5)+.46*(fine.rg-.5);
        snowNormal+=hardSnow*vec2(.8,-.6)*(.28*groove+.041*(strata.b-.5));
        vec3 grainNormal=mat3(viewMatrix)*vec3(snowNormal.x,.18*snowNormal.x-.46*snowNormal.y,snowNormal.y);
        normal=normalize(normal+grainNormal*(1.-ice*.53));
      `)
      .replace('#include <opaque_fragment>',`
        float transmission=smoothstep(.11,.91,exposureMap.x);
        float cavity=smoothstep(.13,.99,exposureMap.y);
        // Occluding distant ridges attenuate the warm lobe. Keep the
        // softer blue skylight visible where there is no direct sun.
        outgoingLight-=(1.-transmission)*.76*(reflectedLight.directDiffuse+reflectedLight.directSpecular);
        outgoingLight*=mix(vec3(.47,.56,.68),vec3(1.),cavity);
        float sunlit=transmission*smoothstep(.012,.22,dot(reflectedLight.directDiffuse,vec3(.26,.61,.13)));
        float subsurface=milk*(1.-sunlit);
        // Cold diffuse bounce and light scattered through the powder.
        outgoingLight*=mix(vec3(1.),vec3(.84,.94,1.08),subsurface);
        outgoingLight+=vec3(.008,.041,.086)*subsurface*cavity;
        vec3 eye=normalize(vViewPosition);
        float grazing=pow(1.-abs(dot(normal,eye)),3.);
        outgoingLight+=vec3(.051,.076,.095)*grazing*milk;
        float facets=texture2D(flakes,run*.112).a;
        float fire=pow(max(.0,dot(normal,eye)),.54)*sunlit*hardSnow;
        float crystals=smoothstep(.792,.97,facets)*smoothstep(.36,.74,cut.b);
        outgoingLight+=vec3(3.1,2.95,2.62)*fire*crystals*(1.-smoothstep(4.,21.,length(vViewPosition)));
        #include <opaque_fragment>
      `);
  };
  return surface;
}
