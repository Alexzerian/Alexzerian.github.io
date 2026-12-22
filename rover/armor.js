import { finishVehicle, headlights } from './finish.js';
// Original vehicles for Driving. Metres, +X forward, +Y up, +Z to the driver's right.
import * as T from 'three';
import { Parts, decal, sides, tau } from './fabrication.js';

const pi = Math.PI;

const clamp = T.MathUtils.clamp;

function paintSet(tracked) {
  const palette = {};
  function material(name, color, roughness, metalness, painted = false) {
    const m = new T.MeshStandardMaterial({ name, color, roughness, metalness });
    palette[name] = m;
    if (!painted) return;
    // Project the pattern in part space so it stays continuous over faceted plates.
    m.customProgramCacheKey = () => (tracked ? 'sand-plate' : 'woodland-plate');
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 panelP;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panelP = position;');
      shader.fragmentShader =
        'varying vec3 panelP;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 q = panelP;
        float wear = fract(52.982 * fract(dot(floor(q * 174.), vec3(.06711, .00584, .0186))));
        ${
          tracked
            ? ''
            : `
        float band = sin(3.7*q.x+2.8*q.z + 1.4*sin(q.y*3. + q.z*2.) + sin(q.x*4. - q.y*3.));
        float swath = cos(4.4*q.z-1.7*q.x+2.4*q.y+sin(q.x*6.2+q.z*2.));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.118,.066,.033),smoothstep(.46,.52,band+.25*swath));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.023,.029,.026),smoothstep(.84,.89,swath-.4*band));`
        }
        float stain = sin(17.*q.y + 2.3*sin(8.9*q.x+q.z)) * sin(22.*q.z+4.*q.x + 1.4*sin(17.*q.x));
        float dust = smoothstep(.33, .88, stain*.33 + wear*.4 + .16);
        diffuseColor.rgb *= .88 + .18*wear + .045*sin(13.*q.x+3.*sin(q.z*6.)) + stain*.09;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.126,.091,.055), dust*.14);
        `,
        );
    };
  }
  material('paint', tracked ? 0xc2a174 : 0x596341, 0.75, 0.24, true);
  material('edge', tracked ? 0xd4b789 : 0x7b8057, 0.64, 0.32, true);
  material('shade', tracked ? 0x96734f : 0x434e39, 0.81, 0.28, true);
  material('rim', tracked ? 0xad8c62 : 0x545e40, 0.71, 0.37);
  material('bolt', tracked ? 0x695b47 : 0x363c32, 0.58, 0.54);
  material('iron', 0x393937, 0.59, 0.57);
  material('steel', 0x79766a, 0.48, 0.65);
  material('dark', 0x1b1d1c, 0.82, 0.26);
  material('rubber', 0x292a28, 0.91, 0.025);
  material('tread', 0x3e3c36, 0.84, 0.08);
  material('canvas', tracked ? 0x6a6144 : 0x77704f, 0.97, 0.02);
  material('lens', 0x235365, 0.18, 0.47);
  material('lamp', 0xf9e9bf, 0.22, 0.14);
  material('stop', 0xc33c21, 0.36, 0.12);
  palette.stop.emissive.setHex(0xcd1805);
  finishVehicle(palette);
  return palette;
}

function batch(parts, root, name, count) {
  const src = new T.Group();
  parts.finish(src, name);
  const batches = src.children.map((m) => {
    const inst = new T.InstancedMesh(m.geometry, m.material, count);
    inst.name = m.name;
    inst.castShadow = inst.receiveShadow = true;
    inst.frustumCulled = false;
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(inst);
    return inst;
  });
  const dummy = new T.Object3D();
  return (i, x, y, z, spin, flip = false, stretch = 1) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, flip ? pi : 0, spin, 'ZXY');
    dummy.scale.x = stretch;
    dummy.updateMatrix();
    for (const mesh of batches) {
      mesh.setMatrixAt(i, dummy.matrix);
      if (i === count - 1) mesh.instanceMatrix.needsUpdate = true;
    }
  };
}

function runningGear(root, palette, spec, tracked) {
  const w = new Parts(palette);
  const R = tracked ? 0.324 : 0.568;
  const half = tracked ? 0.237 : 0.205;
  const disc = (m, r, z, l, n = 28) => w.rod(m, r, [0, 0, z], [0, 0, z + l], n);
  if (tracked) {
    for (const side of sides) {
      disc('rubber', R, side * 0.139 - 0.096, 0.192);
      disc('rim', 0.29, side * 0.139 - 0.1, 0.2);
    }
    disc('iron', 0.23, -0.14, 0.28);
  } else {
    // A rounded tire carcass with two staggered rows of shoulder lugs.
    const profile = [
      [0.304, -0.15],
      [0.39, -0.202],
      [0.465, -0.199],
      [0.528, -0.145],
      [0.54, -0.09],
      [0.54, 0.09],
      [0.528, 0.145],
      [0.465, 0.199],
      [0.39, 0.202],
      [0.304, 0.15],
      [0.304, -0.15],
    ];
    w.add(
      'rubber',
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        40,
      ),
      [0, 0, 0],
      [pi / 2, 0, 0],
    );
    for (let i = 0; i < 28; i++)
      for (const s of sides) {
        const a = (tau * (i + (s + 1) * 0.12)) / 28;
        const g = new T.BoxGeometry(0.086, 0.054, 0.206);
        g.rotateY(s * 0.39).rotateZ(a);
        w.add('tread', g, [-Math.sin(a) * 0.54, Math.cos(a) * 0.54, s * 0.088]);
      }
    for (const s of sides) {
      disc('iron', 0.32, s * 0.14 - 0.023, 0.046);
      w.add('rubber', new T.TorusGeometry(0.403, 0.009, 5, 32), [0, 0, s * 0.202]);
    }
  }
  disc('rim', tracked ? 0.265 : 0.315, half - 0.089, 0.101);
  disc('bolt', tracked ? 0.223 : 0.271, half + 0.011, 0.012);
  disc('rim', tracked ? 0.197 : 0.229, half + 0.022, 0.019);
  disc('iron', 0.13, half + 0.038, 0.026, 16);
  disc('rim', 0.108, half + 0.061, 0.046, 14);
  disc('bolt', 0.062, half + 0.104, 0.019, 12);
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      r = tracked ? 0.161 : 0.182;
    w.rod(
      'steel',
      0.014,
      [r * Math.cos(a), r * Math.sin(a), half + 0.039],
      [r * Math.cos(a), r * Math.sin(a), half + 0.056],
      6,
    );
    if (!tracked)
      w.rod(
        'dark',
        0.024,
        [0.25 * Math.cos(a), 0.25 * Math.sin(a), half + 0.019],
        [0.25 * Math.cos(a), 0.25 * Math.sin(a), half + 0.027],
        9,
      );
  }
  const wheel = batch(w, root, 'Road wheels', spec.corners.length);
  const belt = tracked ? makeTracks(root, palette) : null;
  const axle = new Parts(palette);
  axle.rod('iron', tracked ? 0.089 : 0.115, [0, 0, -0.44], [0, 0, 0.44], 12);
  const link = batch(axle, root, 'Axle ends', spec.corners.length);
  return (state) => {
    const travel = [0, 0];
    for (let i = 0; i < spec.corners.length; i++) {
      const c = spec.corners[i],
        y = c.restY + state.dz[i],
        sign = Math.sign(c.zw);
      wheel(i, c.xw, y, c.zw, (-state.spin[i] * c.radius) / R, sign < 0);
      link(i, c.xw, y, c.zw - sign * 0.42, 0);
      travel[i % 2] += state.spin[i] * c.radius;
    }
    if (belt) for (const i of [0, 1]) belt(i, state.dz, travel[i] / 7);
  };
}

function makeTracks(root, palette) {
  const count = 84;
  const shoe = new Parts(palette);
  shoe.box('iron', [0, 0, 0], [0.182, 0.053, 0.612]);
  for (const s of sides) {
    shoe.box('tread', [0, 0.039, s * 0.14], [0.139, 0.034, 0.23]);
    shoe.box('steel', [0, 0, s * 0.298], [0.145, 0.078, 0.046]);
  }
  shoe.rod('bolt', 0.023, [-0.085, 0, -0.302], [-0.085, 0, 0.302], 6);
  const place = batch(shoe, root, 'Track shoes', count * 2);
  const cog = new Parts(palette);
  cog.rod('iron', 0.31, [0, 0, -0.238], [0, 0, 0.238], 28);
  cog.rod('rim', 0.276, [0, 0, 0.232], [0, 0, 0.251], 28);
  cog.rod('bolt', 0.117, [0, 0, 0.251], [0, 0, 0.315], 16);
  for (let i = 0; i < 14; i++) {
    const a = (i * tau) / 14,
      x = Math.cos(a),
      y = Math.sin(a);
    cog.box('steel', [0.313 * x, 0.313 * y, 0], [0.047, 0.062, 0.478], 0, [0, 0, a]);
    cog.rod('iron', 0.031, [0.209 * x, 0.209 * y, 0.248], [0.209 * x, 0.209 * y, 0.258], 8);
  }
  const sprocket = batch(cog, root, 'Drive and idlers', 4);
  // A constant number of shoes travels by arc length around each independent
  // loop. The lower run follows the seven suspension contact heights.
  const xs = new Float32Array(40),
    ys = new Float32Array(40),
    dist = new Float32Array(40);
  return (side, dz, meters) => {
    const z = side ? 1.46 : -1.46;
    let n = 0,
      len = 0;
    function point(x, y) {
      if (n) len += Math.hypot(x - xs[n - 1], y - ys[n - 1]);
      xs[n] = x;
      ys[n] = y;
      dist[n++] = len;
    }
    // Join the return wheels on their common tangent. The approach angles
    // change with end-wheel travel, so the shoes never double back at a cog.
    const r = 0.342;
    const rearY = 0.38 + dz[12 + side], frontY = 0.38 + dz[side];
    const rearAngle = Math.atan2(0.734 - rearY, 2.995 - 2.13);
    const frontAngle = Math.atan2(0.734 - frontY, 2.995 - 2.13);
    for (let i = 0; i < 7; i++) point(2.13 - 0.71 * i, 0.38 - r + dz[i * 2 + side]);
    point(-2.13 - r * Math.sin(rearAngle), rearY - r * Math.cos(rearAngle));
    for (let i = 0; i <= 12; i++) {
      const a = -pi / 2 - rearAngle - (i * (pi - rearAngle)) / 12;
      point(-2.995 + r * Math.cos(a), 0.734 + r * Math.sin(a));
    }
    point(0, 1.046);
    for (let i = 0; i <= 12; i++) {
      const a = pi / 2 - (i * (pi - frontAngle)) / 12;
      point(2.995 + r * Math.cos(a), 0.734 + r * Math.sin(a));
    }
    point(2.13 + r * Math.sin(frontAngle), frontY - r * Math.cos(frontAngle));
    point(xs[0], ys[0]);
    const pitch = len / count;
    // A fixed nominal pitch prevents a phase jump when suspension travel
    // changes the length of an already moving track.
    const phase = T.MathUtils.euclideanModulo(meters, 0.176) / 0.176;
    for (let i = 0, j = 1; i < count; i++) {
      const l = (i + phase) * pitch;
      while (j < n - 1 && dist[j] < l) j++;
      const t = (l - dist[j - 1]) / (dist[j] - dist[j - 1]);
      const dx = xs[j] - xs[j - 1],
        dy = ys[j] - ys[j - 1];
      place(
        i + side * count,
        xs[j - 1] + dx * t,
        ys[j - 1] + dy * t,
        z,
        Math.atan2(dy, dx),
        false,
        pitch / 0.184,
      );
    }
    for (let i = 0; i < 2; i++) sprocket(side * 2 + i, i ? 2.995 : -2.995, 0.734, z, -meters / r, side === 0);
  };
}

function engineDeck(p, x, y, width, depth) {
  p.box('shade', [x, y, 0], [depth, 0.085, width], 0.025);
  for (const s of sides) {
    const z = s * width * 0.234;
    p.box('dark', [x, y + 0.045, z], [depth * 0.92, 0.038, width * 0.414]);
    for (let i = -7; i <= 7; i++)
      p.box(
        'iron',
        [x + depth * i * 0.058, y + 0.076, z],
        [depth * 0.038, 0.042, width * 0.41],
        0,
        [0, 0, -0.38],
      );
    for (const d of sides) p.box('rim', [x, y + 0.1, z + d * width * 0.134], [depth * 0.96, 0.033, 0.034]);
  }
}

function carrier(p, t) {
  if (t) {
    p.hull('shade', [
      [-3.78, 0.88, 1.25, 1.12],
      [-3.18, 0.47, 1.32, 1.17],
      [2.63, 0.47, 1.33, 1.15],
      [3.82, 1.06, 1.19, 1.14],
    ]);
    p.hull('paint', [
      [-3.83, 1.18, 1.66, 1.74, 1.69],
      [-1.48, 1.18, 1.61, 1.78, 1.71],
      [1.45, 1.19, 1.62, 1.78, 1.74],
      [3.34, 1.14, 1.34, 1.78, 1.74],
      [3.83, 1.08, 1.19, 1.41, 1.36],
    ]);
    p.box('shade', [-3.837, 1.21, 0], [0.12, 0.81, 2.26], 0.044);
    for (const s of sides) {
      p.box('dark', [-3.91, 1.25, s * 0.55], [0.034, 0.56, 1.03]);
      for (let i = -3; i <= 3; i++)
        p.box('iron', [-3.94, 1.25 + 0.073 * i, s * 0.55], [0.069, 0.033, 0.99], 0, [0, 0, 0.15]);
      for (let i = 0; i < 6; i++) {
        const x = -2.7 + i * 1.065;
        p.panel(i === 0 ? 'shade' : 'paint', s * 1.812, 0.108, [
          [x - 0.523, 0.69],
          [x + 0.52, 0.69],
          [x + 0.52, 1.34],
          [x + 0.43, 1.46],
          [x - 0.523, 1.46],
        ]);
        p.box('edge', [x, 1.484, s * 1.812], [1.045, 0.043, 0.135]);
        for (const d of sides) {
          p.box('rim', [x + d * 0.383, 1.436, s * 1.871], [0.122, 0.107, 0.043]);
          p.rod('bolt', 0.022, [x + d * 0.383, 1.426, s * 1.88], [x + d * 0.383, 1.426, s * 1.91], 6);
          p.rod('bolt', 0.021, [x + d * 0.425, 0.761, s * 1.862], [x + d * 0.425, 0.761, s * 1.879], 6);
        }
      }
      p.panel('rubber', s * 1.82, 0.062, [
        [2.36, 0.69],
        [3.15, 0.69],
        [3.38, 0.87],
        [3.38, 1.24],
        [2.36, 1.24],
      ]);
      p.box('paint', [3.38, 1.238, s * 1.463], [0.42, 0.12, 0.71], 0.014, [0, 0, -0.21]);
      p.box('rubber', [-3.63, 0.889, s * 1.48], [0.071, 0.72, 0.619], 0.012, [0, 0, -0.19]);
      p.box('shade', [-3.43, 1.366, s * 1.77], [0.51, 0.429, 0.165], 0.02);
      p.rod('rim', 0.023, [1.64, 1.586, s * 1.48], [3.15, 1.366, s * 1.48]);
      p.rod('edge', 0.029, [1.64, 1.586, s * 1.29], [3.15, 1.366, s * 1.29]);
    }
    engineDeck(p, -3.1, 1.66, 2.85, 1.13);
    p.box('rim', [2, 1.57, 0], [0.8, 0.08, 0.74], 0.038, [0, 0, -0.14]);
    for (const i of [-1, 0, 1]) {
      p.box('shade', [2.23, 1.615, i * 0.237], [0.226, 0.153, 0.218], 0.015);
      p.box('lens', [2.346, 1.635, i * 0.237], [0.016, 0.061, 0.166]);
    }
  } else {
    p.hull('shade', [
      [-3.12, 0.77, 1.22, 0.88, 1.06],
      [-2.44, 0.474, 1.34, 0.94, 1.04],
      [1.86, 0.474, 1.36, 0.88, 1.04],
      [3.13, 1.01, 1.2, 0.96, 1.23],
    ]);
    p.hull(
      'paint',
      [
        [-3.16, 1.15, 1.75, 1.36, 1.19],
        [-2.45, 1.28, 1.84, 1.419, 1.25],
        [-1.07, 1.28, 1.84, 1.42, 1.31],
        [1.25, 1.28, 1.77, 1.42, 1.29],
        [2.58, 1.26, 1.451, 1.402, 1.279],
        [3.161, 1.102, 1.248, 1.24, 1.14],
      ],
      0.082,
    );
    p.box('shade', [2.8, 1.393, 0], [0.695, 0.075, 2.18], 0.02, [0, 0, -0.32]);
    for (let i = -3; i <= 3; i++) p.box('edge', [2.8, 1.437, i * 0.324], [0.623, 0.043, 0.036], 0, [0, 0, -0.32]);
    engineDeck(p, -2.3, 1.84, 1.99, 1.18);
    p.rod('shade', 0.353, [1.759, 1.624, -0.58], [1.759, 1.721, -0.58], 24);
    p.box('rim', [1.963, 1.739, -0.58], [0.215, 0.125, 0.403], 0.02);
    p.box('lens', [2.075, 1.75, -0.58], [0.027, 0.064, 0.337]);
    for (const s of sides) {
      p.box('edge', [-0.204, 1.3, s * 1.335], [5.702, 0.091, 0.265], 0.015);
      p.box('rubber', [-2.902, 0.923, s * 1.2], [0.052, 0.808, 0.544], 0.014, [0, 0, -0.12]);
      p.box('rubber', [2.889, 0.991, s * 1.2], [0.048, 0.512, 0.535], 0, [0, 0, 0.32]);
      p.rod('dark', 0.247, [-3.066, 1.012, s * 0.609], [-3.222, 1.012, s * 0.609], 20);
      p.rod('iron', 0.198, [-3.22, 1.012, s * 0.609], [-3.246, 1.012, s * 0.609], 20);
      for (let i = -2; i <= 2; i++) p.box('bolt', [-3.265, 1.012 + 0.068 * i, s * 0.609], [0.045, 0.023, 0.293]);
      for (let i = 0; i < 3; i++) {
        const x = -2.53 + 0.654 * i;
        p.box('paint', [x, 1.565, s * 1.39], [0.633, 0.393, 0.19], 0.023);
        p.box('edge', [x, 1.765, s * 1.39], [0.634, 0.036, 0.209]);
        p.box('bolt', [x, 1.68, s * 1.506], [0.084, 0.089, 0.039]);
      }
      for (const x of [-1.011, 1.011]) {
        p.box('shade', [x, 1.025, s * 1.179], [0.403, 0.486, 0.344], 0.026);
        p.pipe('steel', 0.026, [
          [x - 0.155, 1.15, s * 1.34],
          [x - 0.155, 0.734, s * 1.385],
          [x + 0.155, 0.734, s * 1.385],
          [x + 0.155, 1.15, s * 1.34],
        ]);
      }
      p.pipe('iron', 0.022, [
        [-2.825, 1.51, s * 1.507],
        [-2.504, 1.441, s * 1.521],
        [-0.695, 1.468, s * 1.515],
        [-0.39, 1.56, s * 1.403],
      ]);
    }
  }
  const front = t ? 3.351 : 2.761,
    h = t ? 1.347 : 1.493,
    rear = t ? -3.828 : -3.173;
  for (const s of sides) {
    const z = s * (t ? 1.52 : 1.133);
    p.box('rim', [front, h, z], [0.34, 0.25, 0.378], 0.023);
    p.box('dark', [front + 0.17, h, z], [0.024, 0.2, 0.347]);
    for (const j of sides)
      p.rod('lamp', 0.069, [front + 0.175, h, z + j * 0.085], [front + 0.194, h, z + j * 0.085], 12);
    p.pipe('iron', 0.015, [
      [front + 0.2, h - 0.12, z - 0.2],
      [front + 0.2, h + 0.166, z - 0.2],
      [front + 0.2, h + 0.166, z + 0.2],
      [front + 0.2, h - 0.12, z + 0.2],
    ]);
    for(const dir of sides) {
      // Wire guards and retaining screws on the two running lights.
      p.rod('steel',.009,[front+.211,h+dir*.06,z-.19],[front+.211,h+dir*.06,z+.19]);
      p.rod('bolt',.017,[front+.168,h+.087,z+dir*.149],[front+.189,h+.087,z+dir*.149],6);
      p.box('steel',[rear-.076,1.421+dir*.053,z*.89],[.023,.014,.233]);
    }
    p.box('iron', [rear, 1.412, z * 0.89], [0.106, 0.208, 0.306], 0.023);
    p.box('stop', [rear - 0.058, 1.425, z * 0.89], [0.026, 0.109, 0.214], 0.01);
    for (const x of [t ? 3.626 : 2.989, rear + 0.167]) {
      p.add('steel', new T.TorusGeometry(0.096, 0.025, 6, 14), [x, 0.972, s * (t ? 1.01 : 0.833)]);
      p.box('bolt', [x, 1.096, s * (t ? 1.01 : 0.833)], [0.14, 0.16, 0.14]);
    }
  }
}

function cupola(p, x, y, z, r, commander) {
  const round = (m, rad, lo, hi) => p.rod(m, rad, [x, y + lo, z], [x, y + hi, z], 20);
  round('dark', r + 0.023, 0, 0.084);
  round('rim', r, 0.079, commander ? 0.223 : 0.124);
  const h = commander ? 0.222 : 0.13;
  if (commander)
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      p.box('lens', [x + r * Math.cos(a), y + 0.158, z - r * Math.sin(a)], [0.031, 0.087, r * 0.565], 0, [
        0,
        a,
        0,
      ]);
    }
  round('edge', r + 0.01, h, h + 0.038);
  round('paint', r - 0.046, h + 0.036, h + 0.066);
  p.pipe('bolt', 0.015, [
    [x - 0.083, y + h + 0.065, z],
    [x - 0.083, y + h + 0.121, z],
    [x + 0.083, y + h + 0.121, z],
    [x + 0.083, y + h + 0.065, z],
  ]);
  p.rod('iron', 0.036, [x - r + 0.025, y + h + 0.036, z - 0.13], [x - r + 0.025, y + h + 0.036, z + 0.13]);
}

function roofGun(p, x, y, z) {
  p.rod('iron', 0.065, [x, y, z], [x, y + 0.19, z]);
  p.box('iron', [x + 0.04, y + 0.26, z], [0.611, 0.166, 0.165], 0.015);
  p.box('bolt', [x - 0.31, y + 0.286, z], [0.14, 0.049, 0.193]);
  for (const s of sides)
    p.rod('dark', 0.022, [x - 0.38, y + 0.31, z + s * 0.079], [x - 0.38, y + 0.117, z + s * 0.079]);
  p.rod('iron', 0.052, [x + 0.34, y + 0.3, z], [x + 0.635, y + 0.3, z], 12);
  p.rod('dark', 0.031, [x + 0.633, y + 0.3, z], [x + 1.21, y + 0.3, z], 10);
  p.rod('steel', 0.04, [x + 1.167, y + 0.3, z], [x + 1.238, y + 0.3, z]);
  p.box('canvas', [x + 0.048, y + 0.19, z - 0.183], [0.288, 0.246, 0.213], 0.02);
  p.box('rim', [x + 0.048, y + 0.31, z - 0.183], [0.317, 0.036, 0.23]);
  p.box('dark', [x + 0.133, y + 0.381, z], [0.179, 0.073, 0.079]);
}

function turretShell(p, t) {
  p.rod('iron', t ? 1.134 : 0.901, [0, -0.124, 0], [0, 0.109, 0], 40);
  if (t) {
    p.hull(
      'paint',
      [
        [-2.32, 0.205, 0.71, 0.99, 1.06],
        [-2.1, 0.122, 0.867, 1.239, 1.177],
        [-0.693, 0.053, 0.88, 1.51, 1.325],
        [0.448, 0.059, 0.876, 1.526, 1.332],
        [1.29, 0.089, 0.721, 0.934, 0.748],
        [1.79, 0.247, 0.592, 0.427, 0.313],
      ],
      0.074,
    );
    for (const s of sides) {
      // The separate cheeks wrap either side of the mantlet.
      const cheek = new Parts(p.palette);
      cheek.hull('edge', [
        [0.21, 0.093, 0.805, 0.58, 0.517],
        [0.69, 0.088, 0.806, 0.54, 0.508],
        [1.441, 0.183, 0.757, 0.316, 0.153],
        [1.691, 0.324, 0.561, 0.189, 0.127],
      ]);
      for (const [key, gs] of cheek.bins)
        for (const g of gs) {
          const a = g.getAttribute('position');
          for (let i = 0; i < a.count; i++) a.setZ(i, a.getZ(i) + s * (1.075 - 0.306 * a.getX(i)));
          g.deleteAttribute('normal');
          p.add(key, g);
        }
      p.box('shade', [-1.317, 0.51, s * 1.338], [1.508, 0.502, 0.319], 0.032);
      for (let j = 0; j < 3; j++) {
        const x = -1.822 + 0.505 * j;
        p.box('paint', [x, 0.511, s * 1.49], [0.487, 0.456, 0.071], 0.012);
        p.box('edge', [x, 0.769, s * 1.413], [0.496, 0.049, 0.258]);
        p.box('bolt', [x, 0.671, s * 1.531], [0.106, 0.048, 0.036]);
      }
      for (let j = 0; j < 5; j++)
        p.box('shade', [-2.164, 0.373 + 0.073 * j, s * 1.187], [0.297, 0.042, 0.112], 0, [0, s * 0.141, 0]);
    }
    cupola(p, -0.293, 0.859, 0.597, 0.42, true);
    cupola(p, -0.488, 0.862, -0.608, 0.36, false);
    roofGun(p, 0.139, 1.064, 0.592);
    p.box('shade', [0.567, 1.01, -0.539], [0.471, 0.387, 0.393], 0.036);
    p.box('lens', [0.805, 1.041, -0.539], [0.035, 0.208, 0.294]);
    p.box('edge', [0.659, 1.225, -0.539], [0.465, 0.06, 0.447], 0.009);
    p.rod('rim', 0.171, [0.173, 0.879, -0.909], [0.173, 1.182, -0.909], 12);
    p.box('lens', [0.331, 1.095, -0.909], [0.041, 0.093, 0.146]);
    p.box('iron', [-1.37, 0.901, 0.13], [0.96, 0.044, 1.5]);
    for (const s of sides) p.box('paint', [-1.37, 0.937, 0.13 + s * 0.37], [0.938, 0.044, 0.715], 0.011);
  } else {
    p.hull(
      'paint',
      [
        [-1.63, 0.209, 0.539, 0.745, 0.633],
        [-1.27, 0.105, 0.858, 1.05, 0.773],
        [-0.52, 0.042, 0.897, 1.18, 0.861],
        [0.53, 0.064, 0.886, 1.134, 0.843],
        [1.371, 0.348, 0.642, 0.509, 0.427],
      ],
      0.067,
    );
    for (const s of sides) {
      p.box('shade', [-0.662, 0.436, s * 1.107], [1.043, 0.377, 0.183], 0.029, [s * 0.242, 0, 0]);
      p.box('paint', [-0.654, 0.448, s * 1.204], [0.965, 0.302, 0.056], 0.012, [s * 0.242, 0, 0]);
      p.pipe('edge', 0.025, [
        [-1.1, 0.623, s * 1.09],
        [-1.08, 0.738, s * 1.197],
        [-0.095, 0.738, s * 1.197],
        [-0.05, 0.623, s * 1.09],
      ]);
      p.rod('iron', 0.065, [0.302, 0.453, s * 1.018], [0.302, 0.453, s * 1.289]);
      p.box('paint', [0.327, 0.51, s * 1.24], [0.573, 0.299, 0.281], 0.033);
      p.box('dark', [0.621, 0.526, s * 1.24], [0.044, 0.204, 0.231]);
      p.box('lens', [0.65, 0.526, s * 1.24], [0.029, 0.149, 0.176]);
    }
    cupola(p, -0.19, 0.865, -0.452, 0.379, true);
    cupola(p, -0.414, 0.866, 0.399, 0.312, false);
    roofGun(p, 0.136, 1.045, -0.472);
    p.box('paint', [0.602, 0.938, 0.462], [0.393, 0.38, 0.363], 0.031);
    p.box('lens', [0.806, 0.973, 0.462], [0.023, 0.161, 0.269]);
    p.rod('bolt', 0.168, [0.736, 0.612, -0.655], [1.098, 0.647, -0.655], 16);
    p.rod('lamp', 0.134, [1.097, 0.647, -0.655], [1.113, 0.649, -0.655], 16);
  }
  const rear = t ? -2.284 : -1.549;
  const w = t ? 1.287 : 0.982;
  // Basket, stowed canvas, tiedown straps, smoke tubes and antenna bases.
  p.box('shade', [rear - 0.196, 0.357, 0], [0.658, 0.115, w * 2]);
  for (const y of [0.411, 0.598, 0.795])
    p.pipe('rim', 0.024, [
      [rear + 0.094, y, -w],
      [rear - 0.517, y, -w],
      [rear - 0.517, y, w],
      [rear + 0.094, y, w],
    ]);
  for (let i = -4; i <= 4; i++)
    p.rod('iron', 0.015, [rear - 0.513, 0.395, (i * w) / 4], [rear - 0.513, 0.797, (i * w) / 4]);
  for (const s of sides) {
    p.box('canvas', [rear - 0.218, 0.598, s * w * 0.453], [0.459, 0.404, w * 0.844], 0.088);
    for (const u of [0.251, 0.659]) p.box('bolt', [rear - 0.218, 0.596, s * w * u], [0.478, 0.428, 0.051], 0.02);
    const z = s * (t ? 1.037 : 0.71),
      x = rear + 0.498;
    p.rod('iron', 0.073, [x, 0.718, z], [x, 1.077, z]);
    p.rod('steel', 0.018, [x, 1.05, z], [x - 0.145, 2.149, z + s * 0.07], 6, 0.012);
    p.rod('dark', 0.012, [x - 0.145, 2.149, z + s * 0.07], [x - 0.35, 2.849 + s * 0.134, z + s * 0.14], 6, 0.007);
    const start = t ? 0.302 : -0.749,
      side = t ? 1.482 : 1.089;
    p.box('rim', [start, 0.532, s * side], [0.466, 0.23, 0.218], 0.027);
    for (let j = 0; j < 4; j++) {
      const a = [start - 0.18 + 0.111 * j, 0.54, s * side];
      const b = [a[0] + 0.091, 0.735, s * (side + 0.175)];
      p.rod('bolt', 0.059, a, b, 10);
      p.rod('dark', 0.045, b, [b[0] + 0.008, b[1] + 0.016, b[2] + s * 0.014], 10);
    }
  }
}

function cannon(p, t) {
  const ring = (m, r, x1, x2, r2 = r) => p.rod(m, r, [x1, 0, 0], [x2, 0, 0], 20, r2);
  if (t) {
    p.box('shade', [0.187, 0, 0], [0.832, 0.59, 0.725], 0.087);
    p.box('paint', [0.432, 0.025, 0], [0.395, 0.553, 0.671], 0.047);
    ring('iron', 0.242, 0.601, 0.857, 0.19);
    ring('paint', 0.186, 0.821, 1.755, 0.152);
    ring('shade', 0.162, 1.738, 1.894);
    ring('edge', 0.212, 1.887, 2.74, 0.186);
    ring('paint', 0.143, 2.715, 4.451, 0.111);
    for (const x of [1.151, 1.699, 1.939, 2.669, 3.183, 3.932]) {
      const r = x < 1.9 ? 0.186 : x < 2.7 ? 0.213 : 0.147;
      ring('bolt', r, x, x + 0.043);
    }
    ring('rim', 0.144, 4.421, 4.728);
    ring('dark', 0.09, 4.727, 4.733);
    p.box('rim', [4.58, 0.157, 0], [0.165, 0.108, 0.099], 0.013);
    p.box('lens', [4.664, 0.158, 0], [0.01, 0.066, 0.059]);
  } else {
    ring('shade', 0.352, -0.266, 0.572, 0.25);
    ring('rubber', 0.256, 0.541, 0.88, 0.162);
    for (let i = 0; i < 5; i++) ring('iron', 0.256 - i * 0.018, 0.55 + i * 0.069, 0.575 + i * 0.069);
    ring('edge', 0.152, 0.864, 1.821, 0.119);
    ring('rim', 0.175, 1.826, 2.299, 0.15);
    ring('paint', 0.111, 2.28, 4.011, 0.087);
    for (const x of [1.763, 2.296, 3.403, 3.942]) ring('iron', x < 2 ? 0.143 : 0.121, x, x + 0.042);
    // Open slots in the muzzle brake, with a central bore.
    ring('dark', 0.069, 3.981, 4.48);
    for (const s of sides) p.box('rim', [4.24, s * 0.105, 0], [0.526, 0.045, 0.194], 0.009);
    for (const x of [4, 4.231, 4.456]) ring('bolt', 0.134, x, x + 0.061);
    ring('dark', 0.077, 4.516, 4.523);
  }
}

// Separate hardware stays out of the camouflage pass.
function fieldKit(hull, turret, t) {
  const rackX = t ? -2.38 : -1.645;
  const basket = t ? 1.29 : 0.985;
  for (const s of sides) {
    // Paired rear aerial tie-downs and a tool roll on the turret rack.
    for (let i = 0; i < 3; i++) {
      const z = s * (0.24 + i * (t ? 0.406 : 0.294));
      turret.rod('steel', 0.012, [rackX - 0.435, 0.412, z - 0.1], [rackX - 0.435, 0.78, z + 0.1], 5);
      turret.rod('steel', 0.012, [rackX - 0.435, 0.412, z + 0.1], [rackX - 0.435, 0.78, z - 0.1], 5);
    }
    turret.pipe('bolt', 0.027, [
      [rackX + 0.278, 0.439, s * basket],
      [rackX + 0.29, 0.853, s * basket],
      [rackX - 0.41, 0.853, s * basket],
      [rackX - 0.41, 0.411, s * basket],
    ]);
    turret.rod(
      'iron',
      0.083,
      [rackX + 0.594, 0.952, s * (t ? 1.037 : 0.71)],
      [rackX + 0.594, 1.001, s * (t ? 1.037 : 0.71)],
    );
    if (t) {
      // Glacis inspection covers, grab irons, spare links and bustle pouches.
      for (const x of [2.09, 2.69]) {
        const y = 1.62 - (x - 1.45) * 0.148;
        hull.box('bolt', [x, y + 0.014, s * 0.918], [0.49, 0.024, 0.499], 0, [0, 0, -0.147]);
        hull.box('paint', [x, y + 0.033, s * 0.918], [0.445, 0.031, 0.45], 0.012, [0, 0, -0.147]);
        hull.pipe('iron', 0.012, [
          [x, y + 0.045, s * 0.84],
          [x, y + 0.092, s * 0.84],
          [x, y + 0.092, s * 0.996],
          [x, y + 0.045, s * 0.996],
        ]);
      }
      for (const i of [-1, 0, 1]) {
        const z = s * (0.76 + i * 0.145);
        hull.box('bolt', [3.221, 1.386, z], [0.343, 0.057, 0.133], 0, [0, 0, -0.15]);
        hull.box('iron', [3.221, 1.417, z], [0.212, 0.049, 0.096], 0, [0, 0, -0.15]);
      }
      for (const i of [-1, 1]) {
        const x = -1.816 + i * 0.202;
        turret.box('canvas', [x, 0.623, s * 1.627], [0.367, 0.496, 0.236], 0.052, [i * 0.048, 0, 0]);
        turret.box('bolt', [x, 0.686, s * 1.755], [0.047, 0.331, 0.023]);
        turret.box('rim', [x, 0.591, s * 1.774], [0.081, 0.071, 0.027]);
        turret.box('canvas', [x, 0.779, s * 1.711], [0.358, 0.162, 0.119], 0.037);
        turret.box('bolt', [x, 0.853, s * 1.631], [0.056, 0.044, 0.22]);
      }
      for (const x of [-2.639, -1.58, -0.52, 0.541, 1.602, 2.661]) {
        const z = s * 1.832;
        hull.pipe('bolt', 0.011, [
          [x - 0.09, 1.393, z],
          [x - 0.09, 1.403, z + s * 0.076],
          [x + 0.09, 1.403, z + s * 0.076],
          [x + 0.09, 1.393, z],
        ]);
        hull.rod('rim', 0.025, [x - 0.11, 0.72, s * 1.878], [x + 0.11, 0.72, s * 1.878], 8);
      }
      if (s > 0) turret.rod('iron', 0.059, [0.07, 0.938, 0.586], [0.122, 1.116, 0.586], 10);
      turret.box('paint', [-1.419, 0.983, s * 0.621], [0.616, 0.06, 0.275], 0.014);
      turret.box('bolt', [-1.4, 1.015, s * 0.62], [0.388, 0.045, 0.052]);
      hull.box('rim', [-3.443, 1.694, s * 1.586], [0.463, 0.118, 0.224], 0.017);
      for (const d of sides)
        hull.rod('iron', 0.024, [-3.5 + d * 0.107, 1.748, s * 1.585], [-3.5 + d * 0.107, 1.772, s * 1.585], 6);
    } else {
      const z = s * 1.387;
      hull.pipe('bolt', 0.022, [
        [0.13, 1.392, z],
        [0.24, 1.625, z],
        [1.546, 1.575, z],
        [2.42, 1.412, z],
      ]);
      for (const x of [0.236, 0.863, 1.438, 2.012]) {
        hull.box('iron', [x, 1.39, z], [0.048, 0.092, 0.051]);
        hull.rod('bolt', 0.021, [x, 1.387, z], [x, 1.585 - 0.148 * Math.max(0, x - 1.447), z]);
      }
      for (const x of [-2.63, -1.98, -1.329])
        for (const dx of sides) hull.box('bolt', [x + dx * 0.138, 1.422, s * 1.478], [0.091, 0.059, 0.041]);
      hull.box('rim', [0.948, 1.72, s * 1.247], [1.017, 0.078, 0.157], 0.018);
      for (let i = 0; i < 7; i++)
        hull.rod('iron', 0.012, [0.59 + 0.121 * i, 1.761, s * 1.192], [0.59 + 0.121 * i, 1.761, s * 1.297], 5);
      hull.box('rim', [-3.191, 1.425, s * 0.645], [0.093, 0.351, 0.486], 0.02);
      for (const dir of sides) hull.box('bolt', [-3.244, 1.425, s * 0.645 + dir * 0.164], [0.034, 0.366, 0.041]);
      hull.pipe('iron', 0.012, [
        [-3.269, 1.442, s * 0.55],
        [-3.311, 1.442, s * 0.55],
        [-3.311, 1.442, s * 0.74],
        [-3.269, 1.442, s * 0.74],
      ]);
    }
  }
  const ax = t ? -3.978 : -3.306;
  // Braided cable and shackles, mounted below the rear access grilles.
  const line = [];
  for (let j = 0; j <= 18; j++) {
    const v = j / 9 - 1;
    line.push([ax - 0.041 * (1 - v * v), (t ? 0.882 : 1.195) - 0.108 * (1 - v * v), v * (t ? 1.082 : 0.883)]);
  }
  hull.pipe('steel', 0.023, line);
  for (const end of [line[0], line.at(-1)]) {
    hull.add('iron', new T.TorusGeometry(0.07, 0.023, 6, 14), end, [0, pi / 2, 0]);
    hull.rod('bolt', 0.026, end, [ax + 0.225, end[1] + 0.084, end[2]]);
  }
  turret.rod(
    'canvas',
    0.132,
    [rackX - 0.092, 0.888, -basket * 0.759],
    [rackX - 0.092, 0.888, basket * 0.759],
    16,
  );
  for (const s of sides)
    turret.rod(
      'bolt',
      0.14,
      [rackX - 0.092, 0.888, s * basket * 0.484],
      [rackX - 0.092, 0.888, s * basket * 0.484 + 0.05],
      16,
    );
}

export function createArmor(spec, aimBlocked) {
  const t = spec.id === 'abrams',
    palette = paintSet(t);
  const root = new T.Group(),
    turret = new T.Group(),
    gun = new T.Group();
  root.name = t ? 'M1 Abrams' : 'AMX-10 RC';
  root.position.y = -spec.rideHeight;
  turret.name = 'Turret';
  turret.position.set(t ? 0.31 : 0.277, t ? 1.666 : 1.852, 0);
  gun.name = 'Gun';
  gun.position.set(t ? 1.366 : 1.035, t ? 0.457 : 0.462, 0);
  root.add(turret);
  turret.add(gun);
  const lower = new Parts(palette),
    upper = new Parts(palette),
    tube = new Parts(palette);
  carrier(lower, t);
  turretShell(upper, t);
  cannon(tube, t);
  fieldKit(lower, upper, t);
  upper.finish(turret, 'Turret');
  tube.finish(gun, 'Barrel');
  const pose = runningGear(root, palette, spec, t);
  for (const s of sides) {
    const rot = [0, s < 0 ? pi : 0, 0];
    if (t) {
      decal(root, 'A-27', 0.61, 0.207, [-1.629, 1.062, s * 1.871], rot, '#302e26');
      decal(turret, '27', 0.312, 0.208, [-0.81, 0.493, s * 1.532], rot, '#282b25');
      for (const d of sides)
        lower.box('iron', [0.535 + d * 0.136, 1.07, s * 1.873], [0.338, 0.047, 0.016], 0, [0, 0, -d * 0.673]);
    } else {
      decal(turret, '62', 0.418, 0.175, [-0.662, 0.449, s * 1.244], [s * 0.242, s < 0 ? pi : 0, 0], '#e7dfbf');
      for (let j = 0; j < 3; j++) {
        const color = ['#224879', '#ece8d9', '#a93629'][j];
        decal(root, ' ', 0.057, 0.121, [-1.23 + s * (j - 1) * 0.057, 1.538, s * 1.492], rot, color, color);
      }
    }
  }
  headlights(root,t ? 3.55 : 2.96,t ? 1.347 : 1.493,t ? 1.52 : 1.133);
  lower.finish(root, 'Chassis');
  decal(
    root,
    t ? 'A 27' : 'RC 62',
    0.426,
    0.119,
    [t ? -3.985 : -3.201, t ? 0.945 : 1.36, 0],
    [0, -pi / 2, 0],
    '#ddd7bf',
    '#22231e',
  );
  // Sweep long touch drags and recentering through the same checks as
  // keyboard aim. A blocked turret must never push the parked hull away.
  function turn(yaw, pitch) {
    const start = turret.rotation.y, elevation = gun.rotation.z;
    const dy = yaw-start, dp = clamp(pitch,-.074,.33)-elevation;
    const steps = Math.ceil(Math.max(Math.abs(dy),Math.abs(dp))/.024);
    function place(t) {
      turret.rotation.y = start + dy*t;
      gun.rotation.z = elevation + dp*t;
    }
    for (let i=1; i<=steps; i++) {
      place(i/steps);
      if (!aimBlocked?.()) continue;
      let lo = (i-1)/steps, hi = i/steps;
      for (let n=0; n<8; n++) {
        const mid = (lo+hi)/2;
        place(mid);
        if (aimBlocked()) hi=mid;
        else lo=mid;
      }
      place(lo);
      return;
    }
  }
  function center() {
    const yaw = turret.rotation.y;
    turn(Math.round(yaw/tau)*tau,0);
  }
  function aim(dt, keys) {
    if (keys.has('KeyU')) return center();
    turn(
      turret.rotation.y + (Number(keys.has('KeyJ')) - Number(keys.has('KeyL'))) * dt * (t ? 0.86 : 1.12),
      gun.rotation.z + (Number(keys.has('KeyI')) - Number(keys.has('KeyK'))) * dt * 0.405,
    );
  }
  function drag(dx, dy) {
    turn(turret.rotation.y - dx * 0.009, gun.rotation.z - dy * 0.004);
  }
  return {
    root,
    turret,
    gun,
    aim,
    center,
    drag,
    applyPose(state) {
      pose(state);
      palette.stop.emissiveIntensity = state.brake || state.handbrake ? 2.4 : 0.245;
    },
  };
}
