import * as T from 'three';

// Two passes on a shared scene target. Derive occlusion from the resolved depth
// buffer, so the riders and course need no duplicate normal or shadow draws.
const screenVertex=`
 varying vec2 st;
 void main(){st=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}
`;
const shared=`
 varying vec2 st;
 uniform sampler2D picture,depth;
 uniform vec2 clipZ,pixel,ray;
 float distanceAt(vec2 p){
   float d=texture2D(depth,p).r;
   return clipZ.x*clipZ.y/(clipZ.x+(1.-d)*(clipZ.y-clipZ.x));
 }
 vec3 point(vec2 p){return vec3((2.*p-1.)*ray,-1.)*distanceAt(p);}
`;
const gather=shared+`
 vec3 axis(vec3 p,vec2 d){
   vec3 u=point(st+d)-p,v=p-point(st-d);
   return abs(u.z)<abs(v.z)?u:v;
 }
 void main(){
   vec3 p=point(st);
   float d=-p.z,occ=0.;
   if(d<68.){
     vec3 norm=normalize(cross(axis(p,vec2(pixel.x,0.)),axis(p,vec2(0.,pixel.y))));
     float span=clamp(.08*d,.12,1.45);
     vec2 stride=.5*span/(max(.3,d)*ray);
     // Golden-angle disc with a fixed four-pixel rotation pattern. No
     // random change between frames when the camera is held still.
     float a=6.283185*fract(dot(mod(floor(gl_FragCoord.xy),4.),vec2(.25,.5625)));
     vec2 v=vec2(cos(a),sin(a));
     for(int i=0;i<STEPS;i++){
       float r=(float(i)+.6)/float(STEPS);
       vec3 delta=point(st+v*stride*(.055+.945*r*r))-p;
       float l=dot(delta,delta);
       float facing=dot(delta,norm)*inversesqrt(.0000001+l);
       occ+=max(0.,facing-.13)*(1.-smoothstep(.02,1.,l/(span*span)));
       v=mat2(-.73737,.67549,-.67549,-.73737)*v;
     }
     occ=clamp(occ*(1.86/float(STEPS)),0.,.47)*(1.-smoothstep(21.,68.,d));
   }
   vec3 c=texture2D(picture,st).rgb;
   float peak=max(max(c.r,c.g),c.b);
   gl_FragColor=vec4(min(vec3(4.),c)*smoothstep(.92,1.87,peak),occ);
 }
`;
const resolve=shared+`
 uniform sampler2D glow;
 uniform float focus,aperture,glare;
 uniform vec2 sun;
 void main(){
   vec3 base=texture2D(picture,st).rgb;
   float z=distanceAt(st);
   vec4 light=texture2D(glow,st);
   float weight=1.,occlusion=light.w;
   vec3 bloom=.28*light.rgb;
   vec2 axis=vec2(.92388,.38268);
   float coc=aperture*smoothstep(.12,.89,abs(focus-z)/max(z,.1));
   float blurWeight=1.;
   vec2 spread=pixel*clamp(.00145/pixel.y,1.,3.);
   for(int i=0;i<8;i++){
     vec2 d=axis*spread;
     vec2 q=st+d;
     float dz=distanceAt(q)-z;
     float accept=1.-smoothstep(.01,.053,abs(dz)/max(.1,z));
     vec4 tap=texture2D(glow,q);
     weight+=accept;occlusion+=tap.a*accept;
     bloom+=.042*tap.rgb+.032*texture2D(glow,st+d*3.8).rgb+.016*texture2D(glow,st+d*8.8).rgb;
     if(coc>.27){
       vec2 at=st+axis*pixel*coc*(.68+.32*mod(float(i),2.));
       float w=smoothstep(-.12,-.01,(distanceAt(at)-z)/max(.1,z));
       base+=texture2D(picture,at).rgb*w;blurWeight+=w;
     }
     axis=mat2(.707107,.707107,-.707107,.707107)*axis;
   }
   vec3 rgb=base/blurWeight*(1.-occlusion/weight);
   rgb+=.116*bloom;
   float r=length((st-sun)*vec2(ray.x/ray.y,1.));
   float visible=0.;
   if(glare>0.){
     // Put a veil between the last geometry and the photographic ridge.
     float air=smoothstep(.989,1.,z/clipZ.y)*(.06+.36*(1.-smoothstep(.32,.83,st.y)));
     rgb=mix(rgb,vec3(.56,.687,.851),air);
     vec2 radius=pixel*vec2(8.,6.);
     visible=.25*(step(.9999,texture2D(depth,sun+radius).r)+step(.9999,texture2D(depth,sun-radius).r)
                  +step(.9999,texture2D(depth,sun+vec2(-radius.x,radius.y)).r)+step(.9999,texture2D(depth,sun+vec2(radius.x,-radius.y)).r));
   }
   visible*=step(0.,min(sun.x,sun.y))*step(max(sun.x,sun.y),1.);
   rgb+=visible*vec3(1.,.66,.32)*(.17*exp(-7.*r)+.33*exp(-32.*r));
   gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`;

export function createFinish(renderer,small){
  const ok=renderer.extensions.has('EXT_color_buffer_float');
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.01;
  if(!ok)return (scene,cam)=>renderer.render(scene,cam);

  const frame=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:Math.min(small?2:4,renderer.capabilities.maxSamples)});
  const halo=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const uniforms={
    pixel:{value:new T.Vector2()},ray:{value:new T.Vector2()},clipZ:{value:new T.Vector2()},
    depth:{value:frame.depthTexture},picture:{value:frame.texture},glow:{value:halo.texture},
    focus:{value:0},aperture:{value:0},sun:{value:new T.Vector2()},glare:{value:0}
  };
  const pass=(code,final)=>new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms,
    defines:{STEPS:small?6:12},vertexShader:screenVertex,fragmentShader:code,toneMapped:final});
  const half=pass(gather,false),full=pass(resolve,true);
  const triangle=new T.BufferGeometry();
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const surface=new T.Mesh(triangle,half),view=new T.Camera(),size=new T.Vector2();
  surface.frustumCulled=false;
  renderer.info.autoReset=false;
  return (scene,cam,focus=0,sky=null)=>{
    renderer.getDrawingBufferSize(size);
    const w=size.x,h=size.y;
    if(w<1||h<1)return;
    if(frame.width!==w||frame.height!==h){
      frame.setSize(w,h);halo.setSize(Math.ceil(w*.5),Math.ceil(h*.5));
      uniforms.pixel.value.set(1/w,1/h);
    }
    const p=cam.projectionMatrix.elements;
    uniforms.ray.value.set(1/p[0],1/p[5]);
    uniforms.clipZ.value.set(cam.near,cam.far);
    uniforms.focus.value=focus;
    uniforms.aperture.value=focus>0?Math.min(6,h*.005):0;
    uniforms.glare.value=sky?1:0;
    if(sky)uniforms.sun.value.set((.278-sky.offset.x)/sky.repeat.x,(.764-sky.offset.y)/sky.repeat.y);
    renderer.info.reset();
    renderer.setRenderTarget(frame);
    renderer.render(scene,cam);
    renderer.setRenderTarget(halo);
    surface.material=half;renderer.render(surface,view);
    renderer.setRenderTarget(null);
    renderer.toneMappingExposure=sky?.93:1.17;
    surface.material=full;renderer.render(surface,view);
  };
}
