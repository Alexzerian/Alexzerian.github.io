import * as T from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { bed, randomSource, SPAN } from './crossing.js';

// A periodic spectrum with a dominant eastward current and shorter cross chop.
// The green/red slopes and crest height are sampled at two drifting scales.
function rippleTexture() {
  const n = 256, bytes = new Uint8Array(n*n*4), random = randomSource(231);
  const levels = new Float32Array(n*n);
  for (let m = 0; m < 38; m++) {
    const dx = Math.round(1 + random() * 17), dz = Math.round((random()-.5)*58);
    const amp = 1 / Math.hypot(dx,dz), angle = random() * 6.28;
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
      levels[z*n+x] += amp * Math.sin((x*dx + z*dz) * 2*Math.PI/n + angle);
    }
  }
  const h = (x,z) => levels[(x & 255) + (z & 255)*n];
  for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
    const i = (z*n+x)*4;
    bytes[i] = T.MathUtils.clamp(128+550*(h(x-1,z)-h(x+1,z)),0,255);
    bytes[i+1] = T.MathUtils.clamp(128+500*(h(x,z-1)-h(x,z+1)),0,255);
    bytes[i+2] = T.MathUtils.clamp(128+h(x,z)*172,0,255);
    bytes[i+3] = 255;
  }
  const texture = new T.DataTexture(bytes,n,n);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

