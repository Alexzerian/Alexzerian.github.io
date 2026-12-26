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

// Rest-space portrait detail. Each design follows the rider's head and
// helmet sheets. The grain, freckles and individual strokes are generated
// once and stay on the surface through jaw, brow and eyelid animation.
const accents=[];
// Measured brow line from the portrait landmarks, in millimetres.
// Each fit uses a separate inner end, arch and temple height.
const arches=[
  [137,141,135,.89,'#a4521d'],[126,130,125,.57,'#754328'],
  [134,140,132,.55,'#7e4a20'],[131,138,133,.71,'#211313'],
  [134,138,132,.97,'#734529'],[131,136,132,.78,'#976330'],
  [131,139,132,.65,'#160e15'],[130,134,130,.76,'#201317'],
  [133,135,128,.71,'#36231e'],[131,137,130,.58,'#502b25'],
  [130,137,133,1.14,'#221614'],[131,136,132,.85,'#69422c']
];
function markings(id){
  if(accents[id])return accents[id];
  let seed=524187+id;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=256;
  const c=canvas.getContext('2d');
  c.setTransform(1.6,0,0,-1.6,160,270);
  c.lineCap='round';
  const stroke=(x,y,u,v,w,color,alpha)=>{
    c.strokeStyle=color;c.globalAlpha=alpha;c.lineWidth=w;
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  };
  for(const s of [-1,1]){
    const [start,top,end,weight,brow]=arches[id];
    const span=id===4?48:id===8||id===0?36:39;
    for(let j=0;j<183;j++){
      const t=rand(),x=12+t*span;
      const height=top-(top-(t<.63?start:end))*((t-.63)/(t<.63?.63:.37))**2
        +(id===10?-s*2.2:0);
      const curl=1.-t;
      const y=height+(rand()-.5)*6.7*weight*Math.sqrt(curl);
      stroke(s*x,y,s*(x+2.9+rand()*3.7),y+3.96*curl-1.87*t,.31+rand()*.46,brow,.14+rand()*.33);
    }
    // The original freckle clusters fan from the nose to the temples.
    const count=id===0?85:id===8?135:id===1?29:id===11?42:0;
    for(let j=0;j<count;j++){
      const x=rand()*56,y=(id===0?99:90)-((rand()+rand()+rand())-1.2)*15-.07*x;
      const width=.55+1.36*rand()**3;
      stroke(s*x,y,s*(x+rand()*.71),y+rand()*.56,width,'#6d301d',.2+.47*rand());
    }
    if(id===6){
      // Zoe's paired diagonal cheek marks and centre stripe. Dry pigment
      // breaks up at the ends as on the half-face source texture.
      for(let k=0;k<107;k++){
        const y=(rand()-.5)*9.1;
        stroke(s*(24+rand()*3),91+y+.7*rand(),s*(49+rand()*5),81+y+.65*rand(),
          .8+rand()*.9,k%3?'#901721':'#c32220',.30);
      }
      if(s===1)for(let k=0;k<76;k++){
        const x=(rand()-.5)*12;
        stroke(x,139+.42*x+rand()*5,x+1,165+rand()*4,1.3,k%3?'#ae1516':'#c1271d',.46);
      }
    }
    if(id===0||id===7||id===10){
      const copper=id===0,tint=copper?'#993917':id===7?'#1c1616':'#1b1311';
      // Lay down a continuous tapered base, then comb a broken edge
      // up into the hairline. The outer strokes follow the temples.
      for(let j=0;j<35;j++){
        const x=69+j*.405;
        stroke(s*x,146,s*(x-(copper?4:10)),copper?81:83,1.8,tint,.21);
      }
      for(let k=0;k<1070;k++){
        const a=rand(),t=rand(),x=68+a*16;
        const y=146-t*(copper?74:70)-rand()*2;
        const edge=x-(copper?4*t:13*t**2);
        const dye=k%4===0?(copper?'#592111':'#332523'):k%3? tint :copper?'#c35e20':'#502e23';
        stroke(s*edge,y,s*(edge-1.23*t+rand()*.7),y-2-rand()*5.2,.28+rand()*.72,dye,(.29+.43*rand())*(1-t**12));
      }
    }
  }
  const map=accents[id]=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  return map;
}

// Linear colour multipliers for the lip, plus natural skin through the chin.
const tint=[
  [1.01,.91,.88],[.94,.69,.72],[.86,.74,.88],[.68,.55,.77],
  [.96,.94,.93],[1.,.88,.84],[1.04,.64,.52],[.87,.85,.86],
  [.92,.95,.95],[1.1,.69,.75],[.95,.8,.73],[1,.83,.76]
];
export function skinResponse(shader,centerY,id){
  shader.uniforms.signatureMap={value:markings(id)};
  shader.uniforms.lipTint={value:new T.Vector3(...tint[id])};
  shader.uniforms.stubble={value:new T.Vector3(id===4?1:id===10?.78:id===7?.42:id===5?.19:id===11?.27:.0,
    id===5?1:id===4?.51:0,id===0?1:id===7?.93:0)};
  shader.uniforms.detailTile={value:poreTile()};
  shader.uniforms.lipHeight={value:centerY};
  shader.vertexShader='varying vec3 restMm; varying vec3 templeUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nrestMm=position*1000.;templeUp=normalMatrix[1];');
  shader.fragmentShader=`varying vec3 restMm; varying vec3 templeUp;
    uniform sampler2D detailTile;
    uniform sampler2D signatureMap;
    uniform vec3 lipTint;
    uniform vec3 stubble;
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
      // Continue the cheek onto the temple while unwrapping the sides
      // enough to hold the sideburns. Avoid painting into eye sockets.
      float projectU=restMm.x+sign(restMm.x)*max(0.,restMm.z+47.)*.34;
      vec4 marks=texture2D(signatureMap,vec2(.5+projectU/200.,(restMm.y-8.75)/160.));
      float surface=skinZone*(1.-smoothstep(-25.,-10.,restMm.z))*(1.-step(.5,-aperture.w));
      float hairRoot=1.-smoothstep(1.,26.,restMm.y-lipHeight-.002*cheekX*cheekX);
      float beard=stubble.x*surface*hairRoot*(1.-lip);
      float dense=smoothstep(.018,.24,.085+tone.r+.54*pore.r);
      float sidePlane=smoothstep(19.,51.,cheekX);
      float whisker=1.-smoothstep(5.,14.,abs(restMm.y-lipHeight-10.));
      float moustache=surface*whisker*stubble.y*(1.-lip)*(1.-smoothstep(32.,55.,cheekX));
      float pigment=1.-smoothstep(.044,.33,diffuseColor.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.27,1.38,.89)+vec3(.077,.045,.012),moustache*pigment);
      diffuseColor.rgb*=mix(vec3(1.),lipTint,skinZone*lip);
      diffuseColor.rgb*=1.-beard*(.139+.276*dense)*(.54+.46*sidePlane);
      float tuft=smoothstep(68.,83.,projectU*sign(restMm.x))*stubble.z;
      float baseHair=tuft*smoothstep(76.,90.,restMm.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,marks.rgb,surface*marks.a*(1.-.16*baseHair));
      float underJaw=skinZone*(1.-smoothstep(2.,31.,restMm.y))*smoothstep(-87.,-43.,restMm.z);
      diffuseColor.rgb*=1.-.17*underJaw;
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
