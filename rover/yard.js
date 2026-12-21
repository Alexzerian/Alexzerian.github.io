import * as T from 'three';
import { Parts, palette, sides, decal, tau } from './fabrication.js';

function stock(timber) {
  return {
    ...palette({
      coal: [0x202726, 0.37, 0.69],
      zinc: [0x80857b, 0.65, 0.45],
      oxide: [0x913e27, 0.4, 0.65],
      dark: [0x362920, 0.01, 0.87],
      board: [0x805233, 0.01, 0.84],
      cut: [0xc19663, 0.02, 0.83],
      cream: [0xe6d8b1, 0.05, 0.62],
      stripe: [0xf3a62e, 0.16, 0.46],
      roof: [0x344847, 0.41, 0.62],
      foot: [0x807d70, 0.02, 0.89],
      pane: [0x314044, 0.41, 0.27],
      glow: [0xc68841, 0.1, 0.46, { emissive: 0xba6d25, emissiveIntensity: 0.69 }],
    }),
    timber,
  };
}

// The sawmill sits inside the 7.4 by 5.2 metre footprint used by the collision system.
export function sawmill(parent, site, y, timber) {
  const root = new T.Group();
  root.position.set(site.x, y, site.z);
  root.name = 'Sawmill';
  parent.add(root);
  const b = new Parts(stock(timber));
  b.box('foot', [0, -0.14, 0], [7.4, 1.06, 5.2]);
  b.box('dark', [0, 1.813, 0], [7.31, 3.058, 5.111]);
  for (const s of sides) {
    // Alternating boards, beams and a working pair of sliding doors on each long wall.
    for (let j = -19; j <= 19; j++) {
      b.box(j % 3 ? 'timber' : 'board', [j * 0.184, 1.792, s * 2.566], [0.175, 2.864, 0.058]);
    }
    for (let j = -13; j <= 13; j++)
      b.box(j % 3 ? 'board' : 'timber', [s * 3.664, 1.79, j * 0.184], [0.066, 2.88, 0.175]);
    for (const x of [-3.597, -1.44, 1.44, 3.597]) b.box('dark', [x, 1.709, s * 2.588], [0.15, 3.09, 0.155]);
    for (const h of [0.371, 3.227]) b.box('cut', [0, h, s * 2.602], [7.456, 0.132, 0.126]);
    b.box('coal', [0, 2.914, s * 2.679], [3.807, 0.114, 0.095]);
    for (const d of sides) {
      const x = d * 0.668;
      b.box('oxide', [x, 1.464, s * 2.629], [1.319, 2.681, 0.08]);
      for (let j = -3; j <= 3; j++) b.box('dark', [x + j * 0.17, 1.45, s * 2.675], [0.015, 2.58, 0.017]);
      for (const h of [0.258, 1.468, 2.659]) b.box('board', [x, h, s * 2.702], [1.28, 0.095, 0.055]);
      for (const k of [-1, 1])
        b.box('cut', [x, 1.465 + k * 0.59, s * 2.71], [1.64, 0.069, 0.051], 0, [0, 0, k * d * 0.77]);
      b.box('coal', [d * 0.144, 1.289, s * 2.74], [0.063, 0.316, 0.077]);
      b.rod('zinc', 0.091, [d * 0.991, 2.87, s * 2.707], [d * 0.991, 2.87, s * 2.767], 12);
      for (const axis of [0, 1]) {
        const side = (key, offset, py, w, h, t) => {
          const p = axis ? [s * (3.712 + offset), py, d * 1.273] : [d * 2.486, py, s * (2.618 + offset)];
          b.box(key, p, axis ? [t, h, w] : [w, h, t]);
        };
        side('dark', 0, 1.976, 1.701, 1.372, 0.117);
        side(axis ? 'pane' : 'glow', 0.069, 1.976, 1.543, 1.193, 0.027);
        side('cream', 0.086, 1.976, 1.581, 0.048, 0.037);
        side('cut', 0.08, 1.283, 1.849, 0.098, 0.242);
        for (const j of [-1, 0, 1]) {
          const pos = axis ? [s * 3.804, 1.978, d * 1.273 + j * 0.38] : [d * 2.486 + j * 0.38, 1.978, s * 2.708];
          b.box('cream', pos, [0.037, 1.215, 0.037]);
        }
      }
    }
    // Timber gables, folded eaves, raised standing seams and rain gutter.
    const gable = new T.Shape(
      [
        [-2.58, 3.208],
        [2.58, 3.208],
        [0, 4.704],
      ].map((p) => new T.Vector2(...p))
    );
    b.add(
      'board',
      new T.ExtrudeGeometry(gable, { depth: 0.114, bevelEnabled: false }),
      [s * 3.586, 0, 0],
      [0, (s * Math.PI) / 2, 0]
    );
    const a = Math.atan2(1.57, 2.924);
    b.box('roof', [0, 3.938, s * 1.462], [7.995, 0.136, 3.343], 0, [s * a, 0, 0]);
    for (let j = -11; j <= 11; j++)
      b.box('zinc', [j * 0.352, 4.021, s * 1.46], [0.027, 0.045, 3.354], 0, [s * a, 0, 0]);
    b.box('coal', [0, 3.131, s * 2.937], [8.008, 0.17, 0.122]);
    for (const d of sides) b.box('oxide', [d * 3.986, 3.903, s * 1.454], [0.084, 0.204, 3.36], 0, [s * a, 0, 0]);
    b.box('oxide', [s * 3.736, 3.334, 0], [0.104, 0.83, 3.64], 0.025);
    decal(
      root,
      'IRONSTRIDER   /   MILL    04',
      3.43,
      0.422,
      [s * 3.798, 3.353, 0],
      [0, (s * Math.PI) / 2, 0],
      '#ffe9bd'
    );
    b.rod('coal', 0.067, [s * 3.486, 0.21, 2.64], [s * 3.486, 3.19, 2.64]);
  }
  b.box('zinc', [0, 4.785, 0], [8.131, 0.136, 0.215]);
  // Stack, rain cap and vents.
  const stack = (key, r, lo, hi, r2 = r) => b.rod(key, r, [2.4, lo, -1.4], [2.4, hi, -1.4], 14, r2);
  stack('oxide', 0.367, 3.55, 5.314, 0.319);
  stack('coal', 0.29, 5.279, 6.618, 0.259);
  for (const h of [4.351, 5.284, 6.36, 6.586]) stack('zinc', h < 5.4 ? 0.375 : 0.304, h, h + 0.074);
  stack('dark', 0.089, 6.61, 6.859);
  stack('oxide', 0.387, 6.846, 7.01, 0.057);
  for (const x of [-2.403, -1.588]) {
    b.box('coal', [x, 4.387, 0.784], [0.631, 0.565, 0.668]);
    for (let j = 0; j < 4; j++) b.box('zinc', [x, 4.348 + j * 0.083, 1.139], [0.664, 0.026, 0.095]);
    b.box('oxide', [x, 4.722, 0.784], [0.77, 0.117, 0.804]);
  }
  b.finish(root, 'Mill');
}

