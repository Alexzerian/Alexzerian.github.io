import * as T from 'three';
import {stroma,vessels} from './stroma.js';
import {film,human,eyeAxis,upperTravel,lowerTravel} from './look.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Centre of the reflected source in world space and its brightness response.
// The default is the shop window. A studio rig can move it with the key.
export const portraitKey=new T.Vector4(-.216,.313,1.,0.);

// Local distances are millimetres. Both eyes share one opaque draw, with the
// iris evaluated behind the clear surface instead of a second transparent shell.
export function eyeOptics(head,envMap,lids=null){
  const green=!!lids;
  const right=stroma(green,true),left=stroma(green,false);
  const motion=new T.Vector4(); // gaze x, gaze y, smile, blink
  const pair=[-1,1].map(side=>{
    // Only the front hemisphere can show through the eyelids.
    const ball=new T.SphereGeometry(1,42,36,0,Math.PI);
    return green ? ball.scale(16.6,14.8,14.25).translate(eyeAxis*side,.38,0) :
                   ball.scale(15.86,13,14.25).translate(31.73*side,-.12,1.14);
  });
  const material=new T.MeshStandardMaterial({envMap,envMapIntensity:.128,roughness:.32});
  const eyes=new T.Mesh(mergeGeometries(pair),material);
  eyes.name=green?'Jade irises':'Irides';
  if(green)eyes.position.set(0,672.8,106.18);
  head.add(eyes);
  if(green)material.defines={JADE:1};
  material.onBeforeCompile=shader=>{
    shader.uniforms.rightStroma={value:right};
    shader.uniforms.leftStroma={value:left};
    shader.uniforms.conjunctiva={value:vessels()};
    shader.uniforms.portraitKey={value:portraitKey};
    shader.uniforms.eyeMotion={value:motion};
    if(lids)shader.uniforms.lids=lids;
    shader.vertexShader=surface+shader.vertexShader.replace('#include <begin_vertex>',bulge);
    shader.fragmentShader=surface+optics+shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>',lighting)
      .replace('#include <normal_fragment_maps>',shade)
      .replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        material.specularColor*=.009+.022*visibility;
      `);
  };
  return motion;
}

const surface=`
  varying vec3 orbit;
  uniform vec4 eyeMotion;
  #ifdef JADE
    const float axis=${eyeAxis},apex=15.28,irisScale=${human?.874:film?.776:.859},curvature=${human?8.65:film?10.12:9.54};
    vec2 fixation(float side){
      return eyeMotion.xy-vec2(side*(${human?.36:.24}+.128*eyeMotion.z),0.);
    }
  #else
    const float axis=31.73,apex=16.41,irisScale=1.,curvature=8.35;
    vec2 fixation(float side){ return eyeMotion.xy; }
  #endif
  float capHeight(vec2 p){
    return sqrt(max(.0001,curvature*curvature-dot(p,p)));
  }
`;
const bulge=`
  #include <begin_vertex>
  float side=sign(position.x);
  orbit=vec3(position.x-side*axis,position.y,side);
  vec2 radius=orbit.xy-fixation(side);
  float dome=(1.-smoothstep(4.7,6.45,length(radius)*irisScale))*step(1.14,position.z);
  transformed.z=mix(position.z,apex-curvature+capHeight(radius),dome);
`;

// The surface normal controls the specular lobe. Light reaching the iris
// sees a shallow concave disc. A soft diffuse wrap keeps the sclera rounded.
const lighting=T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
  float ray=dot(tissueNormal,directLight.direction);
  float wrapped=saturate((ray+.22)/1.22);
  reflectedLight.directDiffuse+=directLight.color*wrapped*BRDF_Lambert(material.diffuseColor);`);

const optics=`
  uniform mat3 normalMatrix;
  vec3 tissueNormal;
  uniform sampler2D rightStroma,leftStroma,conjunctiva;
  uniform vec4 portraitKey;
  #ifdef JADE
    uniform vec4 lids;
  #endif

  // Fit to the opening of the lids in the rest, smile and blink shapes.
  // The shadow and wet edge follow the skin even part-way through a blink.
  vec2 lidDistance(float x,float y,float side){
    #ifdef JADE
    float u=x/13.6,v=u*u;
    float top=${human?5.82:film?6.28:5.49}+.41*side+.15*u-v*(3.47-1.04*u+v*(1.9-.53*u));
    float bottom=${human?-4.75:film?-5.73:-5.19}+.23*side+.12*u+v*(3.08+.42*u+v*(1.28+.45*u));
    float coverage=max(0.,1.-v*(.87-.061*u));
    vec2 closure=side<0.?lids.xz:lids.yw;
    top-=closure.x*${upperTravel}*coverage;
    bottom+=closure.y*${lowerTravel}*coverage;
    #else
    float u=(x-1.27)/13.,v=u*u;
    float top=2.94-.07*side+.22*u-v*(2.64+.08*u+v*(3.12-v*(4.70-2.55*v*v)));
    float bottom=-4.99-.77*u+v*(1.93+.91*u+v*(-.75+v*(.83+.44*v*v)));
    top+=eyeMotion.z*(.09*u+.35*v)-eyeMotion.w*(8.36-.07*side-v*(5.66+.44*u+.73*v));
    bottom+=eyeMotion.z*(.93+.055*side+.30*u-v*(.48+.21*u))+eyeMotion.w*1.74;
    #endif
    return vec2(top-y,y-bottom);
  }

  float bell(float d,float k){
    return exp(-k*d*d);
  }

  vec3 irisColour(vec2 q,float side,float aa,float facing,out vec2 relief){
    float r=length(q);
    vec2 dir=q/max(r,.01);
    float angle=atan(q.y,q.x+.00001)*.15915494;
    #ifdef JADE
      float pupil=mix(${human?2.41:film?2.02:2.108},1.69,portraitKey.w);
    #else
      float pupil=mix(1.83,1.59,portraitKey.w);
    #endif
    // A small consensual aperture response as both eyes refocus.
    pupil+=.119*eyeMotion.z-.048*eyeMotion.w;
    vec2 uv=vec2(angle,(r-pupil)/(5.12-pupil));
    float lod=log2(max(1.,aa*108.));
    vec4 tissue=side<0.?textureLod(rightStroma,uv,lod):textureLod(leftStroma,uv,lod);
    float fiber=tissue.r-.505;
    float hue=tissue.g;
    float t=clamp(uv.y,0.,1.);
    float lift=smoothstep(-.03,.315,t+.058*fiber);
    float band=bell(t-.386+.059*fiber,24.);
    float rim=smoothstep(.704-aa*.18,1.+aa*.18,t+.097*fiber);
    #ifdef JADE
      vec3 body=mix(vec3(.027,.065,.045),vec3(${human?'.103,.158,.125':film?'.107,.228,.158':'.128,.255,.17'}),lift);
      body=mix(body,vec3(${human?'.183,.161,.065':'.204,.249,.112'}),hue*(.36+.58*band));
      const vec3 border=vec3(${human?'.022,.038,.039':'.013,.034,.029'});
    #else
      // Steel-blue shadow, a muted green-gold collarette, cool outer fibres.
      vec3 body=mix(vec3(.032,.047,.055),vec3(.148,.248,.253),lift);
      vec3 amber=side<0.?vec3(.231,.269,.149):vec3(.262,.289,.134);
      body=mix(body,amber,(.74*hue+.236*band)*lift);
      const vec3 border=vec3(.041,.062,.072);
    #endif
    body*=max(.27,1.+1.39*fiber)*(.947+.198*band);
    body=mix(body,border*(1.+.56*fiber),rim*(.69+.25*facing));
    float edge=smoothstep(-aa-.052,aa+.092,r-pupil+.047*fiber);
    relief=(dir*(tissue.a-.5)+vec2(-dir.y,dir.x)*(tissue.b-.5))*edge;
    return mix(vec3(.0008,.0014,.0029),body,edge);
  }

  vec3 scleraColour(vec2 p,float side,float aa){
    float outer=smoothstep(5.37,14.65,abs(p.x));
    vec3 ivory=mix(vec3(.448,.475,.51),vec3(.335,.169,.161),outer*.82);
    vec2 uv=p*vec2(.03125,.0625)+.5;
    if(side>0.)uv=vec2(1.,.97)-uv;
    float red=texture2D(conjunctiva,uv).r*smoothstep(3.55,8.2,length(p));
    ivory*=1.-vec3(.024,.52,.49)*red;
    return ivory;
  }
`;

const shade=`
  #include <normal_fragment_maps>
  mat3 basis=mat3(normalize(normalMatrix[0]),normalize(normalMatrix[1]),normalize(normalMatrix[2]));
  vec3 view=normalize(vViewPosition)*basis;
  vec2 p=orbit.xy;
  vec2 lens=p-fixation(orbit.z);
  float radius=length(lens)*irisScale;
  float height=capHeight(lens);
  vec3 cornea=normalize(vec3(lens,height));

  // Bend the camera ray through the dome, then intersect the iris plane
  // 2.82 mm below its apex. The limbus hides the edge at oblique angles.
  vec3 ray=refract(-view,cornea,1./1.336);
  vec2 point=lens+ray.xy*(max(0.,height-(curvature-2.82))/max(.12,-ray.z));
  point*=irisScale;
  #ifdef JADE
    // Foreshorten the iris plane on a sideways glance.
    float slant=fixation(orbit.z).x/13.-view.x*.66;
    point.x*=1.+.4*slant*slant;
  #endif
  float aa=clamp(.54*max(length(dFdx(p)),length(dFdy(p))),.012,.62);
  float facing=saturate(dot(view,cornea));
  float iris=(1.-smoothstep(4.84-aa,5.39+aa,length(point)))
            *(1.-smoothstep(5.50-aa,5.97+aa,radius));
  vec2 lid=lidDistance(p.x*orbit.z,p.y,orbit.z);
  float upper=smoothstep(-.66,4.92,lid.x);
  float lower=smoothstep(-.27,1.34,lid.y);
  float visibility=(.167+.833*upper)*(.54+.46*lower);
  #ifdef JADE
    visibility*=.79+.21*smoothstep(1.,7.6,lid.x);
  #endif
  vec3 colour=scleraColour(p,orbit.z,aa);
  vec2 textureSlopes=vec2(0.);
  vec3 keyWorld=normalize(portraitKey.xyz);
  vec3 incident=(mat3(viewMatrix)*keyWorld)*basis;
  vec2 lightAxis=incident.xy/max(.05,length(incident.xy));
  if(iris>0.){
    vec3 body=irisColour(point,orbit.z,aa,facing,textureSlopes);
    // The part opposite the key catches light inside the cornea.
    float caustic=bell(dot(point,lightAxis)+3.12,.266)*bell(length(point)-3.46,.83);
    float focus=saturate(length(incident.xy)*1.8);
    // Raking light grazes the radial ridges inside the iris. Suppress
    // fine relief at distance and keep the pupil free of diffuse fill.
    float relief=dot(textureSlopes,lightAxis)*(1.-smoothstep(.12,.51,aa));
    float under=1.-smoothstep(-2.91,3.25,point.y);
    body*=.788+.26*under+focus*caustic*(.638+.18*portraitKey.w)+.68*relief;
    #ifdef JADE
      body*=.56+.28*smoothstep(1.26,7.15,lid.x);
      totalEmissiveRadiance+=body*iris*visibility*(.029+.081*under)*vec3(.72,.86,.92);
    #else
      totalEmissiveRadiance+=body*iris*visibility*(.045+.119*under)*vec3(.76,.89,1.);
    #endif
    colour=mix(colour,body,iris);
  }
  float canthus=smoothstep(6.95,14.,abs(p.x));
  visibility*=1.-.16*canthus;
  float inward=-p.x*orbit.z;
  float duct=smoothstep(8.76,11.31,inward+.09*p.y+.226*sin(p.y*2.25-.11*inward));
  #ifdef JADE
    duct=smoothstep(9.83,12.25,inward+.28*p.y+.23*sin(p.y*1.88));
    colour*=1.+.14*(1.-iris);
    float limbus=bell(length(point)-4.98,1.31);
    colour=mix(colour,vec3(.105,.122,.124),.24*limbus);
  #endif
  float margin=1.-smoothstep(.04,.51,lid.y);
  float rim=1.-smoothstep(5.08,6.13,radius);
  float haze=bell(length(point)-5.29,4.65);
  colour*=1.-vec3(.259,.193,.099)*haze*(1.-iris);
  diffuseColor.rgb=mix(colour*visibility,vec3(.465,.158,.144),.87*duct);
  float water=1.-smoothstep(-.084,.264+aa,lid.y);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.444,.202,.192),margin*.17+water*.58);
  totalEmissiveRadiance+=vec3(.056,.019,.017)*water;
  vec3 sclera=normalize(normal*basis);
  #ifdef JADE
    cornea=normalize(mix(cornea,sclera,.45));
  #endif
  vec3 disc=normalize(vec3(-.114*point+.41*textureSlopes,1.));
  tissueNormal=normalize(basis*mix(sclera,disc,iris));
  normal=normalize(basis*mix(sclera,cornea,1.-smoothstep(5.,6.5,radius)));
  roughnessFactor=mix(.341,.246,iris);

  // The eye reflects a long, split softbox. An angular footprint preserves
  // the energy of the narrow reflection as it drops below one screen pixel.
  vec3 rayWorld=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  vec3 across=normalize(cross(vec3(0.,1.,0.),keyWorld));
  vec3 up=cross(keyWorld,across);
  vec2 pane=vec2(dot(rayWorld,across),dot(rayWorld,up));
  pane.y+=.028*pane.x+.242*pane.x*pane.x;
  float width=.016+.232*aa;
  float line=bell(pane.y,.76/(width*width))*(.023/width);
  float box=1.-smoothstep(.294-width,.294+width,abs(pane.x));
  float bars=.017+.983*smoothstep(.015,.037+width*.41,abs(pane.x-.027));
  float shop=box*bars*line*smoothstep(.72,.91,dot(rayWorld,keyWorld));
  float spread=.00027+.057*aa*aa;
  float glint=.00061/spread*exp(-dot(pane-vec2(-.036,.0),pane-vec2(-.036,.0))/spread);
  float glow=exp(-21.*dot(pane,pane));
  vec2 secondary=rayWorld.xy-vec2(.284,.045);
  float bounce=exp(-dot(secondary,secondary*vec2(67.,295.)))*smoothstep(.10,.32,rayWorld.x);
  vec3 reflection=vec3(.835,.934,1.)*(shop*4.39+glint*.83+glow*.062);
  #ifdef JADE
    float dotSize=.0024+.087*aa*aa;
    vec2 light=pane+vec2(.163,.031);
    float windowGlint=.0054/dotSize*exp(-dot(light,light)/dotSize);
    reflection=reflection*${human?.239:.077}+vec3(.93,.967,1.)*(.064*glow+windowGlint);
  #endif
  // The shop windows form one dim, broken reflection above the iris.
  // Their vertical divisions stay in world space through a moving glance.
  vec2 sky=rayWorld.xy/max(.4,rayWorld.z);
  float softness=.027+.24*aa;
  float cut=smoothstep(.003,.025+softness,abs(sky.x+.037));
  float arch=smoothstep(.133-softness,.165+softness,sky.y+.069*sky.x);
  float canopy=exp(-dot(sky*vec2(1.11,1.83),sky*vec2(1.11,1.83)));
  float sideLight=bell(sky.x+.556,32.)*bell(sky.y-.08,7.);
  reflection+=vec3(.017,.049,.110)*bounce;
  reflection+=vec3(.033,.058,.088)*(cut*arch*canopy);
  // Two lanterns and the reflected violet door at the sides of the
  // cornea. Broaden small sources as their projected area shrinks.
  vec2 lamps=sky-vec2(.57,.32);
  float ls=.0027+.075*aa*aa;
  float halo=exp(-dot(lamps,lamps)/ls);
  lamps.x-=.175;
  halo+=.48*exp(-dot(lamps,lamps)/ls);
  float violet=bell(sky.x-.83,1./(.002+.12*aa*aa))*bell(sky.y-.056,10.5);
  reflection+=vec3(.164,.091,.045)*sideLight;
  reflection+=vec3(1.,.593,.278)*(.0034/ls)*halo;
  reflection+=vec3(.116,.134,.351)*violet;
  reflection+=vec3(.014,.053,.103)*bell(sky.x+.7,42.)*bell(sky.y+.115,4.);
  reflection+=vec3(.008,.013,.025)*(1.-facing);
  #ifdef USE_ENVMAP
    vec3 street=textureCubeUV(envMap,rayWorld,.172).rgb;
    reflection+=street*.006/(1.+street*.18);
  #endif
  totalEmissiveRadiance+=reflection*(.038+.962*(1.-smoothstep(4.63,5.37,radius)))*smoothstep(-.18,.75,lid.x)*smoothstep(.06,.53,rayWorld.z);
  // A thin, broken liquid meniscus at the bottom lid. The edge brightens
  // as the light moves along the arc. The contact shadow rides the blink.
  float bead=bell(lid.y-.163-.059*sin(.83*p.x)-.018*sin(5.71*p.x),1./(.0039+.7*aa*aa));
  float tearDot=bell(inward-10.47,.71)*bell(p.y+1.46+.175*(inward-10.42),8.37);
  float sparkle=bell(inward-10.41,49.8)*bell(p.y+1.39-.42*(inward-10.41),32.6);
  sparkle+=bell(inward-10.86,137.8)*bell(p.y+1.61+.37*(inward-10.86),135.6);
  totalEmissiveRadiance+=vec3(1.,.82,.83)*(.128*tearDot+sparkle*1.54)*smoothstep(-.22,.58,lid.x);
  float leading=bell(p.x+incident.x*7.,.336);
  float ripple=.32+.265*sin(1.47*p.x)+.37*abs(sin(4.17*p.x));
  float tear=bead*smoothstep(.15,1.62,lid.x)*ripple*(.31+1.39*leading);
  totalEmissiveRadiance+=vec3(.083,.033,.026)*duct;
  totalEmissiveRadiance+=vec3(.88,.91,.96)*1.47*tear*(1.-smoothstep(.061,.53,aa));
`;
