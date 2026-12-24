import {surfaceWater} from './beads.js';
import {ShaderChunk} from 'three';

const localReflection=ShaderChunk.envmap_physical_pars_fragment.replace(
  'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',`
    reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
    vec3 probeOffset=panelPosition-vec3(0.,.95,0.);
    vec3 walls=mix(vec3(-8.,-.95,-4.65),vec3(8.,7.3,9.5),step(vec3(0.),reflectVec));
    vec3 distanceToWall=abs(walls-probeOffset)/max(abs(reflectVec),vec3(.0001));
    float rayLength=min(min(distanceToWall.x,distanceToWall.y),distanceToWall.z);
    reflectVec=normalize(probeOffset+reflectVec*rayLength);
  `);

const water = `
  varying vec3 panelPosition;
  ${surfaceWater}

  vec3 metallicGrain(vec3 p) {
    vec3 cell=floor(p), w=smoothstep(vec3(0.),vec3(1.),fract(p));
    vec3 x=vec3(1.,0.,0.), y=x.zxy, z=x.yzx;
    vec3 a=mix(rainHash(cell),rainHash(cell+x),w.x);
    vec3 b=mix(rainHash(cell+y),rainHash(cell+x+y),w.x);
    vec3 c=mix(rainHash(cell+z),rainHash(cell+x+z),w.x);
    vec3 d=mix(rainHash(cell+y+z),rainHash(cell+x+y+z),w.x);
    return mix(mix(a,b,w.y),mix(c,d,w.y),w.z)-.5;
  }

  void rainOnPanel(vec3 point,vec3 n,out vec3 gradient,out vec2 light) {
    float px=max(.00002,min(length(dFdx(point)),length(dFdy(point))));
    gradient=vec3(0.);
    light=vec2(0.);
    if(px>.010 || n.y<-.3)return;
    float damp=.74+.19*sin(dot(point,vec3(54.,13.,31.)))+.15*sin(dot(point,vec3(-19.,38.,27.)));
    if(px<.0039)mist(point,n,px,damp,gradient,light);
    float top=smoothstep(.78,.96,n.y);
    if(top<1.){
      bool side=abs(n.x)>abs(n.z);
      vec3 across=side?vec3(0.,0.,1.):vec3(1.,0.,0.);
      vec3 outward=side?vec3(sign(n.x),0.,0.):vec3(0.,0.,sign(n.z));
      vec3 down=vec3(0.,-.929,0.)+outward*.37;
      float salt=(side?27.:42.)+9.*(outward.x+outward.z);
      float flow=sqrt(max(0.,1.-n.y*n.y));
      vec2 uv=vec2(dot(point,across),dot(point,down));
      vec4 surface=runoff(uv,vec2(.022,.063),.00326,.57*flow,salt,px,damp);
      surface+=runoff(uv+vec2(.482,1.537),vec2(.036,.163),.00507,flow,salt+4.,px,damp);
      surface+=runoff(uv+vec2(.279,.344),vec2(.053,.227),.00565,flow,salt+7.,px,damp);
      surface*=(1.-top)*smoothstep(.0,.077,abs(abs(n.x)-abs(n.z)));
      gradient+=across*surface.x+down*surface.y;
      light+=surface.zw;
    }
    if(top>0.) {
      const mat2 turn=mat2(.8,.6,-.6,.8);
      vec4 pool=runoff(turn*point.xz,vec2(.027,.038),.0043,0.,63.,px,damp);
      vec4 pool2=runoff(point.zx*turn,vec2(.049,.054),.00523,0.,85.,px,damp);
      gradient.xz+=top*(pool.xy*turn+(turn*pool2.xy).yx);
      light+=top*(pool.zw+pool2.zw);
    }
    float visibility=(1.-smoothstep(.0038,.010,px))*smoothstep(-.3,.04,n.y);
    gradient=(gradient-dot(gradient,n)*n)*visibility;
    light*=visibility;
  }
`;

const lacquer = `
  vec3 waviness=sin(panelPosition.zxy*vec3(34.,19.,27.)+panelPosition.yzx*11.);
  clearcoatNormal=normalize(clearcoatNormal+mat3(viewMatrix)*waviness*.0031);
  float pixelSpan=max(length(dFdx(panelPosition)),length(dFdy(panelPosition)));
  if(pixelSpan<.00055){
    const mat3 grainAxes=mat3(.8,.6,0.,-.48,.64,.6,.36,-.48,.8);
    float amount=1.-smoothstep(.00009,.00055,pixelSpan);
    vec3 fleck=metallicGrain(grainAxes*panelPosition*3980.);
    normal=normalize(normal+mat3(viewMatrix)*fleck*(amount*.010));
    roughnessFactor+=fleck.x*(amount*.016);
  }
  diffuseColor.rgb*=mix(.71,1.,smoothstep(.175,.59,panelPosition.y));
`;

const glazing = parked => `
  float incidence=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
  float grazing=pow(1.-incidence,2.5);
  float reflected=max(max(outgoingLight.x,outgoingLight.y),outgoingLight.z);
  float coverage=clamp(.76*grazing+.34*smoothstep(.06,1.,reflected),0.,1.);
  float closeView=1.-smoothstep(.95,2.85,length(vViewPosition));
  float cabin=mix(diffuseColor.a,${parked?'.49':'.79'},closeView);
  diffuseColor.a=mix(cabin,.97,coverage);
`;

export function wetBodywork(M,clock,origin,parked) {
  for(const material of [M.paint,M.glass]){
    const glass=material===M.glass;
    const previous=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-rain-'+(glass?'glass':'body')+(parked?'-local':'');
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.rainTime=clock;
      shader.uniforms.rainOrigin={value:origin};
      shader.vertexShader='varying vec3 panelPosition; uniform vec3 rainOrigin;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          panelPosition=(modelMatrix*vec4(transformed,1.)).xyz-rainOrigin;
        `);
      if(parked)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <envmap_physical_pars_fragment>',localReflection);
      shader.fragmentShader=water+shader.fragmentShader
        .replace('#include <clearcoat_normal_fragment_maps>',`
          #include <clearcoat_normal_fragment_maps>
          vec3 slope;
          vec2 drops;
          rainOnPanel(panelPosition,inverseTransformDirection(normal,viewMatrix),slope,drops);
          ${glass?'':lacquer}
          vec3 tilt=mat3(viewMatrix)*slope;
          clearcoatNormal=normalize(clearcoatNormal+tilt*.72);
          normal=normalize(normal+tilt*${glass?'.5':'.115'});
          roughnessFactor=mix(roughnessFactor,.14,min(1.,drops.x)*.73);
        `)
        .replace('#include <opaque_fragment>',`
          vec3 sparkle=vec3(.54,.71,1.)*drops.y*${glass?'1.52':'.98'};
          outgoingLight=outgoingLight*(1.-min(1.,drops.x)*.16)+sparkle;
          ${glass?glazing(parked):''}
          outgoingLight=min(outgoingLight,vec3(8.));
          #include <opaque_fragment>
        `);
    };
  }
}