export function bridgeWorks(parent, bridge, top, timber) {
  const root = new T.Group();
  root.name = 'Trestle';
  parent.add(root);
  root.position.set(bridge.x, top, bridge.z);
  const b = new Parts(stock(timber)),
    half = bridge.length / 2;
  for (const s of sides) {
    const x = s * (bridge.w * 0.5 - 0.08);
    b.box('coal', [x, -0.193, 0], [0.215, 0.344, bridge.length]);
    for (const y of [0.144, 0.754]) b.box('timber', [x, y, 0], [0.132, 0.145, bridge.length]);
    for (let j = -4; j <= 4; j++) {
      const z = j * half * 0.23;
      b.box('dark', [x, 0.177, z], [0.192, 1.395, 0.194]);
      b.box('zinc', [x, 0.862, z], [0.239, 0.071, 0.237]);
      b.box('coal', [x, 0.071, z], [0.219, 0.396, 0.224]);
      for (const y of [0.166, 0.748]) b.rod('zinc', 0.031, [x - 0.135, y, z], [x + 0.135, y, z], 8);
      if (j < 4)
        b.box('oxide', [x, 0.437, z + half * 0.115], [0.087, 0.089, 1.507], 0, [j % 2 ? 0.413 : -0.413, 0, 0]);
      if (Math.abs(j) === 4) {
        b.box('coal', [x, 0.518, z + Math.sign(j) * 0.116], [0.263, 0.628, 0.063]);
        for (const k of [-1, 0, 1])
          b.box('stripe', [x, 0.518 + k * 0.177, z + Math.sign(j) * 0.153], [0.252, 0.081, 0.016], 0, [
            0,
            0,
            s * 0.376,
          ]);
      }
    }
    for (const z of [-4.17, 0, 4.17]) {
      b.rod('timber', 0.172, [x, -2.25, z], [x, -0.243, z], 9);
      b.rod('dark', 0.094, [x, -1.461, z], [x * 0.55, -0.323, z], 8);
      if (s > 0) b.box('timber', [0, -0.235, z], [5.829, 0.258, 0.24]);
    }
    b.box('foot', [0, -0.559, s * (half - 0.131)], [5.847, 0.922, 0.411]);
    for (let j = 0; j < 16; j++) {
      const z = -half + ((j + 0.5) * bridge.length) / 16;
      b.rod('coal', 0.043, [s * 2.427, -0.01, z], [s * 2.427, 0.009, z], 7);
    }
  }
  b.finish(root, 'Rail');
}

