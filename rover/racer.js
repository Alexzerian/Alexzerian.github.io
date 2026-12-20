import * as THREE from 'three';

const SPIN_FRONT = [
  'ftire', 'fbead', 'fgroove', 'frim_lip', 'frim_bar', 'frim_red',
  'fspoke', 'fhub', 'fnut', 'frotor',
];
const SPIN_REAR = [
  'rtire', 'rbead', 'rgroove', 'rrim_lip', 'rrim_bar', 'rrim_red',
  'rspoke', 'rhub', 'rnut', 'rrotor',
];
const FOLLOW_FRONT = ['fcalip', 'faxle'];
const FOLLOW_REAR = ['rcalip', 'raxle'];
const TIRE_MESHES = new Set(['ftire', 'rtire', 'fbead', 'rbead', 'fgroove', 'rgroove']);
const CHIN_MESHES = new Set(['chin_red', 'chin_ridge']);
const GLASS_MESHES = new Set(['windshield', 'side_glass']);
const LENS_MESHES = new Set(['hl_lens']);
const PAINT_MESHES = new Set([
  'door_body', 'hood_main', 'hood_ridge', 'roof', 'apillar', 'roof_rail', 'qtr_badge',
]);
const HIDDEN_PREFIX = 'bg_pillar';

const WHEELS = [
  { tag: 'FL', axle: 'F', side: 'L', zSign: -1, sd: 1, tire: 'ftire' },
  { tag: 'FR', axle: 'F', side: 'R', zSign: 1, sd: 1, tire: 'ftire' },
  { tag: 'RL', axle: 'R', side: 'L', zSign: -1, sd: 0, tire: 'rtire' },
  { tag: 'RR', axle: 'R', side: 'R', zSign: 1, sd: 0, tire: 'rtire' },
];

function sideOf(zSign, z) {
  return zSign < 0 ? z < 0 : z >= 0;
}

function splitGeometryBySide(geometry, zSign) {
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const triCount = index ? index.count / 3 : pos.count / 3;
  const kept = [];
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    const cz = (pos.getZ(i0) + pos.getZ(i1) + pos.getZ(i2)) / 3;
    if (sideOf(zSign, cz)) kept.push(i0, i1, i2);
  }
  const geo = geometry.clone();
  geo.setIndex(kept);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function indexedBounds(geometry) {
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  if (index) {
    const seen = new Set();
    for (let i = 0; i < index.count; i++) {
      const id = index.getX(i);
      if (seen.has(id)) continue;
      seen.add(id);
      v.fromBufferAttribute(pos, id);
      box.expandByPoint(v);
    }
  } else {
    box.setFromBufferAttribute(pos);
  }
  const center = new THREE.Vector3();
  box.getCenter(center);
  return { box, center };
}

function copyMesh(source, geometry, name) {
  const mesh = new THREE.Mesh(geometry, source.material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;
  return mesh;
}

function disposeObject(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry?.dispose?.();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) mat?.dispose?.();
    }
  });
}

function physicalFrom(mat, extras = {}) {
  const pbr = mat || {};
  const phys = new THREE.MeshPhysicalMaterial({
    name: pbr.name || '',
    color: pbr.color ? pbr.color.clone() : new THREE.Color(0x888888),
    metalness: pbr.metalness ?? 0.1,
    roughness: pbr.roughness ?? 0.5,
    clearcoat: pbr.clearcoat ?? 0,
    clearcoatRoughness: pbr.clearcoatRoughness ?? 0.18,
    envMapIntensity: extras.envMapIntensity ?? 1.05,
    transparent: extras.transparent ?? !!pbr.transparent,
    opacity: extras.opacity ?? (pbr.opacity ?? 1),
    side: extras.side ?? THREE.FrontSide,
  });
  if (extras.color != null) phys.color = new THREE.Color(extras.color);
  if (extras.metalness != null) phys.metalness = extras.metalness;
  if (extras.roughness != null) phys.roughness = extras.roughness;
  if (extras.clearcoat != null) phys.clearcoat = extras.clearcoat;
  if (extras.clearcoatRoughness != null) phys.clearcoatRoughness = extras.clearcoatRoughness;
  if (extras.transmission != null) phys.transmission = extras.transmission;
  if (extras.ior != null) phys.ior = extras.ior;
  if (extras.thickness != null) phys.thickness = extras.thickness;
  if (extras.attenuationColor) phys.attenuationColor = new THREE.Color(extras.attenuationColor);
  if (extras.attenuationDistance != null) phys.attenuationDistance = extras.attenuationDistance;
  return phys;
}