export function createRiver(scene, mobile, grain) {
  const geo = new T.PlaneGeometry(SPAN+420,286);
  const columns=SPAN*2+1;
  const depth = new Uint8Array(columns*529);
  for (let i=0; i<depth.length; i++) {
    const x=(i%columns-SPAN)*.5, z=(Math.floor(i/columns)-264)*.5;
    // One centimetre per step covers both the shore foam and the deepest pools.
    depth[i]=T.MathUtils.clamp(-bed(x,z)*100,0,255);
  }
  const bathymetry = new T.DataTexture(depth,columns,529,T.RedFormat);
  bathymetry.minFilter = bathymetry.magFilter = T.LinearFilter;
  bathymetry.needsUpdate = true;
  const mesh = new Water(geo, {
    waterNormals: rippleTexture(), textureWidth: mobile ? 384 : 704, textureHeight: mobile ? 216 : 396,
    fog: true, clipBias: .002,
  });
  mesh.name = 'RiverSurface';
  mesh.rotation.x = -Math.PI/2;
  mesh.renderOrder = 2;
  scene.add(mesh);
  const mat = mesh.material, uniforms = mat.uniforms;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.lights = false;
  uniforms.bathymetry = { value: bathymetry };
  uniforms.grain = { value: grain };
  uniforms.wake = { value: new T.Vector4() };
  uniforms.bearing = { value: new T.Vector2(0,-1) };
  mat.vertexShader = `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 point;
    #include <fog_pars_vertex>
    void main() {
      vec4 p = modelMatrix * vec4(position, 1.);
      point = p.xyz;
      projected = textureMatrix * p;
      vec4 mvPosition = viewMatrix * p;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  mat.fragmentShader = `
    uniform float time;
    uniform sampler2D normalSampler, mirrorSampler, grain, bathymetry;
    uniform vec3 sunDirection;
    uniform vec4 wake;
    uniform vec2 bearing;
    varying vec4 projected;
    varying vec3 point;
    #include <fog_pars_fragment>
    void main() {
      vec2 p = point.xz;
      float depth = texture2D(bathymetry, p * 2. / vec2(${columns}.,529.) + .5).r * 2.55;
      vec3 eyeDir = normalize(cameraPosition - point);
      vec2 flow = vec2(time * .81, .38 * sin(.13*p.x + p.y*.38));
      vec3 a = texture2D(normalSampler, (p-flow) * vec2(.095,.127)).rgb;
      vec3 b = texture2D(normalSampler, (p-flow*.64) * vec2(.243,.327) + .26*a.gb).rgb;
      vec4 foamTex = texture2D(grain, (p-flow) * vec2(.072,.269) + a.rg * .012);
      vec2 slope = (a.rg-.5)*.20 + (b.rg-.5)*.123;
      vec2 diff = p-wake.xy;
      float back = -dot(diff,bearing);
      float lateral = abs(dot(diff,vec2(-bearing.y,bearing.x)));
      float bow = abs(length(vec2(lateral,back*.56)) - wake.w);
      float lip = abs(lateral-wake.w-max(0.,back)*.24);
      float tail = smoothstep(-1.,1.,back)*(1.-smoothstep(2.,12.,back));
      float spray = wake.z * ((1.-smoothstep(.0,.64,bow)) + tail*(1.-smoothstep(.08,.98,lip)));
      slope += .22 * (b.rg-.5) * spray + .046 * sin(lip*11.-time*4.) * tail * wake.z;
      vec3 n = normalize(vec3(slope.x,1.,slope.y));
      float facing = clamp(dot(n,eyeDir),0.,1.);
      float fresnel = .045+.86*pow(1.-facing,3.4);
      vec2 uv = projected.xy / projected.w;
      vec3 mirror = texture2D(mirrorSampler,clamp(uv+slope*vec2(.13,.36),.002,.998)).rgb;
      vec3 tint = mix(vec3(.079,.121,.082),vec3(.009,.044,.046),smoothstep(.06,1.20,depth));
      tint *= 1. - .57*smoothstep(.95,1.95,depth);
      vec3 water = mix(tint, mirror * .88 + vec3(.008,.014,.021),fresnel);
      float sun = max(0.,dot(reflect(-eyeDir,n),normalize(sunDirection)));
      water += vec3(1.,.86,.63) * (.15*pow(sun,61.) + 4.6*pow(sun,560.));
      // Break up the shoreline and stretch the foam downstream of the hull.
      float curl = texture2D(grain,(p-flow*.67)*vec2(.35,.92)+a.gr*.085).a;
      float edge = (1.-smoothstep(.004,.095+.081*curl,depth)) * (.17+.67*curl);
      float froth = smoothstep(.36,.79,foamTex.a*.36+foamTex.r*.26+b.b*.18+curl*.34);
      float current = smoothstep(.77,.95,a.b*.4+foamTex.a*.54+foamTex.r*.2);
      float trail = max(0.,tail - smoothstep(.08,1.44,lateral))*wake.z;
      float foam = clamp((edge+spray*(.48+.67*curl)+trail*.17)*froth+current*.14,0.,.82);
      water = mix(water,vec3(.76,.80,.74),foam);
      float opacity = clamp(.19 + .72*smoothstep(.0,.86,depth)+fresnel*.62+foam,.10,.99);
      gl_FragColor = vec4(water,opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`;
  // Mirror the actual sky, banks and vehicles. Reuse the last reflected
  // frame at high refresh rates while keeping the ripples at screen rate.
  // The full, long water plane has a huge bounding sphere. A tight box
  // keeps the reflection pass out of frames looking inland.
  const bounds = new T.Box3(new T.Vector3(-SPAN/2-210,-.2,-143),new T.Vector3(SPAN/2+210,.2,143));
  const view = new T.Frustum(), projection = new T.Matrix4();
  const renderMirror = mesh.onBeforeRender;
  const last = new T.Vector3(Infinity,Infinity,Infinity);
  const q = new T.Quaternion();
  let stamp = -Infinity;
  mesh.onBeforeRender = (renderer, world, camera) => {
    const now = performance.now();
    if (now - stamp < (mobile ? 78 : 42) && last.distanceToSquared(camera.position) < .36 &&
        Math.abs(q.dot(camera.quaternion)) > .9996) return;
    stamp = now;
    last.copy(camera.position);
    q.copy(camera.quaternion);
    renderMirror(renderer,world,camera);
  };
  return {
    setView(camera) {
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      mesh.visible = view.intersectsBox(bounds);
    },
    setSunDir(dir) { uniforms.sunDirection.value.copy(dir); },
    update(t, vehicle) {
      uniforms.time.value = t;
      const { x,z, strength, yaw = Math.PI/2, width = 1.25, reverse } = vehicle;
      uniforms.wake.value.set(x,z,strength,width);
      uniforms.bearing.value.set(Math.cos(yaw),-Math.sin(yaw)).multiplyScalar(reverse ? -1 : 1);
    },
  };
}