export function wayfinding(group, marks, heightAt) {
  const b = new Parts(stock());
  for (const [i, m] of marks.entries()) {
    const { x, z, yaw } = m,
      y = heightAt(x, z);
    const at = (u, h, v) => [
      x + Math.cos(yaw) * u + Math.sin(yaw) * v,
      y + h,
      z + Math.cos(yaw) * v - Math.sin(yaw) * u,
    ];
    const rot = [0, yaw, 0];
    b.box('dark', at(0, 1, 0), [0.139, 2.32, 0.139], 0, rot);
    b.box('zinc', at(0, 0.182, 0), [0.166, 0.477, 0.167], 0, rot);
    b.box('coal', at(0, 1.85, 0), [2.015, 0.693, 0.15], 0.036, rot);
    b.box('cream', at(0, 1.85, 0), [1.95, 0.643, 0.161], 0.034, rot);
    const color = '#' + m.color.toString(16).padStart(6, '0');
    for (const s of sides) {
      const label = decal(
        group,
        m.label,
        1.903,
        0.585,
        at(0, 1.85, 0.086 * s),
        [0, yaw + (s < 0 ? Math.PI : 0), 0],
        [4, 5, 7].includes(i) ? '#151c1d' : '#fff1d3',
        color
      );
      label.name = 'Route_' + i + '_' + s;
      if (s > 0) for (const h of [1.152, 1.351]) b.box('stripe', at(0, h, 0), [0.148, 0.074, 0.15], 0, rot);
    }
  }
  b.finish(group, 'RoutePost');
}

// Visual boundary of the 360 m simulation. The fence and the collision clamp
// use the same limit. Distant ridges and tree lines live outside that area.
export function valleyEdge(scene, limit, ground) {
  const g = new T.Group();
  g.name = 'Highlands';
  scene.add(g);
  const b = new Parts(stock());
  const P = [],
    C = [],
    v = new T.Vector3();
  function tri(a, b, c, shade) {
    P.push(...a, ...b, ...c);
    const color = new T.Color(shade);
    for (let i = 0; i < 3; i++) C.push(color.r, color.g, color.b);
  }
  const wave = (i) => Math.sin(i * 31.217) * 0.5 + Math.cos(i * 98.435) * 0.5;
  for (let k = 0; k < 4; k++) {
    const at = (u, y, depth = 0) =>
      v
        .set(u, y, limit + depth)
        .applyAxisAngle(new T.Vector3(0, 1, 0), (k * Math.PI) / 2)
        .toArray();
    let last = null;
    for (let i = 0; i <= 96; i++) {
      const u = limit * (i / 48 - 1);
      const [x, , z] = at(u, 0),
        y = ground(x, z);
      b.box('dark', [x, y + 0.52, z], [0.138, 1.57, 0.138]);
      b.box('stripe', [x, y + 1.114, z], [0.149, 0.104, 0.149]);
      if (last) for (const h of [0.49, 1.062]) b.rod('zinc', 0.051, at(u, y + h), at(last[0], last[1] + h), 5);
      last = [u, y];
    }
    for (let i = 0; i < 750; i++) {
      const t = i + 137 * k;
      const u = (i / 375 - 1) * (limit + 14),
        depth = 12 + 8 * wave(t);
      const [x, , z] = at(u, 0),
        y = ground(x, z) - 3;
      const height = 9 + 2 * Math.sin(t * 0.064) + 2 * wave(t * 0.47);
      for (let j = 0; j < 3; j++) {
        const w = 1.57 - j * 0.33;
        tri(
          at(u - w, y + j * height * 0.25, depth),
          at(u + w, y + j * height * 0.25, depth),
          at(u, y + (j + 2) * height * 0.25, depth),
          [0x223b36, 0x294338, 0x354d42][j]
        );
      }
    }
    let prev;
    for (let i = 0; i <= 160; i++) {
      const t = i + 160 * k,
        u = (i / 80 - 1) * (limit + 58);
      // Low frequencies carry from one side of the valley into the next.
      const a = (t * tau) / 640;
      const peak = 38 + 11 * Math.sin(7 * a) + 7 * Math.sin(17 * a + 1.4) + 4 * Math.cos(29 * a) + 1.45 * wave(t);
      const row = [
        at(u, -8, 21),
        at(u, Math.min(peak - 7, 16 + Math.sin(23 * a) * 3 + wave(t) * 2), 34),
        at(u, peak - 5 + wave(t * 0.23) * 2, 49),
        at(u, peak, 53),
      ];
      if (prev)
        for (let j = 0; j < 3; j++) {
          const snow = j === 2 && peak > 46;
          tri(prev[j], prev[j + 1], row[j], snow ? 0xbfcbd0 : j === 0 ? 0x314238 : 0x576467);
          tri(row[j], prev[j + 1], row[j + 1], snow ? 0xd1d4ce : j === 0 ? 0x293e36 : 0x626b71);
        }
      prev = row;
    }
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geom.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  geom.computeVertexNormals();
  const slopes = new T.Mesh(geom, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }));
  slopes.name = 'Timberline';
  g.add(slopes);
  b.finish(g, 'Boundary', false);
}
