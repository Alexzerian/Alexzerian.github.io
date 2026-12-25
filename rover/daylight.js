import * as T from 'three';
import { lightProbe } from './surfaces.js';

export function valleyDaylight(scene, grain, quality, renderer) {
  const sunDir = new T.Vector3(-.77,.53,.57).normalize();
  const sun = new T.DirectionalLight(0xffe2b8, 4.45);
  sun.castShadow = true;
  const width = 48;
  sun.shadow.mapSize.set(quality.shadowSize,quality.shadowSize);
  Object.assign(sun.shadow.camera, {near:.5,far:122,
    left:-width/2,right:width/2,top:width/2,bottom:-width/2});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -.00009;
  sun.shadow.normalBias = .024;
  sun.shadow.radius = 1.55;
  scene.add(sun,sun.target,new T.HemisphereLight(0xe1edff,0x705d4a,.89));
  scene.fog = new T.FogExp2(0x92aab7,.0129);
  if (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'))
    lightProbe(scene);

  // Low stratus over the valley, with the break in the clouds lined up
  // with the same light that projects the canopy onto the road.
  const sky = new T.Mesh(new T.SphereGeometry(560,32,16), new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{grain:{value:grain},toSun:{value:sunDir}},
    vertexShader:`varying vec3 ray;
      void main() {
        ray = position;
        vec4 projected = projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
        gl_Position = projected.xyww;
      }`,
    fragmentShader:`varying vec3 ray;
      uniform sampler2D grain;
      uniform vec3 toSun;
      void main(){
        vec3 d = normalize(ray);
        float altitude = max(0.,d.y);
        float light = max(0.,dot(d,toSun));
        vec2 p = d.xz / (altitude+.145);
        float mass = texture2D(grain,p*.081).a*.68 + texture2D(grain,p*.224).a*.26
          + texture2D(grain,p*.73).r*.18;
        float clouds = smoothstep(.28,.68,mass);
        vec3 blue = mix(vec3(.62,.78,.92),vec3(.13,.28,.46),sqrt(altitude));
        vec3 overcast = mix(vec3(1.28,1.4,1.56),vec3(.34,.42,.51),smoothstep(.38,.87,mass));
        vec3 sky = mix(blue,overcast,clouds);
        sky += vec3(1.,.8,.53) * (1.4*pow(light,9.)+6.*pow(light,128.))*(1.2-.82*clouds);
        sky = mix(vec3(.36,.52,.61),sky,smoothstep(-.04,.25,d.y));
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sky.name = 'Valley cloud cover';
  sky.frustumCulled = false;
  scene.add(sky);
  // Move the shadow frustum in whole texels. Otherwise fence wires and
  // branches shimmer as the vehicle crawls forward.
  const axis = new T.Vector3().crossVectors(sunDir,sun.up).normalize();
  const vertical = new T.Vector3().crossVectors(sunDir,axis);
  const pitch = width/quality.shadowSize;
  function follow(p) {
    const a=p.dot(axis), b=p.dot(vertical);
    sun.target.position.copy(p).addScaledVector(axis,Math.round(a/pitch)*pitch-a)
      .addScaledVector(vertical,Math.round(b/pitch)*pitch-b);
    sun.position.copy(sun.target.position).addScaledVector(sunDir,56);
    sun.target.updateMatrixWorld();
  }
  return { follow, sunDir };
}

// One full-screen pass for contact shading, highlights and edge smoothing.
// Draw the HUD in the DOM so these operations never soften controls or text.
export function valleyRenderer(renderer,scene,camera,mobile) {
  const useHDR = renderer.extensions.has('EXT_color_buffer_float');
  if (!useHDR) return () => renderer.render(scene,camera);
  const size = new T.Vector2(), pixel = new T.Vector2(), up = new T.Vector3();
  const target = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    minFilter:T.LinearFilter, magFilter:T.LinearFilter,
  });
  const display = new T.Scene(), screen = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const plane = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{picture:{value:target.texture}, zMap:{value:target.depthTexture},
      up:{value:up}, pixel:{value:pixel}, planes:{value:new T.Vector2(camera.near,camera.far)},
      lens:{value:.5/Math.tan(T.MathUtils.degToRad(camera.fov*.5))}},
    depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 st;
      void main() { st = uv; gl_Position = vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D picture, zMap;
      uniform vec2 pixel,planes;
      uniform float lens;
      uniform vec3 up;
      float zAt(vec2 uv) {
        float depth = textureLod(zMap,uv,0.).r;
        return planes.x*planes.y / (planes.y-depth*(planes.y-planes.x));
      }
      float horizon(float delta, float radius) {
        float w = 1.-smoothstep(radius*2.2+.09,radius*5.+.26,abs(delta));
        return w * delta * inversesqrt(radius*radius+delta*delta);
      }
      float occlusion(float z) {
        if (z>62.) return 0.;
        float metres = max(.0001,z*pixel.y/lens);
        float farPixels = clamp(.47/metres,3.,39.);
        float sum = 0.;
        // Pairs of opposite samples cancel on a flat slope, leaving the
        // contact term inside wheel arches, around tires and under eaves.
        const int N = ${mobile?4:7};
        vec2 dir = vec2(.927,.375);
        for(int i=0;i<N;i++){
          float t = (float(i)+.5)/float(N);
          float span = 1.35+farPixels*t*t;
          vec2 o = dir*pixel*span;
          float a = horizon(z-zAt(st+o),span*metres);
          float b = horizon(z-zAt(st-o),span*metres);
          sum += max(0.,a+b-.13);
          dir = mat2(-.7374,.6755,-.6755,-.7374)*dir;
        }
        return min(.67,sum*(1.08/float(N)))*(1.-smoothstep(28.,62.,z));
      }
      // Follow the reflection across the existing camera image. The sky
      // already in the puddle fills in beyond the view or on a miss.
      vec3 reflectPool(vec3 source,float mask,float z) {
        if (mask<.025 || z>36.) return source;
        vec2 scale = vec2(pixel.x/pixel.y,1.)*lens;
        vec3 point = vec3((st-.5)/scale,-1.)*z;
        vec3 r = reflect(normalize(point),up);
        float span = .075;
        for(int i=0; i<${mobile?10:17}; i++){
          vec3 test = point+r*span;
          vec2 uv = .5-scale*test.xy/test.z;
          if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) break;
          float difference = -test.z-zAt(uv);
          if(difference>=.012 && difference<.27+span*.27){
            float edge = min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
            // Refine the first intersection so far reflections don't separate
            // into horizontal bands when the camera moves.
            float nearT = max(0.,(span-.087)/${mobile?'1.47':'1.27'}), farT = span;
            for(int j=0; j<3; j++){
              float t = (nearT+farT)*.5;
              vec3 p = point+r*t;
              vec2 m = .5-scale*p.xy/p.z;
              if (-p.z>zAt(m)) { farT=t; uv=m; } else nearT=t;
            }
            vec3 hit = textureLod(picture,uv,0.).rgb;
            return mix(source,min(hit,vec3(3.)),mask*.72*smoothstep(0.,.05,edge));
          }
          span=span*${mobile?'1.47':'1.27'}+.087;
        }
        return source;
      }
      float lum(vec3 x){return sqrt(dot(x,vec3(.2126,.7152,.0722)));}
      void main(){
        vec4 raw = texture2D(picture,st);
        vec3 col = raw.rgb;
        vec3 a = texture2D(picture,st+pixel*vec2(-.65,.65)).rgb;
        vec3 b = texture2D(picture,st+pixel*.65).rgb;
        vec3 c = texture2D(picture,st-pixel*.65).rgb;
        vec3 d = texture2D(picture,st+pixel*vec2(.65,-.65)).rgb;
        float lo = min(lum(col),min(min(lum(a),lum(b)),min(lum(c),lum(d))));
        float hi = max(lum(col),max(max(lum(a),lum(b)),max(lum(c),lum(d))));
        float edge = smoothstep(.055,.21,(hi-lo)/(.48+hi));
        vec2 tangent = vec2(lum(c)+lum(d)-lum(a)-lum(b),lum(b)+lum(d)-lum(a)-lum(c));
        tangent = tangent / (max(abs(tangent.x),abs(tangent.y))+.002) * pixel;
        vec3 along = texture2D(picture,st+tangent*.73).rgb + texture2D(picture,st-tangent*.73).rgb;
        col = mix(col,(a+b+c+d+along*1.5)/7.,.78*edge);
        float z = zAt(st);
        col = reflectPool(col,1.-raw.a,z);
        col *= 1.-occlusion(z)*vec3(1.,.97,.90);
        vec3 glow = vec3(0.);
        vec2 v = vec2(1.,0.);
        for(int i=0;i<${mobile?4:8};i++){
          vec3 hot = texture2D(picture,st+v*pixel*(2.2+float(i)*1.12)).rgb;
          glow += clamp(hot-vec3(1.22),vec3(0.),vec3(6.));
          v = mat2(-.7374,.6755,-.6755,-.7374)*v;
        }
        col += glow*${mobile?'.035':'.018'};
        float vignette = dot(st-.5,st-.5);
        col *= (1.05-.62*vignette);
        gl_FragColor=vec4(max(vec3(0.),col),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  display.add(plane);
  renderer.info.autoReset = false;
  return function render() {
    renderer.info.reset();
    plane.material.uniforms.lens.value = .5/Math.tan(T.MathUtils.degToRad(camera.fov*.5));
    renderer.getDrawingBufferSize(size);
    if (size.x !== target.width || size.y !== target.height) {
      target.setSize(size.x,size.y);
      pixel.set(1/size.x,1/size.y);
    }
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    up.setFromMatrixColumn(camera.matrixWorldInverse,1);
    renderer.setRenderTarget(null);
    renderer.render(display,screen);
  };
}
