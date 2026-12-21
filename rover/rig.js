import * as THREE from 'three';

export const WX = [1.6, 0.0, -1.6];
export const STEER_DIR = { 1.6: 1, 0.0: 0, '-1.6': -1 };
export const PIV_Y = 0.5;
export const ARM_L = 0.53;
export const KP_Y = 1.03;
export const UP_Z = -0.05;
export const LO_Z = -0.45;
export const WZ = -0.25;
export const WOFF = 0.22;
export const R = 0.55;
export const SH_TOP = [0.6, 0.52];
export const SH_ARM = [0.33, 0.045];
export const DZ_MIN = -0.15;
export const DZ_MAX = 0.22;
export const SH_LOW_PERCH = 0.126;
export const SH_UP_PERCH = 0.062;
export const SPRING_REST = 0.4;

const XAX = new THREE.Vector3(1, 0, 0);
const _n = new THREE.Vector3();
const _u = new THREE.Vector3();
const _v = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _d = new THREE.Vector3();
const _pl = new THREE.Vector3();
const _pu = new THREE.Vector3();
const _K = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export const CORNERS = [];
for (const xw of WX) {
  for (const s of [1, -1]) {
    const axle = xw === 1.6 ? 'F' : xw === 0 ? 'M' : 'R';
    const tag = `${axle}_${s > 0 ? 'L' : 'R'}`;
    CORNERS.push({
      xw,
      s,
      sd: xw === 1.6 ? 1 : xw === 0 ? 0 : -1,
      tag,
      index: CORNERS.length,
    });
  }
}

function frameFrom(n, u, quat) {
  _n.copy(n).normalize();
  _u.copy(u).addScaledVector(_n, -u.dot(_n));
  if (_u.lengthSq() < 1e-10) {
    _u.set(0, 1, 0).addScaledVector(_n, -_n.y);
  }
  _u.normalize();
  _v.crossVectors(_n, _u).normalize();
  _basis.makeBasis(_u, _v, _n);
  quat.setFromRotationMatrix(_basis);
}

function setPose(obj, px, py, pz, quat, sx = 1, sy = 1, sz = 1) {
  obj.position.set(px, py, pz);
  obj.quaternion.copy(quat);
  obj.scale.set(sx, sy, sz);
}

export function collectRig(root) {
  const nodes = {};
  root.traverse((o) => {
    if (o.name) nodes[o.name] = o;
  });
  const rover = nodes.Rover || root;
  const corners = CORNERS.map((c) => ({
    ...c,
    ua: nodes['UpperArm_' + c.tag],
    la: nodes['LowerArm_' + c.tag],
    kn: nodes['Knuckle_' + c.tag],
    wh: nodes['Wheel_' + c.tag],
    sl: nodes['ShockLow_' + c.tag],
    su: nodes['ShockUp_' + c.tag],
    sp: nodes['Spring_' + c.tag],
    hs: nodes['Halfshaft_' + c.tag],
    tr: nodes['TieRod_' + c.tag] || null,
    bl: nodes['BrakeLine_' + c.tag] || null,
  }));
  for (const c of corners) {
    for (const key of ['ua', 'la', 'kn', 'wh', 'sl', 'su', 'sp', 'hs']) {
      if (!c[key]) throw new Error('Missing rig node for ' + c.tag + ' ' + key);
    }
    if (c.bl) c.bl.visible = false;
  }
  return { rover, nodes, corners };
}

export function wheelCenterBlender(c, dz, steer, out) {
  const th = Math.asin(THREE.MathUtils.clamp(dz / ARM_L, -0.95, 0.95));
  const ky = c.s * (PIV_Y + ARM_L * Math.cos(th));
  const kz = WZ + ARM_L * Math.sin(th);
  const cs = Math.cos(steer);
  const sn = Math.sin(steer);
  const ox = 0;
  const oy = c.s * WOFF;
  out.set(c.xw + ox * cs - oy * sn, ky + ox * sn + oy * cs, kz);
  return out;
}

