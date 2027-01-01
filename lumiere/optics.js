import {skinRain} from './moisture.js';
import * as T from 'three';
import {skinLayers} from './dermis.js';
import {loadProbe} from '../lighting.js';

export async function cityLight(renderer){
  let sky,pm;
  try {
    const probe=loadProbe('lumiere/shanghai-bund-rgbe.webp');
    pm=new T.PMREMGenerator(renderer);
    pm.compileEquirectangularShader();
    sky=await probe;
    sky.mapping=T.EquirectangularReflectionMapping;
    const city=pm.fromEquirectangular(sky);
    return city.texture;
  } catch {
    return null;
  } finally {
    sky?.dispose();
    pm?.dispose();
  }
}

export function skinResponse(shader,expression) {
  shader.fragmentShader=shader.fragmentShader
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
        +.08*grit*(1.-smoothstep(.6,2.,length(fwidth(p)))),.22,.77);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float powder=smoothstep(560.,592.,p.y)*smoothstep(42.,104.,p.z);
    float crease=1.-smoothstep(5.,12.,length(vec2(p.x*.38,p.y-614.)));
    vec3 bounce=diffuseColor.rgb*vec3(.147,.119,.117);
    outgoingLight+=powder*(bounce*(.79+.24*crease)-outgoingLight*.099);
    if(powder>.5 && abs(p.x)<19. && p.y>604. && p.y<613.){
      vec3 ray=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
      float across=dot(ray,normalize(vec3(.54,.56,.63)));
      float glint=smoothstep(.64,.987,across)*smoothstep(604.,608.,p.y)
        *(1.-smoothstep(610.,613.,p.y))*(1.-smoothstep(12.,19.,abs(p.x)));
      outgoingLight+=vec3(.185,.142,.141)*glint*shine*(1.+grit);
    }
    #include <opaque_fragment>`);
  skinRain(shader);
  skinLayers(shader,false,expression);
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
  let aperture=1,duo=0,mid=0;
  if(companion){
    companion.getWorldPosition(second).sub(camera.position);
    // Ease focus between the two people in a two-shot. A small change
    // in aim must not snap the lens from the near face to the far one.
    const da=second.dot(forward),db=aim.dot(forward);
    const offA=Math.sqrt(Math.max(0,second.lengthSq()-da*da));
    const offB=Math.sqrt(Math.max(0,aim.lengthSq()-db*db));
    mid=.52*da+.48*db;
    const slack=Math.min(da,db)*Math.tan(camera.fov*Math.PI/360)*Math.max(.88,camera.aspect);
    duo=T.MathUtils.smoothstep(Math.min(da,db),1.,1.65)*
      (1.-T.MathUtils.smoothstep(Math.max(offA,offB),Math.min(.5,.85*slack),Math.min(.95,1.31*slack+.1)));
    if(offA<offB && da>0){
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
  const f=camera.getFocalLength(), iris=1.-T.MathUtils.smoothstep(miss,.055,.18);
  const distance=T.MathUtils.lerp(focus,mid,duo);
  // Use a deeper focal band for the pair so both sets of eyes stay sharp.
  lens.set(distance,Math.max(duo*1.15,aperture*iris)*f*f/
    (6.6*camera.getFilmHeight()*Math.max(200,1000*distance-f)));
}

export const opticalFilter=`
  uniform vec2 optics;
  uniform bool accumulate;
  vec3 diffusion(vec4 colour, float z, float metre) {
    vec3 sum=colour.rgb, weight=vec3(1.);
    vec2 v=vec2(.87,.493);
    float depth=1.-smoothstep(.15,.39,colour.a);
    float radius=clamp((.0031+.0019*depth)/metre,.85,5.6);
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
    // Keep the top layer of detail, particularly narrow glints on
    // the oily parts of the face and on the wet lip.
    vec3 scattered=sum/weight;
    float glint=smoothstep(.041,.236,dot(colour.rgb-scattered,vec3(.22,.61,.17)));
    return mix(colour.rgb,scattered,vec3(.633,.352,.211)*(1.+.26*depth)*(1.-.92*glint));
  }
  vec3 defocus(vec3 colour, float z, float mask) {
    float radius=min(optics.y*abs(1.-optics.x/z)/pixel.y,clamp(.016/pixel.y,4.,16.));
    if(radius<.56)return colour;
    // Transparent fibres leave depth untouched. Preserve their fractional
    // coverage without copying a hard outline of the wall behind them.
    float hair=smoothstep(.014,.244,1.-mask)*step(.59,mask)*smoothstep(.11,.34,z-optics.x);
    // Rotate the aperture independently at adjacent pixels to avoid
    // stamping the same constellation around every out-of-focus light.
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(accumulate) noise=fract(noise+dot(framing/pixel,vec2(.173,.491)));
    float angle=6.283185*noise;
    vec2 v=vec2(cos(angle),sin(angle));
    vec3 sum=colour;
    float weight=1.;
    float samples=accumulate ? (radius<3.?6.:13.) : (radius<3.?10.:26.);
    for(int j=0;j<26;j++){
      if(float(j)>=samples)break;
      float disk=(float(j)+.23+.54*noise)/samples;
      vec2 site=st+pixel*v*radius*sqrt(disk);
      float other=eyeZ(site);
      float bothBehind=smoothstep(.12,.54,min(z,other)-optics.x);
      float useSample=1.-(1.-bothBehind)*smoothstep(.055,.22,abs(other-z));
      useSample*=1.-.55*smoothstep(.6,1.,disk);
      vec4 source=textureLod(tDiffuse,site,0.);
      useSample*=1.-bothBehind*.92*smoothstep(.016,.23,1.-source.a)*step(.59,source.a);
      sum+=source.rgb*useSample;
      weight+=useSample;
      v=mat2(-.7374,.6755,-.6755,-.7374)*v;
    }
    return mix(colour,sum/weight,smoothstep(.56,1.38,radius)*(1.-.97*hair));
  }
`;
