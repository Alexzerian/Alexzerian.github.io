import {accessReady, skinAccess, reliefAtlas, visibility, keyResponse} from './skin-light.js';
import {film,human} from './look.js';
export {accessReady};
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
  uniform vec4 expression;
  uniform sampler2D microSkin, irradianceField, facialDeltas;
  vec3 visibilityField;
  float skinWeight, throat, thicknessMask;
  vec3 tissueNormal, diffusion;
  float transmission, oilFilm, nearFace, sheenMask, wetLid;
  float region(vec2 offset,vec2 scale){
    vec2 d=offset/scale;
    return exp(-dot(d,d));
  }
`;

// Inverse thickness and local visibility are interpolated with the posed
// surface. The light directions remain in the street as a head turns.
export function tissueResponse(shader,hand=false){
  shader.vertexShader='attribute vec2 tissue; varying vec2 tissueFit;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\n tissueFit=tissue;');
  shader.fragmentShader='varying vec2 tissueFit;\n'+shader.fragmentShader
    .replace('#include <dithering_fragment>',`#include <dithering_fragment>
      // Encode local diffusion strength in the skin-only range of the
      // existing composite mask. The camera filter reads it directly.
      gl_FragColor.a=.374-.22*lightDepth;`)
    .replace('#include <opaque_fragment>',`
    float lightDepth=smoothstep(.033,${hand?'.251':'.55'},tissueFit.y)*${hand?'1.':'thicknessMask'};
    {
      vec3 N=${hand?'normal':'tissueNormal'}*mat3(viewMatrix);
      vec3 V=normalize(vViewPosition)*mat3(viewMatrix);
      float occlusion=tissueFit.x;
      vec3 warm=normalize(vec3(-.907,.46,-.58));
      vec3 cold=normalize(vec3(.91,.32,-.53));
      float grazing=1.-saturate(dot(V,N));
      float spread=pow2(saturate(.47-dot(N,warm)))*(.52+.48*saturate(-dot(V,warm)));
      float rim=pow2(saturate(.41-dot(N,cold)));
      // The deepest light is redder. Fall back to the existing diffuse
      // field at eye level, where the lids and fringe move independently.
      float cover=occlusion*${hand?'1.':'(1.-skinWeight*(.37+.49*wetLid))'};
      outgoingLight*=1.-vec3(.57,.725,.785)*cover;
      vec3 glow=vec3(.313,.082,.046)*spread+vec3(.128,.038,.075)*rim;
      outgoingLight+=glow*(.18+.82*grazing)*lightDepth*(1.-.91*occlusion);
    }
    #include <opaque_fragment>`);
}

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
  ${visibility}
  fringeShadow
  // Under the lower jaw, bring the ambient colour and surface grain down
  // into the neck. Keep the shirt, arms and back of the head unaffected.
  throat=smoothstep(neckHigh,neckLow,-sampleSite.y)
    *(1.-smoothstep(neckEnd,neckEnd+26.,-sampleSite.y))
    *smoothstep(-93.,-58.,sampleSite.z)*(1.-smoothstep(-39.,-9.,sampleSite.z))
    *(1.-smoothstep(48.,78.,side.x));
  headMask=max(headMask,throat*.74);
  skinWeight=max(skinWeight,throat*.70);
  float nose=region(side-vec2(0.,-28.),vec2(17.,21.))*plane;
  float cheek=region(side-vec2(40.,-32.),vec2(25.,17.))*plane;
  float forehead=region(side-vec2(0.,37.),vec2(36.,19.))*plane;
  float lid=region(side-vec2(32.,-1.),vec2(22.,10.))*plane;
  float lipFilm=region(side-vec2(0.,-lipLevel),vec2(20.,6.7))*plane;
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
  // A precomputed low-frequency height field in mm plus smile and brow
  // deltas in G and B. Derivatives follow the deformed mesh automatically.
  vec2 registration=(sampleSite.xy+vec2(80.,104.))/vec2(160.,176.);
  vec3 folds=(texture2D(facialDeltas,registration).rgb*(255./127.)-128./127.)*vec3(.635,.526,.208);
  float browPose=(expression.y+sign(sampleSite.x)*expression.z);
  float smilePose=expression.x;
  float area=plane*smoothstep(-33.,-9.,sampleSite.z)*(1.-smoothstep(54.,68.,side.x));
  float muscle=dot(folds,vec3(.85,smilePose,1.21*browPose))*area;
  float baseFold=muscle+lidHeight;
  #ifdef COMPANION
    // The lower lid is rounded into the cheek rather than engraved in
    // it. Keep the moving waterline but soften the second, dry crease.
    baseFold-=.60*lidHeight+.41*muscle*lid;
  #endif
  #ifdef ILLUSTRATED
    baseFold*=.61;
  #endif
  vec2 tension=vec2(dFdx(baseFold),dFdy(baseFold));
  float lipY=sampleSite.y+lipLevel;
  float lipEdge=region(vec2(side.x,lipY+3.3),vec2(16.,2.8))*plane;
  vec2 sculpted=vec2(dFdx(lipHeight),dFdy(lipHeight));
  if(nearFace>.001){
    vec4 grain=textureGrad(microSkin,skinUV,gx,gy)*2.-1.;
    vec4 middle=textureGrad(microSkin,skinUV.yx*.42,gx.yx*.42,gy.yx*.42)*2.-1.;
    float mottling=textureGrad(microSkin,skinUV*.157+.34,gx*.157,gy*.157).a*2.-1.;
    float amount=nearFace*(1.01+.37*nose+.23*cheek-.14*lid-.48*lipFilm);
    #ifdef LIFE
      amount*=1.27;
    #endif
    #ifdef ILLUSTRATED
      amount*=.62;
    #endif
    vec3 du=cross(dy,normal),dv=cross(normal,dx);
    vec2 pores=.0033*grain.rg+.0026*middle.gr;
    vec2 slope=vec2(dot(pores,gx),dot(pores,gy))+.001*sculpted;
    float det=dot(dx,du);
    float scale=sign(det)/max(1.e-12,abs(det));
    vec3 gradient=scale*(slope.x*du+slope.y*dv);
    vec3 change=scale*.001*(tension.x*du+tension.y*dv)*nearFace;
    broad=normalize(broad-change*.92);
    normal=normalize(normal-amount*gradient-change);
    float cavity=max(0.,-muscle);
    float saturation=(.66+.34*cheek)*(.82+.18*smilePose);
    diffuseColor.rgb*=1.+nearFace*(vec3(.125,.143,.179)*muscle
        -vec3(.14,.27,.29)*cavity+vec3(.014,-.056,-.041)*cheek*smilePose*saturation);
    roughnessFactor+=nearFace*(.062*cavity-.051*smilePose*cheek);
    float speckle=.19*grain.b+.066*grain.a+.157*middle.b+.078*middle.a;
    float flush=.91*mottling+.58*middle.a;
    float island=smoothstep(.095,.43,mottling*.67+middle.a*.58+.44*grain.b);
    float spot=island*(.24+.76*cheek)*(1.-lid)*(.66+.34*temple);
    diffuseColor.rgb*=1.+amount*(1.19*speckle+vec3(.079,-.044,-.102)*flush
                             -vec3(.094,.18,.24)*spot);
    diffuseColor.rgb*=1.+lipFilm*(.044*furrow+.026*grain.b)*(1.-smoothstep(.21,.6,footprint));
    roughnessFactor+=amount*(.129*grain.a-.068*grain.b+.086*middle.a-.079*middle.b+.092*mottling);
    varnish=clamp(.61-.82*middle.a+.4*grain.b+.21*grain.a-.29*mottling,.07,1.21);
  }
  // Low-frequency colour zones stay visible at portrait distance. The
  // mantle is cooler under the eyes and redder on the cheeks and nose.
  float socket=region(side-vec2(eyeCenter,2.),vec2(21.,13.))*plane;
  float hairline=smoothstep(38.,83.,side.y+pow2(side.x/12.))*plane;
  float under=region(side-vec2(eyeCenter,-10.5),vec2(19.,5.7))*plane;
  float alar=region(side-vec2(15.,-39.),vec2(5.,7.))*plane;
  float jaw=region(side-vec2(0.,-92.),vec2(72.,28.))*plane;
  float philtrumShade=region(side-vec2(0.,-51.),vec2(8.,6.))*plane;
  vec3 warm=vec3(.031,-.077,-.061)*(cheek+.51*nose+.17*lid);
  vec3 shadow=vec3(-.027,-.135,-.079)*under+vec3(.104,.164,.156)*alar;
  float occlusion=.057*socket+.038*localFold+.124*temple+.079*jaw+.267*hairline+.16*philtrumShade;
  // Warm rolling cheek plane beside the nose. Keep the lower lid
  // separate from the occlusion under the brow and hair.
  float malar=region(side-vec2(34.,-18.),vec2(21.,7.3))*plane;
  float browShadow=region(side-vec2(eyeCenter,8.),vec2(19.,6.))*plane;
  occlusion+=.124*browShadow-.073*malar;
  #ifdef COMPANION
    occlusion-=.076*browShadow+.067*under+.058*lid;
    shadow*=.61;
    warm*=.72;
  #endif
  oil+=.133*malar;
  diffuseColor.rgb*=1.+warm-shadow-occlusion;
  diffuseColor.rgb*=1.-vec3(.05,.15,.114)*wetLid;
  roughnessFactor=clamp(roughnessFactor-.061*oil+.036*temple-.065*wetLid,.285,.79);
  float thin=earMask;
  float tissue=.70+.32*saturate(10.*bend)+.32*thin+.12*cheek;
  // Openings in the mesh are backed by eyes and teeth. They should
  // diffuse light locally without transmitting the light behind the head.
  float faceCore=headMask*plane*(1.-smoothstep(48.,72.,side.x));
  thicknessMask=1.-faceCore*(.97-.51*nose*(1.-min(1.,2.*lid))-.11*cheek);
  float tissueDepth=smoothstep(.08,.67,tissueFit.y)*thicknessMask;
  diffusion=vec3(.456,.226,.139)*tissue+vec3(.232,.047,.018)*tissueDepth;
  transmission=.023+.48*thin+.142*nose+.106*lid+.35*tissueDepth;
  tissueNormal=normalize(broad);
  oilFilm=.083+.49*oil+.24*wetLid+.28*lipEdge;
  sheenMask=nearFace*varnish*(.053+.174*oil+.135*lipFilm+.293*lipEdge+.41*wetLid);
  }
  #include <lights_physical_fragment>