export function applyCornerPose(c, dz, steer, spin) {
  const th = Math.asin(THREE.MathUtils.clamp(dz / ARM_L, -0.95, 0.95));
  const armQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), c.s * th);
  setPose(c.ua, c.xw, c.s * PIV_Y, UP_Z, armQ);
  setPose(c.la, c.xw, c.s * PIV_Y, LO_Z, armQ);

  _K.set(c.xw, c.s * (PIV_Y + ARM_L * Math.cos(th)), WZ + ARM_L * Math.sin(th));
  const knQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), steer);
  setPose(c.kn, _K.x, _K.y, _K.z, knQ);

  c.wh.rotation.set(0, spin, 0);
  c.wh.position.set(0, c.s * WOFF, 0);
  c.wh.quaternion.setFromEuler(c.wh.rotation);
  c.wh.scale.set(1, 1, 1);

  const armM = new THREE.Matrix4().compose(
    new THREE.Vector3(c.xw, c.s * PIV_Y, UP_Z),
    armQ,
    new THREE.Vector3(1, 1, 1)
  );
  _pl.set(0, c.s * SH_ARM[0], SH_ARM[1]).applyMatrix4(armM);
  _pu.set(c.xw, c.s * SH_TOP[0], SH_TOP[1]);
  _d.subVectors(_pu, _pl);
  const L = _d.length();
  const shockQ = new THREE.Quaternion();
  frameFrom(_d, XAX, shockQ);
  setPose(c.sl, _pl.x, _pl.y, _pl.z, shockQ);
  const upQ = new THREE.Quaternion();
  frameFrom(_d.clone().negate(), XAX, upQ);
  setPose(c.su, _pu.x, _pu.y, _pu.z, upQ);

  const ls = Math.max(0.08, L - SH_LOW_PERCH - SH_UP_PERCH);
  const springPos = _pl.clone().addScaledVector(_d.clone().normalize(), SH_LOW_PERCH);
  setPose(c.sp, springPos.x, springPos.y, springPos.z, shockQ, 1, 1, ls / SPRING_REST);

  const knM = new THREE.Matrix4().compose(_K, knQ, new THREE.Vector3(1, 1, 1));
  _a.set(c.xw, c.s * 0.32, WZ);
  _b.set(0, c.s * 0.05, 0).applyMatrix4(knM);
  _d.subVectors(_b, _a);
  const hsQ = new THREE.Quaternion();
  frameFrom(_d, XAX, hsQ);
  setPose(c.hs, _a.x, _a.y, _a.z, hsQ, 1, 1, Math.max(0.05, _d.length()));

  if (c.tr && c.sd) {
    _a.set(c.xw + c.sd * 0.2, c.s * 0.31, -0.15);
    _b.set(c.sd * 0.2, c.s * 0.075, 0.065).applyMatrix4(knM);
    _d.subVectors(_b, _a);
    const trQ = new THREE.Quaternion();
    frameFrom(_d, XAX, trQ);
    setPose(c.tr, _a.x, _a.y, _a.z, trQ, 1, 1, Math.max(0.05, _d.length()));
  }

  return {
    shockLen: L,
    knuckle: _K.clone(),
    brake: brakePoints(c, knM),
  };
}

function brakePoints(c, knM) {
  const cx = c.sd >= 0 ? -0.18 : 0.18;
  const p0 = new THREE.Vector3(c.xw + cx * 0.6, c.s * 0.415, 0.05);
  const p3 = new THREE.Vector3(cx * 0.95, c.s * 0.1, 0.205).applyMatrix4(knM);
  const p1 = p0.clone().add(new THREE.Vector3(0, c.s * 0.18, 0.02));
  const p2 = p3.clone().add(new THREE.Vector3(0, -c.s * 0.16, 0.1));
  return [p0, p1, p2, p3];
}

export function makeBrakeLines(parent) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x66666b,
    metalness: 1,
    roughness: 0.48,
  });
  return CORNERS.map((c) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.name = 'BrakeTube_' + c.tag;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  });
}

// Update the six hoses in place. A frame counter in the corner loop used
// to skip the same three corners forever. Keep each tube's topology stable.
const segments = 16,
  sides = 6;
const tangent = new THREE.Vector3(),
  previous = new THREE.Vector3();
const point = new THREE.Vector3(),
  next = new THREE.Vector3();
const right = new THREE.Vector3(),
  up = new THREE.Vector3();
const cosRing = Array.from({ length: sides + 1 }, (_, i) => Math.cos((i * 2 * Math.PI) / sides));
const sinRing = Array.from({ length: sides + 1 }, (_, i) => Math.sin((i * 2 * Math.PI) / sides));

export function updateBrakeLine(mesh, points) {
  const data = mesh.userData;
  if (!data.hose) {
    data.hose = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
    const geo = new THREE.TubeGeometry(data.hose, segments, 0.006, sides, false);
    geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    geo.attributes.normal.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.dispose();
    mesh.geometry = geo;
    data.last = points.map((p) => p.clone());
  } else if (points.every((p, i) => p.distanceToSquared(data.last[i]) < 1e-9)) {
    return;
  }
  points.forEach((p, i) => data.last[i].copy(p));
  const curve = data.hose;
  curve.points = points;
  const { position, normal } = mesh.geometry.attributes;
  previous.copy(points[0]);
  point.copy(previous);
  right.set(1, 0, 0);
  for (let i = 0; i <= segments; i++) {
    curve.getPoint(Math.min(1, (i + 1) / segments), next);
    tangent.subVectors(next, previous).normalize();
    if (Math.abs(right.dot(tangent)) > 0.99) right.set(0, 1, 0);
    up.crossVectors(tangent, right).normalize();
    right.crossVectors(up, tangent).normalize();
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      const a = cosRing[j],
        b = sinRing[j];
      const x = right.x * a + up.x * b,
        y = right.y * a + up.y * b,
        z = right.z * a + up.z * b;
      normal.setXYZ(k, x, y, z);
      position.setXYZ(k, point.x + 0.006 * x, point.y + 0.006 * y, point.z + 0.006 * z);
    }
    previous.copy(point);
    point.copy(next);
  }
  position.needsUpdate = normal.needsUpdate = true;
}
