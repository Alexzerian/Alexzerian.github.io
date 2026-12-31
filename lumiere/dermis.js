import * as T from 'three';

// A small shared, periodic detail map (no extra network request). Red and
// green carry slopes, blue is pore relief and alpha is pigment variation.
// Box filtering the slopes as well as the colour prevents crawling highlights.
let tile;
function skinTile(){
  if(tile)return tile;
  let seed=831;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const size=256,mask=size-1,index=(x,y)=>(x&mask)+((y&mask)<<8);
  const heights=new Float32Array(size*size),tint=heights.slice();
  const data=new Uint8Array(heights.length*4);
  for(let n=0;n<2240;n++){
    const patch=n<350;
    const cx=random()*size,cy=random()*size;
    const span=patch?2.2+10*random():.48+1.12*random()**2;
    const stretch=.71+.65*random();
    const depth=patch?(random()-.5)*.86:.37+.63*random();
    const radius=Math.ceil(span*2.1);
    for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
      const x=Math.floor(cx)+i,y=Math.floor(cy)+j;
      const u=(x-cx)/span,v=(y-cy)/span*stretch;
      const d=u*u+v*v;
      if(d>4.)continue;
      if(patch)tint[index(x,y)]+=depth*Math.exp(-d);
      else heights[index(x,y)]+=depth*(d*1.64-1)*Math.exp(-1.65*d);
    }
  }
  const pack=v=>Math.round(T.MathUtils.clamp(.5+.5*v,0,1)*255);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=index(x,y);
    data[k*4]=pack(heights[index(x+1,y)]-heights[index(x-1,y)]);
    data[k*4+1]=pack(heights[index(x,y+1)]-heights[index(x,y-1)]);
    data[k*4+2]=pack(heights[k]+.18*(random()-.5));
    data[k*4+3]=pack(tint[k]);
  }
  tile=new T.DataTexture(data,size,size);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.minFilter=T.LinearMipmapLinearFilter;
  tile.magFilter=T.LinearFilter;
  tile.generateMipmaps=tile.needsUpdate=true;
  return tile;
}

const declarations=`
  uniform sampler2D microSkin;
  vec3 tissueNormal, diffusion;
  float transmission, oilFilm, nearFace, sheenMask, wetLid;
  float region(vec2 offset,vec2 scale){
    vec2 d=offset/scale;
    return exp(-dot(d,d));
  }
`;

