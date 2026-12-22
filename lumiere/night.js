import * as T from 'three';
import {wetStreet} from './wet-street.js';
import {opticalFilter} from './optics.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Colour is sRGB. The other texture packs normal X/Y and roughness in blue.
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
  const brick = finish('lumiere/brick.webp','lumiere/brick-detail.webp',1,1,0xc5bfed,1.02,.78);
  const darkBrick = brick.clone();
  darkBrick.color.setHex(0x544a76);
  const road = finish('lumiere/road.webp','lumiere/road-detail.webp',25,16.66,0x837f97,.49,.44);
  const pavement = finish('lumiere/pavement.webp','lumiere/pavement-detail.webp',34,1.32,0x8a8199,.37,.40);
  const cedar = finish('lumiere/wood.webp','lumiere/wood-detail.webp',.104,1,0xaaa5b5,.44,.47);
  for (const m of [cedar.map,cedar.normalMap]) {
    m.rotation = Math.PI/2;
    m.offset.set(.013,0);
  }
  const reflection=wetStreet(road,pavement,brick,darkBrick);
  return {brick,darkBrick,road,pavement,cedar,reflection,ready:Promise.all(pending)};
}

// A bank of windows across the street. These are outside the main shot,
// visible as changing ribbons of light over glass and curved bodywork.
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
}

// Pair samples on opposite sides of a pixel. Flat surfaces cancel, so only
// folds, gaps and points of contact darken. Use the original scene depth.
export function contactPass(composer,camera) {
  for (const rt of [composer.renderTarget1,composer.renderTarget2]) {
    rt.depthTexture = new T.DepthTexture(rt.width,rt.height,T.UnsignedIntType);
  }
  const pass = new ShaderPass({
    uniforms:{optics:{value:new T.Vector2()},tDiffuse:{value:null},depth:{value:null},pixel:{value:new T.Vector2()},clip:{value:new T.Vector2()},lens:{value:1}},
    vertexShader:`varying vec2 st;
      void main(){st=uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D depth, tDiffuse;
      uniform vec2 pixel,clip;
      uniform float lens;
      float eyeZ(vec2 uv){
        float d=texture2D(depth,uv).x;
        return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
      }
      ${opticalFilter}
      float cover(float dz,float r) {
        float f = 1.-smoothstep(.02+2.*r,.065+4.*r,abs(dz));
        return f*dz*inversesqrt(dz*dz+r*r);
      }
      void main(){
        vec4 col=texture2D(tDiffuse,st);
        float z=eyeZ(st);
        vec2 dir=vec2(.25,.968);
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
        // Skin already receives transmitted light below the surface.
        float weight=col.a<.52 ? .014 : (optics.x>0. ? .058 : .118);
        col.a=1.;
        col.rgb *= 1.-min(.52,occ*weight)*vec3(1.,.97,.91);
        gl_FragColor=col;
      }`,
  });
  const draw = pass.render.bind(pass);
  pass.render = (r,write,read,...rest) => {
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
