import {skinRain} from './moisture.js';
import * as T from 'three';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';

export async function cityLight(renderer){
  let sky,pm;
  try {
    sky=await new RGBELoader().loadAsync('lumiere/shanghai-bund.hdr');
    sky.mapping=T.EquirectangularReflectionMapping;
    pm=new T.PMREMGenerator(renderer);
    const city=pm.fromEquirectangular(sky);
    return city.texture;
  } catch {
    return null;
  } finally {
    sky?.dispose();
    pm?.dispose();
  }
}

export function skinResponse(shader) {
  const direct=T.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
    float incident=dot(geometryNormal,directLight.direction);
    vec3 wrap=vec3(.37,.17,.10);
    vec3 diffuse=max(vec3(0.),incident+wrap)/(1.+wrap);
    vec3 eyeToLight=normalize(directLight.direction+.36*geometryNormal);
    float through=pow(max(0.,dot(geometryViewDir,-eyeToLight)),4.);
    float thin=smoothstep(62.,75.,abs(p.x))*smoothstep(612.,650.,p.y);
    thin=max(thin,smoothstep(429.,527.,abs(p.x)));
    vec3 warm=vec3(.45,.095,.036)*through*mix(.12,1.,thin);
    reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor)*
      (mix(vec3(dotNL),diffuse,.56)+warm);`);
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <lights_physical_pars_fragment>',direct)
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 facePos=vec2(abs(p.x),p.y);
      vec2 glossLip=(facePos-vec2(0.,610.))/vec2(18.,7.6);
      vec2 bridge=(facePos-vec2(0.,653.))/vec2(14.,34.);
      vec2 forehead=(facePos-vec2(0.,704.))/vec2(37.,16.);
      float shine=.292*exp(-dot(glossLip,glossLip))
        +.037*exp(-dot(bridge,bridge))+.071*exp(-dot(forehead,forehead));
      vec3 pore=fract(p*vec3(.173,.129,.141));
      pore+=dot(pore,pore.zyx+17.7);
      float grit=fract((pore.x+pore.z)*pore.y)-.5;
      roughnessFactor=clamp(roughnessFactor-shine*smoothstep(91.,128.,p.z)
        +.08*grit*(1.-smoothstep(.6,2.,length(fwidth(p)))),.22,.77);`)
    .replace('#include <dithering_fragment>',`#include <dithering_fragment>
      gl_FragColor.a=.25;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float powder=smoothstep(560.,592.,p.y)*smoothstep(42.,104.,p.z);
    float crease=1.-smoothstep(5.,12.,length(vec2(p.x*.38,p.y-614.)));
    vec3 bounce=diffuseColor.rgb*vec3(.257,.211,.202);
    outgoingLight+=powder*(bounce*(.73+.24*crease)-outgoingLight*.07);
    if(powder>.5 && abs(p.x)<19. && p.y>604. && p.y<613.){
      vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float across=dot(ray,normalize(vec3(.54,.56,.63)));
      float glint=smoothstep(.64,.987,across)*smoothstep(604.,608.,p.y)
        *(1.-smoothstep(610.,613.,p.y))*(1.-smoothstep(12.,19.,abs(p.x)));
      outgoingLight+=vec3(.185,.142,.141)*glint*shine*(1.+grit);
    }
    #include <opaque_fragment>`);
  skinRain(shader);
}