// Integrate a softened terminator separately for each colour. Light can
// scatter further through thin tissue. Separate pore and tissue normals
// let specular highlights stay sharp while the colour rolls into shadow.
const lighting=T.ShaderChunk.lights_physical_pars_fragment
  .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
    float nl=dot(tissueNormal,directLight.direction);
    vec3 soft=.5*(nl+sqrt(nl*nl+diffusion*diffusion));
    soft*=1.-.21*diffusion*diffusion;
    vec3 scatter=mix(vec3(dotNL),soft,.96);
    // Keep red transport at the transition into shade. Stop wrapping at
    // hard occlusions and retain a narrow, colourless surface highlight.
    float terminator=exp2(-5.5*nl*nl)*nearFace;
    scatter*=1.+vec3(.13,-.09,-.092)*terminator;
    float back=saturate(dot(geometryViewDir,-directLight.direction)-.22);
    float blood=back*back*transmission*saturate(.32-nl);
    scatter+=vec3(1.12,.187,.056)*blood;
    reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor)*scatter;
  `)
  .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`
    vec3 sheen=BRDF_GGX(directLight.direction,geometryViewDir,geometryNormal,material);
    vec3 h=normalize(geometryViewDir+directLight.direction+vec3(.00001));
    float spread=exp2(-22.*(1.-saturate(dot(tissueNormal,h))));
    float clear=exp2(-350.*(1.-saturate(dot(geometryNormal,h))));
    float fresnel=.4+.6*pow2(1.-saturate(dot(geometryViewDir,h)));
    reflectedLight.directSpecular+=irradiance*(sheen*(.46+.71*oilFilm)
      +vec3(.0121*spread+fresnel*clear*sheenMask));
  `);

const detail=`
  {
  vec3 sampleSite=skinSite;
  vec2 side=vec2(abs(sampleSite.x),sampleSite.y);
  vec3 px=dFdx(sampleSite),py=dFdy(sampleSite);
  float footprint=max(length(px),length(py));
  float plane=smoothstep(-26.,8.,sampleSite.z);
  float headMask=smoothstep(-152.,-95.,sampleSite.y);
  float nose=region(side-vec2(0.,-28.),vec2(17.,21.))*plane;
  float cheek=region(side-vec2(40.,-32.),vec2(25.,17.))*plane;
  float forehead=region(side-vec2(0.,37.),vec2(36.,19.))*plane;
  float lid=region(side-vec2(32.,-1.),vec2(22.,10.))*plane;
  float lipFilm=region(side-vec2(0.,-64.),vec2(20.,6.7))*plane;
  float temple=region(side-vec2(58.,1.),vec2(20.,40.))*plane;
  float eyeU=(side.x-eyeCenter)/12.2;
  float eyeEdge=plane*(1.-smoothstep(.84,1.19,abs(eyeU)));
  float eyeBase=side.y+baseLevel-eyeSlope;
  float eyeFold=eyeBase+3.06-.5*eyeU*eyeU+.14*sin(.75*sampleSite.x);
  float moistEdge=exp(-3.7*eyeBase*eyeBase)*eyeEdge;
  wetLid=moistEdge;
  float oil=saturate(.93*nose+.47*forehead+.27*cheek+.92*lipFilm+.22*lid);
  nearFace=(1.-smoothstep(.48,1.64,footprint))*headMask;
  vec3 smoothN=normalize(nonPerturbedNormal);
  float bend=(length(dFdx(smoothN))+length(dFdy(smoothN)))/max(.01,length(px)+length(py));
  vec3 broad=mix(smoothN,normal,.23);
  vec2 skinUV=sampleSite.xy+vec2(-.81*smoothstep(32.,72.,abs(sampleSite.x))*sign(sampleSite.x),.26)*sampleSite.z;
  skinUV+=.31*sin(skinUV.yx*.73)+.18*sin(.51*sampleSite.zy);
  skinUV*=1./15.68;
  vec2 gx=dFdx(skinUV),gy=dFdy(skinUV);
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  float varnish=.24;
  // A soft lower-lid fold and a broken tear line. Derivatives are taken
  // before the distance branch to avoid undefined neighbouring samples.
  float lipLine=sampleSite.x+.28*sin(.97*sampleSite.y+.55*sampleSite.x)
               +.19*sin(1.31*sampleSite.x-.18*sampleSite.y);
  float furrow=sin(6.11*lipLine)+.61*sin(10.42*lipLine+1.34);
  float lipHeight=.023*furrow*lipFilm*(1.-smoothstep(.16,.55,footprint));
  float localFold=exp(-eyeFold*eyeFold*1.4)*eyeEdge;
  float lidHeight=.093*moistEdge-.081*localFold;
  vec2 sculpted=vec2(dFdx(lidHeight+lipHeight),dFdy(lidHeight+lipHeight));
  if(nearFace>.001){
    vec4 grain=textureGrad(microSkin,skinUV,gx,gy)*2.-1.;
    vec4 middle=textureGrad(microSkin,skinUV.yx*.42,gx.yx*.42,gy.yx*.42)*2.-1.;
    float mottling=textureGrad(microSkin,skinUV*.157+.34,gx*.157,gy*.157).a*2.-1.;
    float amount=nearFace*(.88+.32*nose+.15*cheek-.09*lid-.45*lipFilm);
    vec3 du=cross(dy,normal),dv=cross(normal,dx);
    vec2 pores=.00434*grain.rg+.00241*middle.gr;
    vec2 slope=vec2(dot(pores,gx),dot(pores,gy))+.001*sculpted;
    float det=dot(dx,du);
    vec3 gradient=sign(det)*(slope.x*du+slope.y*dv);
    normal=normalize(normal-amount*gradient/max(1.e-12,abs(det)));
    float speckle=.203*grain.b+.064*grain.a+.147*middle.b+.072*middle.a;
    float flush=.73*mottling+.46*middle.a;
    diffuseColor.rgb*=1.+amount*(speckle+vec3(.053,-.039,-.062)*flush);
    diffuseColor.rgb*=1.+lipFilm*(.071*furrow+.026*grain.b)*(1.-smoothstep(.21,.6,footprint));
    roughnessFactor+=amount*(.104*grain.a-.061*grain.b+.071*middle.a-.065*middle.b);
    varnish=clamp(.61-.68*middle.a+.32*grain.b+.17*grain.a,.08,1.18);
  }
  // Low-frequency colour zones stay visible at portrait distance. The
  // mantle is cooler under the eyes and redder on the cheeks and nose.
  float socket=region(side-vec2(eyeCenter,2.),vec2(21.,13.))*plane;
  float hairline=smoothstep(38.,83.,side.y+pow2(side.x/12.))*plane;
  float under=region(side-vec2(eyeCenter,-10.5),vec2(19.,5.7))*plane;
  float alar=region(side-vec2(15.,-39.),vec2(5.,7.))*plane;
  float jaw=region(side-vec2(0.,-92.),vec2(72.,28.))*plane;
  float philtrumShade=region(side-vec2(0.,-51.),vec2(8.,6.))*plane;
  vec3 warm=vec3(.019,-.092,-.079)*(cheek+.64*nose+.29*lid);
  vec3 shadow=vec3(.116,.083,.043)*under+vec3(.07,.132,.109)*alar;
  float occlusion=.18*socket+.054*localFold+.19*temple+.089*jaw+.235*hairline+.127*philtrumShade;
  diffuseColor.rgb*=1.+warm-shadow-occlusion;
  diffuseColor.rgb*=1.-vec3(.05,.15,.114)*wetLid;
  roughnessFactor=clamp(roughnessFactor-.061*oil+.036*temple-.065*wetLid,.285,.79);
  float thin=earMask;
  float tissue=.70+.32*saturate(10.*bend)+.32*thin+.12*cheek;
  diffusion=vec3(.525,.272,.156)*tissue;
  transmission=.023+.701*thin+.153*nose+.128*lid;
  tissueNormal=normalize(broad);
  oilFilm=.083+.473*oil+.24*wetLid;
  sheenMask=nearFace*varnish*(.041+.166*oil+.178*lipFilm+.25*wetLid);
  }
  #include <lights_physical_fragment>
