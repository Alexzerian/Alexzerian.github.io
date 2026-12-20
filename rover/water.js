import * as THREE from 'three';

export const WATER_BODIES = [
  {
    id: 'river',
    kind: 'creek',
    points: [
      [-86, -34.5],
      [-62, -39.2],
      [-40, -43.8],
      [-20, -45.6],
      [-8, -43.8],
      [8, -44.8],
      [18, -44.0],
      [36, -41.2],
      [58, -44.6],
      [82, -40.4],
    ],
    width: 9.6,
    depth: 0.62,
  },
  {
    id: 'bog-pool-a',
    kind: 'pond',
    x: 58.0,
    z: 24.0,
    rx: 11.4,
    rz: 8.6,
    depth: 0.38,
  },
  {
    id: 'bog-pool-b',
    kind: 'pond',
    x: 50.5,
    z: 16.8,
    rx: 7.2,
    rz: 5.4,
    depth: 0.32,
  },
  {
    id: 'bog-pool-c',
    kind: 'pond',
    x: 64.5,
    z: 30.2,
    rx: 6.4,
    rz: 4.8,
    depth: 0.28,
  },
  {
    id: 'road-puddle',
    kind: 'pond',
    x: 27.2,
    z: 11.4,
    rx: 4.2,
    rz: 2.8,
    depth: 0.18,
  },
];

function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const t = THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / (abx * abx + abz * abz || 1), 0, 1);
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
        const sample = { body, cover: edge, depth: body.depth * Math.min(1, edge * 1.55) };
        if (!best || sample.depth > best.depth) best = sample;
      }
    } else {
      let dist = 1e9;
      for (let i = 0; i < body.points.length - 1; i++) {
        const a = body.points[i];
        const b = body.points[i + 1];
        dist = Math.min(dist, distToSegment(x, z, a[0], a[1], b[0], b[1]));
      }
      const half = body.width * 0.5;
      if (dist < half) {
        const edge = 1 - dist / half;
        const ford = THREE.MathUtils.smoothstep(Math.abs(x + 8), 10, 3);
        const depthScale = 1 - ford * 0.38;
        const sample = { body, cover: edge, depth: body.depth * depthScale * Math.min(1, edge * 1.4) };
        if (!best || sample.depth > best.depth) best = sample;
      }
    }
  }
  return best;
}

export function waterTableAt(x, z, groundY) {
  const sample = waterSample(x, z);
  if (sample) return groundY + sample.depth;
  if (x > 44 && x < 72 && z > 10 && z < 38) {
    return groundY + 0.10;
  }
  return groundY - 0.04;
}

export function carveWaterBed(x, z, h) {
  const sample = waterSample(x, z);
  if (!sample) return h;
  const bank = THREE.MathUtils.smoothstep(sample.cover, 0, 0.22);
  return h - sample.depth * (0.38 + 0.62 * bank);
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
        uSunDir: { value: new THREE.Vector3(0.28, 0.72, 0.38) },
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
        float wave = (n1 - 0.5) * 0.045 + (n2 - 0.5) * 0.022;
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
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 2.4);
        float depthTint = clamp(vWaterDepth / 0.55, 0.0, 1.0);
        vec3 shallow = vec3(0.12, 0.16, 0.13);
        vec3 deep = vec3(0.03, 0.05, 0.045);
        vec3 waterCol = mix(shallow, deep, depthTint);
        vec3 skyRefl = mix(vec3(0.38, 0.48, 0.52), vec3(0.72, 0.64, 0.46), pow(max(uSunDir.y, 0.0), 0.6));
        waterCol = mix(waterCol, skyRefl, fresnel * 0.70);
        float spec = pow(max(dot(reflect(-normalize(uSunDir), n), viewDir), 0.0), 64.0);
        waterCol += vec3(0.92, 0.86, 0.70) * spec * 0.42;
        float foamNoise = noise21(vWaterPos.xz * 1.8 + uTime * 0.15);
        float foamEdge = smoothstep(0.28, 0.02, vWaterAlpha) * (0.28 + 0.40 * foamNoise);
        float wakeDist = length(vWaterPos.xz - uWake.xy);
        float wakeFoam = uWake.z * exp(-wakeDist * 0.32) * (0.25 + 0.35 * noise21(vWaterPos.xz * 2.4 - uTime));
        float foam = clamp(foamEdge + wakeFoam, 0.0, 0.72);
        waterCol = mix(waterCol, vec3(0.46, 0.42, 0.32), foam * 0.7);
        float rippleShade = 0.92 + 0.08 * noise21(wp * 0.9 + uTime * 0.2);
        waterCol *= rippleShade;
        float alpha = vWaterAlpha * mix(0.58, 0.86, depthTint) * (0.86 + fresnel * 0.10);
        alpha = clamp(alpha + foam * 0.10, 0.0, 0.90);
        gl_FragColor = vec4(waterCol, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
}

