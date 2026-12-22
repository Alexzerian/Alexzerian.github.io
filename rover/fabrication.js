import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const up = new T.Vector3(0, 1, 0);
export const sides = [-1, 1];
export const tau = Math.PI * 2;

// Batch static pieces per material and moving part. Keep all articulation
// in the parent transform so that the physics rig never needs to deform a mesh.
export class Parts {
  constructor(palette) {
    this.palette = palette;
    this.bins = new Map();
  }
  add(key, geo, p = [0, 0, 0], rot = [0, 0, 0]) {
    const m = this.palette[key] || key;
    if (!m.isMaterial) throw new Error('Unknown material ' + key);
    if (geo.index) geo = geo.toNonIndexed();
    if (!geo.attributes.uv)
      geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(2 * geo.attributes.position.count), 2));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (rot.isQuaternion) geo.applyQuaternion(rot);
    else geo.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    geo.translate(...p);
    if (!this.bins.has(m)) this.bins.set(m, []);
    this.bins.get(m).push(geo);
  }
  box(key, p, size, bevel = 0, rot) {
    const g = bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new T.BoxGeometry(...size);
    this.add(key, g, p, rot);
  }
  rod(key, r, a, b, n = 8, r2 = r) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const axis = end.clone().sub(start);
    const g = new T.CylinderGeometry(r2, r, axis.length(), n);
    this.add(key, g, start.lerp(end, 0.5).toArray(), new T.Quaternion().setFromUnitVectors(up, axis.normalize()));
  }
  pipe(key, r, ps, n = 8) {
    for (let i = 1; i < ps.length; i++) this.rod(key, r, ps[i - 1], ps[i], n);
  }
  // Rows of a body shell, from rear to nose. Each ring has rolled shoulders,
  // an inset sill and independent roof width.
  hull(key, rows, bevel = 0.055) {
    const rings = rows.map(([x, lo, hi, w, t = w]) => {
      const b = Math.min(bevel, (hi - lo) * 0.4, w * 0.4, t * 0.4);
      return [
        [lo, -w + b],
        [lo, w - b],
        [lo + b, w],
        [hi - b, t],
        [hi, t - b],
        [hi, -t + b],
        [hi - b, -t],
        [lo + b, -w],
      ].map(([y, z]) => [x, y, z]);
    });
    const pos = [];
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1],
        b = rings[j];
      for (let i = 0; i < 8; i++) {
        const k = (i + 1) % 8;
        pos.push(...a[i], ...b[i], ...b[k], ...a[i], ...b[k], ...a[k]);
      }
    }
    const a = rings[0],
      b = rings.at(-1);
    for (let i = 1; i < 7; i++) pos.push(...a[0], ...a[i], ...a[i + 1], ...b[0], ...b[i + 1], ...b[i]);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    this.add(key, geo);
  }
  // A machined plate cut in side elevation, extruded across the vehicle.
  panel(key, z, depth, outline, bevel = 0.008) {
    const shape = new T.Shape(outline.map((v) => new T.Vector2(...v)));
    const b = Math.min(depth * 0.42, bevel);
    const geo = new T.ExtrudeGeometry(shape, {
      depth: depth - 2 * b,
      bevelEnabled: b > 0,
      bevelSegments: 1,
      bevelThickness: b,
      bevelSize: b,
      curveSegments: 4,
    });
    this.add(key, geo, [0, 0, z - depth / 2 + b]);
  }
  finish(parent, name, shadow = true) {
    for (const [m, gs] of this.bins) {
      const geo = gs.length === 1 ? gs[0] : mergeGeometries(gs);
      const mesh = new T.Mesh(geo, m);
      mesh.name = name + '_' + m.name;
      mesh.castShadow = shadow && !m.transparent;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.bins.clear();
    return parent;
  }
}

export function palette(defs) {
  const result = {};
  for (const [name, [color, metalness = 0.15, roughness = 0.48, extra = {}]] of Object.entries(defs)) {
    result[name] = new T.MeshStandardMaterial({ name, color, metalness, roughness, ...extra });
  }
  return result;
}

export function decal(root, text, w, h, p, rot, ink = '#edf2e7', base = '', italic = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.max(64, Math.round((512 * h) / w));
  const ctx = canvas.getContext('2d');
  if (base) {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, canvas.height);
  }
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = (italic ? 'italic ' : '') + '900 ' + Math.round(canvas.height * 1.02) + 'px Arial';
  ctx.fillText(text, 256, canvas.height * 0.54, 490);
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  const material = new T.MeshStandardMaterial({
    map,
    roughness: 0.67,
    metalness: 0.09,
    alphaTest: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const m = new T.Mesh(new T.PlaneGeometry(w, h), material);
  m.name = 'Mark_' + text;
  m.receiveShadow = true;
  m.position.set(...p);
  m.rotation.set(...rot);
  root.add(m);
  return m;
}