`;

export function skinLayers(shader,alex){
  shader.uniforms.microSkin={value:skinTile()};
  const site=alex?'restPoint':'(p-vec3(0.,673.,106.))';
  const thin=alex?'smoothstep(70.,82.,abs(restPoint.x))':
    'max(smoothstep(62.,75.,abs(p.x))*smoothstep(612.,650.,p.y),smoothstep(429.,527.,abs(p.x)))';
  const line=alex?'(-.797+eyeU*(1.41+.599*eyeU))*eyeU':'(.47+eyeU*(3.1+.27*eyeU))*eyeU';
  const shape=detail.replaceAll('eyeCenter',alex?'33.':'29.5').replace('baseLevel',alex?'5.31':'4.65')
    .replace('eyeSlope',line).replace('skinSite',site).replace('earMask',thin);
  if(alex)shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>',
    '#include <dithering_fragment>\n gl_FragColor.a=.334;');
  shader.fragmentShader=declarations+shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',lighting)
    .replace('#include <lights_physical_fragment>',shape)
    .replace('#include <opaque_fragment>',`
      float fuzz=pow2(1.-saturate(dot(tissueNormal,normalize(vViewPosition))));
      outgoingLight+=vec3(.077,.042,.033)*nearFace*fuzz*saturate(1.19-2.23*oilFilm);
      #include <opaque_fragment>`);
}