`;

// Project the leading lock towards the shop window in the moving head
// frame. Its penumbra widens with the gap between the lock and the face.
const fringe=`
  if(plane>.01 && p.y>581. && p.y<756. && hairToLight.z>.03){
    float gap=max(0.,153.-p.z);
    vec2 site=p.xy+hairToLight.xy*(gap/max(.27,hairToLight.z));
    float h=site.y-698.;
    float fall=.52*(1.-smoothstep(570.,735.,site.y));
    float line=${film?'6.1':'1.8'}+h*(.242-.0031*h)+fall*forelock.x;
    ${human?'line-=41.*(1.-smoothstep(666.,761.,site.y));':''}
    float width=mix(.6,12.3,smoothstep(625.,710.,site.y));
    float blur=2.3+.49*gap;
    float shade=1.-smoothstep(max(0.,width-.67*blur),width+blur,abs(site.x-line));
    shade*=smoothstep(617.,657.,site.y)*(1.-smoothstep(715.,772.,site.y));
    shade*=smoothstep(.03,.42,hairToLight.z)*(1.-smoothstep(18.,63.,gap));
    visibilityField.xy*=1.-vec2(.071,.249)*shade;
  }
`;

export function skinLayers(shader,alex,expression){
  if(!alex)shader.fragmentShader='#define COMPANION\n'+(human?'#define LIFE\n':film?'#define ILLUSTRATED\n':'')+shader.fragmentShader;
  shader.uniforms.expression={value:expression};
  shader.uniforms.irradianceField={value:skinAccess(alex)};
  shader.uniforms.facialDeltas={value:reliefAtlas(alex)};
  shader.uniforms.microSkin={value:skinTile()};
  const site=alex?'restPoint':'(p-vec3(0.,673.,106.))';
  // In the bind pose the fingers are far from the centre. Keep the
  // strong ear transmission off the elbows and taper it in at the hand.
  const thin=alex?'smoothstep(70.,82.,abs(restPoint.x))':human?
      'max(smoothstep(62.,75.,abs(p.x))*smoothstep(612.,650.,p.y),.64*smoothstep(552.,687.,abs(p.x)))':
      'max(smoothstep(62.,75.,abs(p.x))*smoothstep(612.,650.,p.y),smoothstep(429.,527.,abs(p.x)))';
  const line=alex?'(-.797+eyeU*(1.41+.599*eyeU))*eyeU':'(.47+eyeU*(3.1+.27*eyeU))*eyeU';
  const shape=detail.replaceAll('eyeCenter',alex?'33.':'29.5').replace('baseLevel',alex?'5.31':'4.65')
    .replace('neckHigh',alex?'112.':'89.').replace('neckLow',alex?'137.':'112.')
    .replaceAll('neckEnd',alex?'186.':'140.')
    .replace('fringeShadow',alex?'':fringe)
    .replace('eyeSlope',line).replace('skinSite',site).replace('earMask',thin).replaceAll('lipLevel',alex?'66.7':'60.1');
  shader.fragmentShader=declarations+shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',lighting)
    .replace('#include <lights_physical_fragment>',shape)
    .replace('#include <opaque_fragment>',`
      ${keyResponse}
      #include <opaque_fragment>`);
  if(human&&!alex){
    // The narrow street lamp casts a hard stripe down the arm. Approximate
    // fill from the broad shop window in that shadow, retaining the baked
    // contact beneath the sleeve opening and inside the elbow.
    const lights=T.ShaderChunk.lights_fragment_begin.replace('spotLightShadow.shadowIntensity,',
      'spotLightShadow.shadowIntensity * (1. - .74 * armFill),');
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',`
      float armFill=smoothstep(105.,191.,abs(p.x))*(1.-smoothstep(540.,650.,abs(p.x)))
          *smoothstep(362.,415.,p.y);
      ${lights}`);
  }
  tissueResponse(shader);
}
