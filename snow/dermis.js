import * as T from 'three';

// Repeatable, mipmapped relief in rest coordinates. RG stores two slopes,
// B stores local roughness and A carries slower variation in pigmentation.
// Generated once, shared by every rider. No extra texture downloads.
let pores;
function poreTile(){
  if(pores)return pores;
  const size=128,mask=size-1,bytes=new Uint8Array(size*size*4);
  let seed=3617;
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  // Shallow dimples with a raised rim. Differentiate the filtered height
  // field to keep adjacent slopes correlated under a moving key light.
  const relief=Float32Array.from({length:size*size},()=>.27*(noise()-.5));
  const index=(x,y)=>(x&mask)+size*(y&mask);
  for(let k=0;k<1510;k++){
    const x=noise()*size,y=noise()*size,depth=.27+noise()*.51,scale=.65+noise()*.95;
    for(let j=(y|0)-2;j<=(y|0)+2;j++)for(let i=(x|0)-2;i<=(x|0)+2;i++){
      const d=((x-i)**2+1.29*(y-j)**2)*scale;
      relief[index(i,j)]+=depth*(1.45*d-1.)*Math.exp(-1.53*d);
    }
  }
  const read=(x,y)=>relief[index(x,y)];
  const pack=x=>Math.round(255*T.MathUtils.clamp(x,0,1));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const j=4*(y*size+x);
    bytes[j]=pack(.5+.69*(read(x-1,y)-read(x+1,y)));
    bytes[j+1]=pack(.5+.69*(read(x,y-1)-read(x,y+1)));
    bytes[j+2]=pack(.53+.83*read(x,y));
    bytes[j+3]=pack(.54+.58*read(x,y)+.23*(read(x,y+1)+read(x+1,y)));
  }
  pores=new T.DataTexture(bytes,size,size);
  pores.wrapS=pores.wrapT=T.RepeatWrapping;
  pores.magFilter=T.LinearFilter;pores.minFilter=T.LinearMipmapLinearFilter;
  pores.generateMipmaps=true;pores.needsUpdate=true;
  return pores;
}

// Diffuse wrap uses the actual shadowed light direction and colour.
// Longer-wavelength light scatters farther into the shadow. Thin tissue
// also passes some light through when the source sits behind the head.
const lambert='reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
const diffusion=T.ShaderChunk.lights_physical_pars_fragment.replace(lambert,`
  float d=dot(geometryNormal,directLight.direction);
  vec3 width=vec3(.395,.177,.105);
  vec3 wrapped=max(vec3(d)+width,0.)/((1.+width)*(1.+width));
  vec3 energy=mix(vec3(dotNL),wrapped,skinDiffusion);
  float behind=max(0.,-dot(geometryViewDir,directLight.direction));
  energy+=vec3(.327,.065,.028)*skinTransmission*behind*behind*max(0.,-d);
  reflectedLight.directDiffuse+=energy*directLight.color*BRDF_Lambert(material.diffuseColor);
`);

export function skinResponse(shader,centerY){
  shader.uniforms.detailTile={value:poreTile()};
  shader.uniforms.lipHeight={value:centerY};
  shader.vertexShader='varying vec3 restMm; varying vec3 templeUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nrestMm=position*1000.;templeUp=normalMatrix[1];');
  shader.fragmentShader=`varying vec3 restMm; varying vec3 templeUp;
    uniform sampler2D detailTile;
    uniform float lipHeight;
    float skinDiffusion;
    float skinTransmission;
  `+shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',diffusion)
    .replace('#include <metalnessmap_fragment>',`
      #include <metalnessmap_fragment>
      float skinZone=1.-step(.5,max(aperture.w,inside.y));
      float cheekX=abs(restMm.x);
      float frontZone=smoothstep(42.,78.,-restMm.z);
      float lip=(1.-smoothstep(4.,10.,abs(restMm.y-lipHeight)))*
        (1.-smoothstep(17.,31.,cheekX))*frontZone;
      float nose=(1.-smoothstep(6.,17.,cheekX))*
        (1.-smoothstep(9.,23.,abs(restMm.y-81.)))*frontZone;
      float ear=smoothstep(70.,83.,cheekX)*(1.-smoothstep(13.,40.,abs(restMm.z)));
      float brow=smoothstep(106.,139.,restMm.y)*(1.-smoothstep(12.,49.,cheekX))*frontZone;
      vec2 tissue=vec2(restMm.x*(1.44+.0061*restMm.z),restMm.y+.211*restMm.z);
      vec4 pore=texture2D(detailTile,tissue*.0245)-.5;
      vec4 tone=texture2D(detailTile,tissue*.00532+vec2(.71,.53))-.5;
      // Lip creases run from the wet line towards the border, following
      // the rest mesh through both speech and open-mouth expressions.
      vec2 lipUv=vec2(tissue.x+.032*restMm.x*abs(restMm.y-lipHeight),restMm.y*.264);
      vec4 ridge=texture2D(detailTile,lipUv*.018)-.5;
      float cheekFlush=frontZone*smoothstep(17.,37.,cheekX)*
        (1.-smoothstep(9.,32.,abs(restMm.y-75.)));
      pore=mix(pore,ridge,lip*.89);
      float oil=clamp(.81*lip+.57*nose+.24*brow,0.,1.);
      skinDiffusion=skinZone*(.66+.17*ear);
      skinTransmission=skinZone*(ear+.36*nose+.16*lip);
      diffuseColor.rgb*=1.+skinZone*(.173*pore.b+.105*tone.a+
        vec3(.111,.023,.017)*tone.b+vec3(.037,-.043,-.044)*cheekFlush);
      float contour=.547-.218*oil+.29*pore.b+.114*tone.a;
      roughnessFactor=mix(roughnessFactor,clamp(contour,.29,.71),skinZone);
      if(inside.y>2.5)roughnessFactor=inside.y<4.5?.365:.491;
    `)
    .replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec2 slope=.227*pore.rg+.081*tone.rg;
      vec3 horizontal=cross(normal,normalize(templeUp));
      vec3 vertical=cross(horizontal,normal);
      normal=normalize(normal+skinZone*(slope.x*horizontal+slope.y*vertical)*(1.-.29*lip));
    `);
}
