import * as T from 'three';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';

// Four rotated subpixel positions around a pixel centre. Only the raster
// projection is offset. Reprojection maps between unjittered pixel centres.
const taps=[[-.375,-.125],[.125,-.375],[.375,.125],[-.125,.375]];
const vertex=FXAAShader.vertexShader;
const resolve=`
  varying vec2 vUv;
  uniform sampler2D tDiffuse, previous, sceneDepth;
  uniform mat4 toWorld, lastClip, alexMotion, rezeMotion;
  uniform vec3 alexCentre, rezeCentre;
  uniform vec2 resolution;
  uniform bool usable;
  float luma(vec3 v){return dot(v,vec3(.23,.66,.11));}
  float encode(float z){return clamp(log2(max(.05,z)*20.)/12.,0.,1.);}
  vec3 tap(float x,float y){
    return textureLod(tDiffuse,vUv+resolution*vec2(x,y),0.).rgb;
  }
  void main(){
    float z=textureLod(sceneDepth,vUv,0.).x;
    vec4 pos=toWorld*vec4(vUv*2.-1.,z*2.-1.,1.);
    float distanceZ=1./max(pos.w,.000001);
    pos*=distanceZ;
    vec4 sampleNow=textureLod(tDiffuse,vUv,0.);
    vec3 centre=sampleNow.rgb;
    // Motion of both heads includes their breathing, glances and nods. Local
    // changes such as blinking are handled by the colour and depth tests below.
    vec4 old=pos;
    vec3 a=(pos.xyz-alexCentre)*vec3(1.,.78,.92);
    vec3 b=(pos.xyz-rezeCentre)*vec3(1.,.76,.91);
    float faceA=1.-smoothstep(.123,.176,length(a));
    float faceB=1.-smoothstep(.122,.178,length(b));
    old=mix(old,alexMotion*pos,faceA);
    old=mix(old,rezeMotion*pos,faceB);
    vec4 clip=lastClip*old;
    vec2 uv=clip.xy*(.5/max(.001,clip.w))+.5;
    vec4 prior=textureLod(previous,uv,0.);
    vec3 x=tap(1.,0.),y=tap(0.,1.),w=tap(-1.,0.),s=tap(0.,-1.);
    vec3 low=min(centre,min(min(x,y),min(w,s)));
    vec3 high=max(centre,max(max(x,y),max(w,s)));
    vec3 mean=.25*(x+y+w+s);
    vec3 delta=centre-mean;
    float contrast=luma(high-low);
    float edge=smoothstep(.024,.22,contrast);
    // Clip history to a local box without shifting saturated neon edges.
    vec3 middle=.5*(low+high);
    vec3 span=.494*(high-low)+.003;
    vec3 err=(prior.rgb-middle)/span;
    float peak=max(max(abs(err.x),abs(err.y)),abs(err.z));
    vec3 history=middle+(prior.rgb-middle)/max(1.,peak);
    float mismatch=abs(luma(centre-prior.rgb));
    float motion=length((vUv-uv)/resolution);
    float valid=usable && clip.w>.001 && all(greaterThan(uv,vec2(0.))) &&
      all(lessThan(uv,vec2(1.))) ? 1. : 0.;
    // The alpha channel is log distance. A disocclusion, new glint, passing
    // headlight or sudden change in exposure must replace the previous pixel.
    float depthError=abs(encode(clip.w)-prior.a);
    // A still silhouette alternates between foreground and background
    // depth by design. Accept both subpixel coverages. Reject newly
    // exposed surfaces only once the projected point actually moves.
    float moving=smoothstep(.22,2.6,motion);
    float reject=smoothstep(.004,.021+edge*.021,depthError);
    valid*=1.-moving*reject;
    valid*=1.-smoothstep(.047+.98*contrast,.165+1.4*contrast,mismatch);
    float blend=mix(.715,.894,edge)*(1.-.45*smoothstep(1.75,19.,motion));
    float sharp=.094*(1.-.74*edge);
    vec3 base=centre+delta*sharp;
    vec3 result=mix(base,history,valid*blend*sampleNow.a);
    gl_FragColor=vec4(result,encode(distanceZ));
  }
`;