const aim=new T.Vector3(),forward=new T.Vector3(),second=new T.Vector3(),target=new T.Vector3();
export function portraitFocus(camera,head,view,pass,companion) {
  const lens=pass.uniforms.optics.value;
  if(view===1){
    camera.getWorldDirection(forward);
    const distance=aim.set(3,.7,-.35).sub(camera.position).dot(forward);
    const surface=Math.hypot(2.16*forward.x,.58*forward.y,.85*forward.z);
    const windscreen=T.MathUtils.smoothstep(forward.x,.5,.78)*
      T.MathUtils.smoothstep(-forward.y,.22,.39)*(1.-T.MathUtils.smoothstep(distance,5.,8.));
    const glass=aim.set(2.15,.887,-.35).sub(camera.position).dot(forward);
    const body=Math.max(.62,T.MathUtils.lerp(distance-surface*.89,glass,windscreen));
    const axis=Math.abs(forward.x);
    const end=(Math.abs(camera.position.x-3)-(forward.x>0?2.15:2.197))/Math.max(.01,axis);
    const close=T.MathUtils.smoothstep(axis,.80,.92)*T.MathUtils.smoothstep(end,0,.09)*
      (1.-T.MathUtils.smoothstep(end,1.15,2.1))*(1.-windscreen);
    const focus=T.MathUtils.lerp(body,end,close);
    const f=camera.getFocalLength(),stop=3.2+2.6*windscreen+10*close;
    lens.set(focus,f*f/(2*stop*camera.getFilmHeight()*Math.max(200,1000*focus-f)));
    return;
  }
  if(view!==2||!head){ lens.set(0,0); return; }
  aim.set(0,673,46);
  head.worldToLocal(forward.copy(camera.position)).sub(aim).normalize();
  const frontal=T.MathUtils.smoothstep(forward.z,.16,.79);
  aim.addScaledVector(forward,87).lerp(forward.set(0,673,123),frontal);
  head.localToWorld(aim);
  camera.getWorldDirection(forward);
  aim.sub(camera.position);
  let aperture=1;
  if(companion){
    companion.getWorldPosition(second).sub(camera.position);
    if(second.lengthSq()-second.dot(forward)**2 < aim.lengthSq()-aim.dot(forward)**2 && second.dot(forward)>0){
      const depth=second.dot(forward);
      const near=1.-T.MathUtils.smoothstep(depth,.32,.71);
      aim.copy(second);
      if(near>0){
        target.copy(camera.position).addScaledVector(forward,depth);
        companion.worldToLocal(target);
        const mouth=T.MathUtils.smoothstep(-target.y,26,56);
        const side=2*T.MathUtils.smoothstep(target.x,-24,24)-1;
        target.set(32*side*(1-mouth),-65*mouth,15.6*mouth);
        companion.localToWorld(target).sub(camera.position);
        aim.lerp(target,near);
        aperture-=.62*near;
      }
    }
  }
  const focus=aim.dot(forward);
  const miss=aim.addScaledVector(forward,-focus).length();
  const f=camera.getFocalLength(), iris=1.-T.MathUtils.smoothstep(miss,.044,.157);
  lens.set(focus,aperture*iris*f*f/(3.3*camera.getFilmHeight()*Math.max(200,1000*focus-f)));
}

export const opticalFilter=`
  uniform vec2 optics;
  vec3 diffusion(vec4 colour, float z, float metre) {
    vec3 sum=colour.rgb, weight=vec3(1.);
    vec2 v=vec2(.87,.493);
    float radius=clamp(.0033/metre,.85,4.8);
    for(int j=0;j<10;j++){
      float t=(float(j)+.74)*.1;
      vec2 site=st+pixel*radius*t*v;
      vec4 sampleCol=textureLod(tDiffuse,site,0.);
      float valid=(1.-smoothstep(.29,.66,sampleCol.a))*
        (1.-smoothstep(.004,.013,abs(z-eyeZ(site))));
      vec3 rate=valid*exp(-t*t*vec3(2.6,6.,13.));
      sum+=rate*sampleCol.rgb;
      weight+=rate;
      v=mat2(-.7374,.6755,-.6755,-.7374)*v;
    }
    return mix(colour.rgb,sum/weight,vec3(.56,.41,.34));
  }
  vec3 defocus(vec3 colour, float z) {
    float radius=min(optics.y*abs(1.-optics.x/z)/pixel.y,clamp(.019/pixel.y,5.,21.));
    if(radius<.56)return colour;
    vec2 v=vec2(.953,.303);
    vec3 sum=colour;
    float weight=1.;
    for(int j=0;j<24;j++){
      vec2 site=st+pixel*v*radius*sqrt((float(j)+.5)/24.);
      float other=eyeZ(site);
      float bothBehind=smoothstep(.12,.54,min(z,other)-optics.x);
      float useSample=1.-(1.-bothBehind)*smoothstep(.055,.22,abs(other-z));
      sum+=textureLod(tDiffuse,site,0.).rgb*useSample;
      weight+=useSample;
      v=mat2(-.7374,.6755,-.6755,-.7374)*v;
    }
    return mix(colour,sum/weight,smoothstep(.56,1.38,radius));
  }
`;
