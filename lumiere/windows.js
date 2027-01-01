import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {surfaceWater} from './beads.js';

const maxRefraction=.125;
const glassShader={
  name:'Rain glass',
  uniforms:{
    textureMatrix:{value:null},color:{value:null},tDiffuse:{value:null},
    rainTime:{value:0},street:{value:0},wetField:{value:null}
  },
  vertexShader:`
    varying vec2 st;
    varying vec3 pos;
    varying vec4 project;
    uniform mat4 textureMatrix;
    void main(){
      st=uv;
      pos=(modelMatrix*vec4(position,1.)).xyz;
      project=textureMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:surfaceWater+`
    varying vec2 st;
    varying vec3 pos;
    varying vec4 project;
    uniform sampler2D tDiffuse,wetField;
    uniform float street;
    vec4 field(vec2 p){return texture2D(wetField,p/256.)-.5;}
    void main(){
      vec3 view=normalize(cameraPosition-pos);
      vec2 q=pos.xy*vec2(1.,-1.);
      float span=max(.00002,min(length(dFdx(q)),length(dFdy(q))));
      vec2 edge=min(st,1.-st);
      float border=1.-smoothstep(.002,.089,min(edge.x,edge.y));
      vec4 stain=field(q*vec2(4.,3.));
      float line=field(q*vec2(66.,2.5)+stain.xy*.83).x;
      float ripple=field(q*vec2(196.,6.)+stain.zw).z;
      float tracks=smoothstep(.16,.54,line+.36*ripple+.23*stain.z);
      float dew=.73+.19*stain.x+.27*line;
      float shelter=1.-.67*step(pos.z,-5.);
      vec2 bend=vec2(0.),wet=vec2(0.);
      if(span<.010){
        vec4 a=runoff(q,vec2(.028,.123),.0046,1.,87.,span,dew);
        a+=runoff(q+vec2(.46,.64),vec2(.051,.231),.0058,1.,72.,span,dew);
        a+=runoff(q+vec2(.71,.32),vec2(.017,.044),.0029,.46,17.,span,dew);
        if(span<.0041){
          vec3 tilt=vec3(0.);
          vec2 beads=vec2(0.);
          mist(pos,vec3(0.,0.,1.),span,dew,tilt,beads);
          a+=vec4(tilt.x,-tilt.y,beads);
        }
        a*=shelter*(1.-smoothstep(.003,.010,span));
        wet=a.zw;
        bend=a.xy*vec2(1.,-1.);
      }
      vec2 wobble=(stain.xy*.0021+vec2(.0021*line+.0014*ripple,0.))*shelter;
      vec3 normal=normalize(vec3(wobble*3.+bend*.54,1.));
      vec3 reflected=reflect(-view,normal);
      float fresnel=pow(1.-clamp(dot(view,normal),0.,1.),3.);
      vec3 tint=vec3(.036,.051,.10);
      vec3 sky=tint*(.4+.28*reflected.y+.21*stain.y);
      vec2 uv=project.xy/max(.001,project.w)+wobble*.5+clamp(.041*vec2(-bend.x,bend.y),vec2(-${maxRefraction}),vec2(${maxRefraction}));
      vec3 image=texture2D(tDiffuse,uv).rgb*.47;
      vec2 blur=vec2(.0013,.0016)*(1.+.8*border+tracks);
      image+=.265*(texture2D(tDiffuse,uv+blur).rgb+texture2D(tDiffuse,uv-blur).rgb);
      vec3 opposite=pos+reflected*(14./max(.3,reflected.z));
      float bar=1.-smoothstep(.015,.084,abs(opposite.y-3.21));
      float haze=exp(-abs(opposite.y-3.21)*2.);
      sky+=vec3(.07,.128,.214)*(bar+.23*haze)*(1.-smoothstep(2.,9.,abs(opposite.x-2.)));
      vec3 glint=mix(vec3(.45,.62,.94),vec3(1.,.41,.49),smoothstep(.0,4.,pos.y));
      float shine=.032*tracks+.046*border+.023*line+.018*ripple;
      vec3 film=sky+glint*(shine+wet.y*.88+wet.x*.029);
      vec3 col=film+min(vec3(1.3),image)*street*1.52;
      float alpha=clamp(.124+.447*fresnel+.14*border+.16*wet.x+.061*tracks,.085,.76);
      gl_FragColor=vec4(col,alpha);
    }`
};

export function glazing(wallZ,viewer,ground,field,compact) {
  const panes=[],boxes=[];
  const z=wallZ+.132;
  function windowPane(x,y,depth,w,h) {
    const dz=wallZ+depth;
    panes.push(new T.PlaneGeometry(w,h).translate(x,y,dz-z));
    boxes.push(new T.Box3(new T.Vector3(x-w/2,y-h/2,dz-.01),new T.Vector3(x+w/2,y+h/2,dz+.01)));
  }
  function install(scene) {
    const glass=new Reflector(mergeGeometries(panes),{
      shader:glassShader,textureWidth:compact?384:832,textureHeight:512,
      clipBias:.001,multisample:0
    });
    glass.position.z=z;
    glass.name='Rain on windows';
    const mat=glass.material,uniform=mat.uniforms;
    mat.transparent=true;
    mat.depthWrite=false;
    uniform.wetField.value=field;
    glass.userData.uvMargin=maxRefraction+.007;
    glass.userData.inView=(frustum,camera)=>camera.position.z-z<15 && boxes.some(box=>frustum.intersectsBox(box));
    const capture=glass.onBeforeRender;
    const previous=new T.Matrix4(),vp=new T.Matrix4();
    let last=-1;
    glass.onBeforeRender=function(renderer,world,camera){
      uniform.street.value=0;
      if(camera!==viewer)return;
      // Subpixel anti-aliasing changes the projection every frame even
      // at rest. Exclude only that offset from the cache key. The actual
      // capture still supplies the matching projective texture matrix.
      vp.copy(camera.projectionMatrix);
      if(!camera.view?.enabled)vp.elements[8]=vp.elements[9]=0;
      vp.multiply(camera.matrixWorldInverse);
      const t=uniform.rainTime.value;
      const range=camera.position.z-z;
      uniform.street.value=1.-T.MathUtils.smoothstep(range,8,15);
      if(!uniform.street.value || (vp.equals(previous)&&Math.abs(t-last)<.072))return;
      previous.copy(vp);
      last=t;
      const visible=ground.visible;
      ground.visible=false;
      try {capture.call(this,renderer,world,camera);}
      finally {ground.visible=visible;}
    };
    scene.add(glass);
    return uniform.rainTime;
  }
  return {windowPane,install};
}