function fillWaterMesh(mesh, bedHeightAt, x0, z0) {
  const pos = mesh.geometry.attributes.position;
  const alpha = mesh.geometry.attributes.waterAlpha;
  const depthAttr = mesh.geometry.attributes.waterDepth;
  const cx = mesh.position.x;
  const cz = mesh.position.z;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    const sample = waterSample(x, z);
    const ground = bedHeightAt(x, z);
    if (!sample || sample.cover < 0.03) {
      pos.setY(i, ground - 0.45);
      alpha.setX(i, 0);
      depthAttr.setX(i, 0);
    } else {
      pos.setY(i, ground + sample.depth);
      alpha.setX(i, THREE.MathUtils.smoothstep(sample.cover, 0.01, 0.48));
      depthAttr.setX(i, sample.depth);
    }
  }
  pos.needsUpdate = true;
  alpha.needsUpdate = true;
  depthAttr.needsUpdate = true;
}

function makeWaterPatch(x0, x1, z0, z1, cols, rows, bedHeightAt, mat) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cols - 1, rows - 1);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const alpha = new Float32Array(pos.count);
  const depthAttr = new Float32Array(pos.count);
  geo.setAttribute('waterAlpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('waterDepth', new THREE.BufferAttribute(depthAttr, 1));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) * 0.5, 0, (z0 + z1) * 0.5);
  mesh.receiveShadow = false;
  mesh.renderOrder = 2;
  fillWaterMesh(mesh, bedHeightAt);
  geo.computeVertexNormals();
  return mesh;
}