export function upgradeRacerMaterials(root) {
  const cache = new Map();
  const upgraded = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const name = obj.name || '';
    const key = `${src?.uuid || 'none'}::${name}`;
    if (cache.has(key)) {
      obj.material = cache.get(key);
      return;
    }
    let next;
    if (TIRE_MESHES.has(name)) {
      next = physicalFrom(src, {
        color: 0x0b0b0c,
        metalness: 0.0,
        roughness: 0.92,
        clearcoat: 0.04,
        clearcoatRoughness: 0.7,
        envMapIntensity: 0.35,
      });
    } else if (CHIN_MESHES.has(name)) {
      next = physicalFrom(src, {
        color: 0xb84324,
        metalness: 0.04,
        roughness: 0.46,
        clearcoat: 0.14,
        clearcoatRoughness: 0.34,
        envMapIntensity: 0.82,
      });
    } else if (GLASS_MESHES.has(name)) {
      next = physicalFrom(src, {
        color: 0x0a1014,
        metalness: 0.08,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.72,
        transmission: 0.18,
        ior: 1.45,
        thickness: 0.04,
        envMapIntensity: 1.45,
        side: THREE.DoubleSide,
      });
    } else if (LENS_MESHES.has(name)) {
      next = physicalFrom(src, {
        color: 0xdfe6ea,
        metalness: 0.0,
        roughness: 0.04,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.55,
        transmission: 0.55,
        ior: 1.5,
        envMapIntensity: 1.3,
      });
    } else if (PAINT_MESHES.has(name)) {
      next = physicalFrom(src, {
        color: 0xa7b09a,
        metalness: 0.03,
        roughness: 0.50,
        clearcoat: 0.10,
        clearcoatRoughness: 0.36,
        envMapIntensity: 0.92,
      });
    } else {
      const isMetal = (src?.metalness ?? 0) > 0.45;
      next = physicalFrom(src, {
        envMapIntensity: isMetal ? 1.15 : 0.92,
        clearcoat: src?.clearcoat ?? (isMetal ? 0.12 : 0),
      });
      if (!isMetal && next.roughness < 0.22 && next.metalness < 0.2) {
        next.roughness = Math.max(next.roughness, 0.28);
      }
    }
    cache.set(key, next);
    obj.material = next;
    upgraded.push(next);
  });
  return upgraded;
}

function hideBackground(root) {
  const remove = [];
  root.traverse((obj) => {
    if (obj.name && obj.name.startsWith(HIDDEN_PREFIX)) remove.push(obj);
  });
  for (const obj of remove) {
    obj.parent?.remove(obj);
    disposeObject(obj);
  }
}

function collectNamed(root) {
  const nodes = {};
  root.traverse((o) => {
    if (o.name) nodes[o.name] = o;
  });
  return nodes;
}

export function prepareRacer(scene) {
  hideBackground(scene);
  upgradeRacerMaterials(scene);

  const nodes = collectNamed(scene);
  const corners = [];

  for (const wheel of WHEELS) {
    const tireSrc = nodes[wheel.tire];
    if (!tireSrc) throw new Error('Missing racer tire mesh ' + wheel.tire);
    const tireGeo = splitGeometryBySide(tireSrc.geometry, wheel.zSign);
    const { box, center } = indexedBounds(tireGeo);
    const radius = Math.max(0.2, (box.max.y - box.min.y) * 0.5);

    const pivot = new THREE.Group();
    pivot.name = 'WheelPivot_' + wheel.tag;
    pivot.position.copy(center);
    scene.add(pivot);

    const spin = new THREE.Group();
    spin.name = 'WheelSpin_' + wheel.tag;
    pivot.add(spin);

    const spinNames = wheel.axle === 'F' ? SPIN_FRONT : SPIN_REAR;
    const followNames = wheel.axle === 'F' ? FOLLOW_FRONT : FOLLOW_REAR;

    for (const part of spinNames) {
      const src = nodes[part];
      if (!src) continue;
      const geo = splitGeometryBySide(src.geometry, wheel.zSign);
      geo.translate(-center.x, -center.y, -center.z);
      spin.add(copyMesh(src, geo, part + '_' + wheel.side));
    }
    for (const part of followNames) {
      const src = nodes[part];
      if (!src) continue;
      const geo = splitGeometryBySide(src.geometry, wheel.zSign);
      geo.translate(-center.x, -center.y, -center.z);
      pivot.add(copyMesh(src, geo, part + '_' + wheel.side));
    }

    corners.push({
      tag: wheel.tag,
      axle: wheel.axle,
      side: wheel.side,
      sd: wheel.sd,
      s: wheel.side === 'L' ? 1 : -1,
      xw: center.x,
      zw: center.z,
      restY: center.y,
      radius,
      pivot,
      spin,
      center: center.clone(),
    });
  }

  const removeNames = new Set([
    ...SPIN_FRONT, ...SPIN_REAR, ...FOLLOW_FRONT, ...FOLLOW_REAR,
  ]);
  for (const name of removeNames) {
    const src = nodes[name];
    if (!src) continue;
    src.parent?.remove(src);
    src.geometry?.dispose?.();
  }

  scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return {
    root: scene,
    corners,
    applyPose(dz, steer, spinAngles) {
      for (let i = 0; i < corners.length; i++) {
        const c = corners[i];
        c.pivot.position.set(c.center.x, c.center.y + dz[i], c.center.z);
        c.pivot.rotation.set(0, c.sd ? steer : 0, 0);
        c.spin.rotation.set(0, 0, -spinAngles[i]);
      }
    },
  };
}

export function racerWheelLabels() {
  return WHEELS.map((w) => w.tag);
}
