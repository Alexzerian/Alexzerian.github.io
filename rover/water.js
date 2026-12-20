import * as THREE from 'three';

export const WATER_BODIES = [
  {
    id: 'creek',
    kind: 'creek',
    points: [
      [-38, -28.5],
      [-22, -31.2],
      [-6, -33.8],
      [10, -36.4],
      [26, -39.0],
    ],
    width: 8.4,
    depth: 0.48,
  },
  {
    id: 'pond',
    kind: 'pond',
    x: 18.0,
    z: -66.0,
    rx: 13.6,
    rz: 9.4,
    depth: 0.54,
  },
];

function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const t = THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz), 0, 1);
  const dx = px - (ax + abx * t);
  const dz = pz - (az + abz * t);
  return Math.hypot(dx, dz);
}

export function waterSample(x, z) {
  let best = null;
  for (const body of WATER_BODIES) {
    if (body.kind === 'pond') {
      const dx = (x - body.x) / body.rx;
      const dz = (z - body.z) / body.rz;
      const d = Math.hypot(dx, dz);
      if (d < 1) {
        const edge = 1 - d;
        best = { body, cover: edge, depth: body.depth * Math.min(1, edge * 1.55) };
      }
    } else {
      let dist = 1e9;
      for (let i = 0; i < body.points.length - 1; i++) {
        const a = body.points[i];
        const b = body.points[i + 1];
        dist = Math.min(dist, distToSegment(x, z, a[0], a[1], b[0], b[1]));
      }
      if (dist < body.width * 0.5) {
        const edge = 1 - dist / (body.width * 0.5);
        const sample = { body, cover: edge, depth: body.depth * Math.min(1, edge * 1.4) };
        if (!best || sample.depth > best.depth) best = sample;
      }
    }
  }
  return best;
}

export function carveWaterBed(x, z, h) {
  const sample = waterSample(x, z);
  if (!sample) return h;
  const bank = THREE.MathUtils.smoothstep(sample.cover, 0, 0.22);
  return h - sample.depth * (0.35 + 0.65 * bank);
}

