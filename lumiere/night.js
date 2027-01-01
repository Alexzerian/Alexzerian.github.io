import * as T from 'three';
import {wetStreet} from './wet-street.js?v=3';
import {opticalFilter} from './optics.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export function streetSurfaces() {
  const pending = [];
  function load(url, u, v, colour) {
    const img = new Image(), tex = new T.Texture(img);
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(u, v);
    if (colour) tex.colorSpace = T.SRGBColorSpace;
    pending.push(new Promise(resolve => {
      img.onload = () => { tex.needsUpdate = true; resolve(); };
      img.onerror = () => {
        const c = document.createElement('canvas');
        c.width = c.height = 2;
        const g = c.getContext('2d');
        g.fillStyle = colour ? '#876d68' : '#8080ac';
        g.fillRect(0,0,2,2);
        tex.image = c;
        tex.needsUpdate = true;
        resolve();
      };
    }));
    img.src = url;
    return tex;
  }
  function finish(col, info, u, v, tint, relief, gloss) {
    const detail = load(info,u,v,false);
    const m = new T.MeshStandardMaterial({
      color:tint, map:load(col,u,v,true), normalMap:detail, roughnessMap:detail,
      normalScale:new T.Vector2(relief,relief), roughness:gloss,
    });
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>',
        'float roughnessFactor = roughness * (.43 + .68*texture2D(roughnessMap,vRoughnessMapUv).b);');
    };
    return m;
  }
  const brick = finish('lumiere/brick.webp?v=2','lumiere/brick-detail.webp?v=2',1,1,0xc5bfed,1.02,.78);
  const darkBrick = brick.clone();
  darkBrick.color.setHex(0x544a76);
  const road = finish('lumiere/road.webp','lumiere/road-detail.webp',25,16.66,0x837f97,.49,.44);
  const pavement = finish('lumiere/pavement.webp','lumiere/pavement-detail.webp',34,1.32,0x8a8199,.37,.40);
  const cedar = finish('lumiere/wood.webp?v=2','lumiere/wood-detail.webp?v=2',1,1,0xb9b0c6,.51,.47);
  const reflection=wetStreet(road,pavement,brick,darkBrick);
  return {brick,darkBrick,road,pavement,cedar,reflection,ready:Promise.all(pending)};
}

export function district(scene,quad) {
  for (let i=0;i<13;i++) {
    const x = (i-6)*1.25;
    quad(1.15,1.52,[x,2.64,8.9],i%5===0?0x8770bf:0x8cb9ff,i%4===0?.32:1.52);
    if (i%3) quad(.82,1.7,[x,6.5,8.7],i%2?0x809acc:0xffb388,.84);
    quad(.27,1.8,[x,4.2,-4.7],0xff8358,.82);
  }
  quad(8.2,.21,[-5,6.2,2.9],0xcce5ff,3.6);
  quad(1,4.9,[-9,3.8,1.7],0x8b5aff,3.3);
  quad(6.9,.26,[4.9,8,4.9],0xc4d8f9,3.4);
  quad(8,.07,[4.9,7.6,4.9],0xc4d8f9,2.1);
  return scene;
}
export function addStreetLight(scene,x,z,parked) {
  const key = new T.SpotLight(0xffd8b5,7.7,5,.52,.79,1.95);
  key.position.set(x-1.66,2.19,z+.99);
  key.target.position.set(x,.93,z+.12);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.camera.near = .34;
  key.shadow.camera.far = 5;
  key.shadow.bias = -.00025;
  key.shadow.normalBias = .0014;
  const rim = new T.PointLight(0x58bdff,4.1,3.8,2);
  rim.position.set(x-.76,1.8,z-.875);
  const bounce = new T.PointLight(0x689bff,11,7.8,1.96);
  bounce.position.copy(parked.position).add(new T.Vector3(-1.2,2.4,2.9));
  const soft = new T.PointLight(0xffe1ca,.42,2.1,1.85);
  soft.position.set(x-.14,1.32,z+1.24);
  scene.add(key,key.target,rim,bounce,soft);
  return key;
}