// Share the existing scene and tone-map buffers. No motion-vector G-buffer,
// extra geometry pass or persistent HDR copies. Discard history on cuts,
// zoom changes, resizing, pixel art mode and background-tab time jumps.
export function finishing(composer,camera,grade) {
  const output=new OutputPass();
  const tone=output.render.bind(output);
  output.material.depthWrite=output.material.depthTest=false;
  output.render=(renderer,...args)=>{
    const clear=renderer.autoClearDepth;
    renderer.autoClearDepth=false;
    try{tone(renderer,...args)}finally{renderer.autoClearDepth=clear}
  };
  composer.addPass(output);
  const fxaa=FXAAShader.fragmentShader
    .replace('texture( tex2D, uv )','textureLod( tex2D, uv, 0. )')
    .replace(/if \( ShouldSkipPixel\( luminance \) \) \{\s*return Sample\( tex2D, uv \);\s*\}([\s\S]*?)return Sample\( tex2D, uv \);/,
      'if (!ShouldSkipPixel(luminance)) {$1} return Sample(tex2D, uv);');
  const spatial=new ShaderPass({...FXAAShader,fragmentShader:fxaa});
  const mat=()=>({value:new T.Matrix4()});
  const temporal=new ShaderPass({
    uniforms:{tDiffuse:{value:null},previous:{value:null},sceneDepth:{value:null},
      resolution:{value:new T.Vector2()},usable:{value:false},toWorld:mat(),lastClip:mat(),
      alexMotion:mat(),rezeMotion:mat(),alexCentre:{value:new T.Vector3()},rezeCentre:{value:new T.Vector3()}},
    vertexShader:vertex,fragmentShader:resolve
  });
  const u=temporal.uniforms;
  const finish=new ShaderPass(grade);
  composer.addPass(spatial);
  composer.addPass(temporal);
  composer.addPass(finish);
  temporal.needsSwap=false;
  const draw=temporal.render.bind(temporal),present=finish.render.bind(finish);
  const frame=()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.UnsignedByteType});
  let history=frame(),next=frame(),phase=0,ready=false;
  temporal.render=(r,write,read)=>{
    u.previous.value=history.texture;
    u.sceneDepth.value=read.depthTexture;
    draw(r,next,read);
    const old=history;history=next;next=old;
    u.previous.value=u.sceneDepth.value=null;
  };
  finish.render=(r,write,read)=>present(r,write,temporal.enabled?history:read);

  function size(w,h,enabled,pixel){
    temporal.enabled=enabled&&!pixel;
    spatial.enabled=!enabled&&!pixel;
    finish.needsSwap=!temporal.enabled;
    spatial.uniforms.resolution.value.set(1/w,1/h);
    u.resolution.value.set(1/w,1/h);
    for(const target of [history,next])target.setSize(temporal.enabled?w:1,temporal.enabled?h:1);
    ready=false;
  }

  const saved=new T.Matrix4(),prevA=new T.Matrix4(),prevB=new T.Matrix4();
  const p=new T.Vector3(),q=new T.Quaternion();
  let lastFov,lastTime;
  function render(a,b,t){
    if(!temporal.enabled){composer.render();return}
    camera.updateMatrixWorld();
    if(Math.abs(camera.fov-lastFov)>.35 || Math.abs(t-lastTime)>.085 ||
       camera.position.distanceToSquared(p)>.08 || Math.abs(camera.quaternion.dot(q))<.997)
      ready=false;
    if(!ready)phase=0;
    saved.copy(camera.projectionMatrix);
    u.toWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    u.alexCentre.value.set(0,-3,-68).applyMatrix4(a.matrixWorld);
    u.rezeCentre.value.set(0,674,49).applyMatrix4(b.matrixWorld);
    u.alexMotion.value.copy(a.matrixWorld).invert().premultiply(prevA);
    u.rezeMotion.value.copy(b.matrixWorld).invert().premultiply(prevB);
    u.usable.value=ready;
    if(ready){
      const offset=taps[phase];
      camera.projectionMatrix.elements[8]-=2*offset[0]*u.resolution.value.x;
      camera.projectionMatrix.elements[9]-=2*offset[1]*u.resolution.value.y;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      phase=(phase+1)%taps.length;
    }
    try{composer.render()} finally{
      camera.projectionMatrix.copy(saved);
      camera.projectionMatrixInverse.copy(saved).invert();
    }
    u.lastClip.value.multiplyMatrices(saved,camera.matrixWorldInverse);
    prevA.copy(a.matrixWorld);prevB.copy(b.matrixWorld);
    lastFov=camera.fov;lastTime=t;
    p.copy(camera.position);q.copy(camera.quaternion);
    ready=true;
  }
  return {finish,spatial,temporal,render,size,reset:()=>{ready=false}};
}