function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uTime: { value: 0 },
        uWake: { value: new THREE.Vector4(0, 0, 0, 0) },
        uSunDir: { value: new THREE.Vector3(0.35, 0.78, 0.42) },
      },
    ]),
    vertexShader: `
      attribute float waterAlpha;
      attribute float waterDepth;
      varying float vWaterAlpha;
      varying float vWaterDepth;
      varying vec3 vWaterPos;
      varying vec3 vWaterNormal;
      uniform float uTime;
      uniform vec4 uWake;
      #include <fog_pars_vertex>
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise21(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main() {
        vWaterAlpha = waterAlpha;
        vWaterDepth = waterDepth;
        vec3 transformed = position;
        vec4 baseWorld = modelMatrix * vec4(position, 1.0);
        vec2 wp = baseWorld.xz;
        float n1 = noise21(wp * 0.18 + vec2(uTime * 0.12, uTime * 0.08));
        float n2 = noise21(wp * 0.42 - vec2(uTime * 0.16, -uTime * 0.11));
        float wave = (n1 - 0.5) * 0.055 + (n2 - 0.5) * 0.028;
        vec2 wakeDelta = wp - uWake.xy;
        float wakeDist = length(wakeDelta);
        float wake = uWake.z * exp(-wakeDist * 0.18) * sin(wakeDist * 2.6 - uTime * 6.4);
        transformed.y += (wave + wake * 0.07) * waterAlpha;
        vec4 world = modelMatrix * vec4(transformed, 1.0);
        vWaterPos = world.xyz;
        vWaterNormal = normalize(vec3(wake * 0.18, 1.0, wake * 0.18));
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: `
      varying float vWaterAlpha;
      varying float vWaterDepth;
      varying vec3 vWaterPos;
      varying vec3 vWaterNormal;
      uniform float uTime;
      uniform vec4 uWake;
      uniform vec3 uSunDir;
      #include <fog_pars_fragment>
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise21(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      void main() {
        if (vWaterAlpha < 0.03) discard;
        vec3 viewDir = normalize(cameraPosition - vWaterPos);
        vec2 wp = vWaterPos.xz;
        float e = 0.35;
        float hL = noise21((wp - vec2(e, 0.0)) * 0.22 + vec2(uTime * 0.12, uTime * 0.08));
        float hR = noise21((wp + vec2(e, 0.0)) * 0.22 + vec2(uTime * 0.12, uTime * 0.08));
        float hD = noise21((wp - vec2(0.0, e)) * 0.22 + vec2(uTime * 0.12, uTime * 0.08));
        float hU = noise21((wp + vec2(0.0, e)) * 0.22 + vec2(uTime * 0.12, uTime * 0.08));
        float hL2 = noise21((wp - vec2(e, 0.0)) * 0.55 - vec2(uTime * 0.16, -uTime * 0.1));
        float hR2 = noise21((wp + vec2(e, 0.0)) * 0.55 - vec2(uTime * 0.16, -uTime * 0.1));
        float hD2 = noise21((wp - vec2(0.0, e)) * 0.55 - vec2(uTime * 0.16, -uTime * 0.1));
        float hU2 = noise21((wp + vec2(0.0, e)) * 0.55 - vec2(uTime * 0.16, -uTime * 0.1));
        vec3 n = normalize(vec3(
          (hL - hR) * 0.55 + (hL2 - hR2) * 0.28 + vWaterNormal.x,
          1.0,
          (hD - hU) * 0.55 + (hD2 - hU2) * 0.28 + vWaterNormal.z
        ));
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 2.6);
        float depthTint = clamp(vWaterDepth / 0.55, 0.0, 1.0);
        vec3 shallow = vec3(0.10, 0.24, 0.24);
        vec3 deep = vec3(0.02, 0.07, 0.10);
        vec3 waterCol = mix(shallow, deep, depthTint);
        waterCol = mix(waterCol, vec3(0.32, 0.48, 0.54), fresnel * 0.48);
        float spec = pow(max(dot(reflect(-normalize(uSunDir), n), viewDir), 0.0), 64.0);
        waterCol += vec3(0.92, 0.94, 0.90) * spec * 0.42;
        float foamNoise = noise21(vWaterPos.xz * 1.8 + uTime * 0.15);
        float foamEdge = smoothstep(0.28, 0.02, vWaterAlpha) * (0.35 + 0.45 * foamNoise);
        float wakeDist = length(vWaterPos.xz - uWake.xy);
        float wakeFoam = uWake.z * exp(-wakeDist * 0.32) * (0.25 + 0.35 * noise21(vWaterPos.xz * 2.4 - uTime));
        float foam = clamp(foamEdge + wakeFoam, 0.0, 0.75);
        waterCol = mix(waterCol, vec3(0.72, 0.80, 0.78), foam);
        float rippleShade = 0.92 + 0.08 * noise21(wp * 0.9 + uTime * 0.2);
        waterCol *= rippleShade;
        float alpha = vWaterAlpha * mix(0.52, 0.84, depthTint) * (0.86 + fresnel * 0.10);
        alpha = clamp(alpha + foam * 0.12, 0.0, 0.90);
        gl_FragColor = vec4(waterCol, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

export function createWater(scene, bedHeightAt) {
  const group = new THREE.Group();
  group.name = 'Water';
  const mat = makeWaterMaterial();

  const x0 = -48, x1 = 38, z0 = -80, z1 = -20;
  const cols = 148, rows = 104;
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cols - 1, rows - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const alpha = new Float32Array(pos.count);
  const depthAttr = new Float32Array(pos.count);
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    const sample = waterSample(x, z);
    if (!sample || sample.cover < 0.03) {
      pos.setY(i, bedHeightAt(x, z) - 0.45);
      alpha[i] = 0;
      depthAttr[i] = 0;
    } else {
      pos.setY(i, bedHeightAt(x, z) + sample.depth);
      alpha[i] = THREE.MathUtils.smoothstep(sample.cover, 0.01, 0.48);
      depthAttr[i] = sample.depth;
    }
  }
  geo.setAttribute('waterAlpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('waterDepth', new THREE.BufferAttribute(depthAttr, 1));
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, 0, cz);
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  mesh.name = 'WaterSurface';
  group.add(mesh);
  scene.add(group);
  return {
    group,
    meshes: [mesh],
    material: mat,
    update(time, wake = null) {
      mat.uniforms.uTime.value = time;
      if (wake) {
        mat.uniforms.uWake.value.set(wake.x, wake.z, wake.strength, 0);
      }
    },
  };
}