export function createWater(scene, bedHeightAt) {
  const group = new THREE.Group();
  group.name = 'Water';
  const mat = makeWaterMaterial();

  const river = makeWaterPatch(-92, 88, -56, -28, 168, 64, bedHeightAt, mat);
  river.name = 'RiverSurface';
  const bog = makeWaterPatch(40, 76, 8, 40, 72, 64, bedHeightAt, mat);
  bog.name = 'BogWater';
  const puddle = makeWaterPatch(22, 33, 8, 15, 28, 18, bedHeightAt, mat);
  puddle.name = 'RoadPuddle';

  const rutX0 = -100, rutX1 = 100, rutZ0 = -100, rutZ1 = 100;
  const rutCols = 121, rutRows = 121;
  const rutGeo = new THREE.PlaneGeometry(rutX1 - rutX0, rutZ1 - rutZ0, rutCols - 1, rutRows - 1);
  rutGeo.rotateX(-Math.PI / 2);
  const rutPos = rutGeo.attributes.position;
  const rutAlpha = new Float32Array(rutPos.count);
  const rutDepth = new Float32Array(rutPos.count);
  rutGeo.setAttribute('waterAlpha', new THREE.BufferAttribute(rutAlpha, 1));
  rutGeo.setAttribute('waterDepth', new THREE.BufferAttribute(rutDepth, 1));
  const ruts = new THREE.Mesh(rutGeo, mat);
  ruts.position.set(0, 0, 0);
  ruts.renderOrder = 3;
  ruts.name = 'FloodedRuts';
  ruts.visible = true;

  group.add(river, bog, puddle, ruts);
  scene.add(group);

  let rutTick = 0;
  const rutCX = 0;
  const rutCZ = 0;
  const rutCount = rutPos.count;
  const rutCell = (rutX1 - rutX0) / (rutCols - 1);
  const baseGround = new Float32Array(rutCount);
  const rutVertX = new Float32Array(rutCount);
  const rutVertZ = new Float32Array(rutCount);
  const standingSkip = new Uint8Array(rutCount);
  const boggyVert = new Uint8Array(rutCount);
  let rutCacheReady = false;
  function ensureRutCache() {
    if (rutCacheReady) return;
    for (let i = 0; i < rutCount; i++) {
      const x = rutPos.getX(i) + rutCX;
      const z = rutPos.getZ(i) + rutCZ;
      rutVertX[i] = x;
      rutVertZ[i] = z;
      baseGround[i] = bedHeightAt(x, z);
      const standing = waterSample(x, z);
      standingSkip[i] = standing && standing.cover > 0.2 ? 1 : 0;
      boggyVert[i] = x > 44 && x < 72 && z > 10 && z < 38 ? 1 : 0;
    }
    rutCacheReady = true;
  }
  let rutsReady = false;
  let lastRutMs = 0;
  let lastRutVerts = 0;

  function writeRutVertex(i, deform, pos, alpha, depthAttr) {
    const x = rutVertX[i];
    const z = rutVertZ[i];
    const ground = baseGround[i] + (deform ? deform.sample(x, z) : 0);
    if (standingSkip[i]) {
      pos.setY(i, ground - 0.4);
      alpha.setX(i, 0);
      depthAttr.setX(i, 0);
      return;
    }
    const rut = deform.rutDepth(x, z);
    const wet = deform.wetness(x, z);
    const boggy = boggyVert[i] === 1;
    const table = boggy ? 0.12 : wet > 0.35 ? 0.07 : 0.0;
    const fill = -rut - 0.04;
    if (fill > 0.035 && (wet > 0.2 || boggy) && table > 0) {
      const depth = Math.min(fill, table + Math.max(0, -rut) * 0.55);
      pos.setY(i, ground + depth);
      alpha.setX(i, THREE.MathUtils.clamp(depth / 0.12, 0.18, 0.82));
      depthAttr.setX(i, depth);
    } else {
      pos.setY(i, ground - 0.35);
      alpha.setX(i, 0);
      depthAttr.setX(i, 0);
    }
  }

  function updateFloodedRuts(heightFn, deform) {
    if (!deform) return;
    const t0 = performance.now();
    ensureRutCache();
    if (rutsReady && typeof deform.rutDirty === 'function' && !deform.rutDirty()) {
      lastRutMs = performance.now() - t0;
      lastRutVerts = 0;
      return;
    }
    const pos = ruts.geometry.attributes.position;
    const alpha = ruts.geometry.attributes.waterAlpha;
    const depthAttr = ruts.geometry.attributes.waterDepth;
    let verts = 0;
    if (!rutsReady) {
      for (let i = 0; i < rutCount; i++) writeRutVertex(i, deform, pos, alpha, depthAttr);
      verts = rutCount;
    } else {
      const box = deform.rutDirtyBounds();
      const pad = rutCell * 2 + 2.4;
      const x0 = box.x0 - pad;
      const x1 = box.x1 + pad;
      const z0 = box.z0 - pad;
      const z1 = box.z1 + pad;
      for (let i = 0; i < rutCount; i++) {
        const x = rutVertX[i];
        const z = rutVertZ[i];
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        writeRutVertex(i, deform, pos, alpha, depthAttr);
        verts++;
      }
    }
    pos.needsUpdate = true;
    alpha.needsUpdate = true;
    depthAttr.needsUpdate = true;
    rutsReady = true;
    if (typeof deform.clearRutDirty === 'function') deform.clearRutDirty();
    lastRutMs = performance.now() - t0;
    lastRutVerts = verts;
  }

  function updateFloodedRutsLegacy(heightFn, deform) {
    if (!deform) return 0;
    const t0 = performance.now();
    const pos = ruts.geometry.attributes.position;
    const alpha = ruts.geometry.attributes.waterAlpha;
    const depthAttr = ruts.geometry.attributes.waterDepth;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + rutCX;
      const z = pos.getZ(i) + rutCZ;
      const standing = waterSample(x, z);
      if (standing && standing.cover > 0.2) {
        pos.setY(i, heightFn(x, z) - 0.4);
        alpha.setX(i, 0);
        depthAttr.setX(i, 0);
        continue;
      }
      const rut = deform.rutDepth(x, z);
      const wet = deform.wetness(x, z);
      const boggy = x > 44 && x < 72 && z > 10 && z < 38;
      const table = boggy ? 0.12 : wet > 0.35 ? 0.07 : 0.0;
      const fill = -rut - 0.04;
      if (fill > 0.035 && (wet > 0.2 || boggy) && table > 0) {
        const ground = heightFn(x, z);
        const depth = Math.min(fill, table + Math.max(0, -rut) * 0.55);
        pos.setY(i, ground + depth);
        alpha.setX(i, THREE.MathUtils.clamp(depth / 0.12, 0.18, 0.82));
        depthAttr.setX(i, depth);
      } else {
        pos.setY(i, heightFn(x, z) - 0.35);
        alpha.setX(i, 0);
        depthAttr.setX(i, 0);
      }
    }
    pos.needsUpdate = true;
    alpha.needsUpdate = true;
    depthAttr.needsUpdate = true;
    return performance.now() - t0;
  }

  return {
    group,
    meshes: [river, bog, puddle, ruts],
    material: mat,
    setSunDir(dir) {
      if (dir) mat.uniforms.uSunDir.value.copy(dir);
    },
    update(time, wake = null, extra = null) {
      mat.uniforms.uTime.value = time;
      if (wake) {
        mat.uniforms.uWake.value.set(wake.x, wake.z, wake.strength, 0);
      }
      rutTick++;
      if (extra && extra.deform && extra.heightFn && (rutTick % 8 === 0 || extra.forceRuts)) {
        updateFloodedRuts(extra.heightFn, extra.deform);
      }
    },
    refreshBodies(bedFn) {
      fillWaterMesh(river, bedFn);
      fillWaterMesh(bog, bedFn);
      fillWaterMesh(puddle, bedFn);
    },
    updateFloodedRuts,
    updateFloodedRutsLegacy,
    rutStats() {
      return { lastRutMs, lastRutVerts, rutsReady, rutCount };
    },
  };
}