// Integrate a few local pools of light through the rain along the visible
// part of the viewing ray. Using the scene depth keeps even a thin railing
// in front of the window clear. No ray marching or additional scene render.
const rainLight=`
  uniform mat4 cameraWorld;

  uniform vec3 lamp;
  uniform sampler2D mist;
  uniform float seconds;
  uniform bool haze;
  float shaft(vec3 origin,vec3 ray,float stop,vec3 centre,vec3 axes){
    vec3 p=(origin-centre)*axes, v=ray*axes;
    float length2=dot(v,v);
    float t=-dot(p,v)/length2;
    vec3 offset=p+t*v;
    float density=exp2(-2.3*dot(offset,offset));
    float radius=.84*inversesqrt(length2);
    float segment=smoothstep(-radius,radius,stop-t)-smoothstep(-radius,radius,-t);
    return density*segment;
  }
  vec3 nightAir(float z){
    if(!haze||z<.6)return vec3(0.);
    vec3 origin=cameraWorld[3].xyz;
    vec2 xy=(2.*st-1.+framing)*vec2(pixel.y/pixel.x,1.)*(.5*lens);
    vec3 ray=mat3(cameraWorld)*vec3(xy,-1.);
    vec3 light=vec3(0.);
    // The overhead light fans out with height. Evaluate the column at its
    // nearest point on the ray, clipping it above the bulb and at the road.
    vec2 toLamp=lamp.xz-origin.xz;
    float nearest=clamp(dot(toLamp,ray.xz)/max(.00001,dot(ray.xz,ray.xz)),0.,z);
    vec3 a=origin+ray*nearest-lamp;
    float below=-a.y;
    float width=.255+.324*clamp(below,0.,6.5);
    float volume=exp2(-2.39*dot(a.xz,a.xz)/(width*width));
    volume*=smoothstep(-.1,.29,below)*(1.-smoothstep(5.88,6.95,below));
    if(volume>.001){
      vec2 wind=vec2(.041,-.016)*seconds;
      vec2 cloud=textureLod(mist,(a.xy+a.z*.4)*.024+wind*.24,1.25).yw;
      float veil=volume*(.64+.48*cloud.x+.26*cloud.y)*smoothstep(0.,1.,nearest);
      light+=vec3(1.,.445,.112)*veil*(.155/(1.+.61*below));
    }
    light+=vec3(.117,.033,.009)*shaft(origin,ray,z,lamp-vec3(0.,.24,0.),vec3(1.53,1.49,1.46));
    light+=vec3(.009,.052,.086)*shaft(origin,ray,z,vec3(-2.,2.42,-3.44),vec3(.56,1.52,.99));
    light+=vec3(.075,.006,.018)*shaft(origin,ray,z,vec3(-.29,4.52,-3.89),vec3(.68,.54,.89));
    light+=vec3(.059,.018,.004)*shaft(origin,ray,z,vec3(.69,1.57,-4.21),vec3(.62,1.03,1.38));
    // Cool, diffuse sky light through low spray behind the two seats.
    light+=vec3(.006,.013,.024)*shaft(origin,ray,z,vec3(-4.23,1.48,-4.23),vec3(.49,.68,1.83));
    return light*smoothstep(.6,1.29,z);
  }
`;

export function contactPass(composer,camera,lamp,mist) {
  // The scene always starts in the read buffer. Only that pass needs depth.
  const rt=composer.readBuffer;
  rt.depthTexture=new T.DepthTexture(rt.width,rt.height,T.UnsignedIntType);
  composer.writeBuffer.depthBuffer=false;
  const pass = new ShaderPass({
    uniforms:{cameraWorld:{value:camera.matrixWorld},framing:{value:new T.Vector2()},
      lamp:{value:lamp},mist:{value:mist},seconds:{value:0},haze:{value:true},accumulate:{value:false},
      optics:{value:new T.Vector2()},tDiffuse:{value:null},depth:{value:null},pixel:{value:new T.Vector2()},clip:{value:new T.Vector2()},lens:{value:1}},
    vertexShader:`varying vec2 st;
      void main(){st=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D depth, tDiffuse;
      uniform vec2 pixel,clip,framing;
      uniform float lens;
      float eyeZ(vec2 uv){
        float d=textureLod(depth,uv,0.).x;
        return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
      }
      ${opticalFilter}
      ${rainLight}
      float cover(float dz,float r) {
        float f = 1.-smoothstep(.02+2.*r,.065+4.*r,abs(dz));
        return f*dz*inversesqrt(dz*dz+r*r);
      }
      void main(){
        vec4 col=texture2D(tDiffuse,st);
        float z=eyeZ(st);
        // Vary the sampling angle across the screen. Paired samples avoid
        // drawing dark bands on broad planar slopes.
        float tilt=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.932;
        // Keep directions stable through the jitter sequence. The two
        // opposed samples suppress false occlusion on sloping panels.
        vec2 dir=vec2(cos(tilt),sin(tilt));
        float metre=pixel.y*z*lens;
        float span=clamp(.175/max(.000001,metre),4.,38.);
        float occ=0.;
        for (int i=0;i<7;i++) {
          float t=(float(i)+.4)/7.;
          float r=1.36+span*t*t;
          vec2 o=pixel*dir*r;
          float d=cover(z-eyeZ(st-o),r*metre)+cover(z-eyeZ(st+o),r*metre);
          occ+=max(0.,d-.12);
          dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
        }
        if(optics.x>0.){
          if(col.a<.52)col.rgb=diffusion(col,z,metre);
          col.rgb=defocus(col.rgb,z);
        }
        float weight=col.a<.52 ? .026 : (optics.x>0. ? .076 : .115);
        col.a=1.-.864*smoothstep(4.057,4.36,col.a);
        col.rgb *= 1.-min(.52,occ*weight)*vec3(1.,.97,.91);
        col.rgb+=nightAir(z);
        gl_FragColor=col;
      }`,
  });
  const draw = pass.render.bind(pass);
  pass.render = (r,write,read,...rest) => {
    pass.uniforms.cameraWorld.value.copy(camera.matrixWorld);
    const m=camera.projectionMatrix.elements;
    pass.uniforms.framing.value.set(m[8],m[9]);
    pass.uniforms.pixel.value.set(1/read.width,1/read.height);
    pass.uniforms.depth.value=read.depthTexture;
    pass.uniforms.clip.value.set(camera.near,camera.far);
    pass.uniforms.lens.value=2*Math.tan(T.MathUtils.degToRad(camera.fov)*.5);
    draw(r,write,read,...rest);
    pass.uniforms.depth.value=null;
  };
  composer.addPass(pass);
  return pass;
}
