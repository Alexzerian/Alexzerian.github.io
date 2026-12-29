import { finishVehicle, finishWheel, headlights } from './finish.js';
import * as T from 'three';
import { Parts, palette, sides, tau, decal } from './fabrication.js';
import { CORNERS, R, ARM_L, WZ, SH_LOW_PERCH, SH_UP_PERCH, SPRING_REST } from './rig.js';

const group = (parent, name) => {
  const g = new T.Group();
  g.name = name;
  if (parent) parent.add(g);
  return g;
};

function finishes() {
  return palette({
    porcelain: [0xeee9d9, 0.24, 0.32],
    paint: [0x888888, 0.29, 0.34],
    yellow: [0xffa72c, 0.25, 0.36],
    body: [0x28343a, 0.62, 0.37],
    dark: [0x10181d, 0.32, 0.48],
    black: [0x070c10, 0.12, 0.65],
    rubber: [0x191d1f, 0.025, 0.84],
    tread: [0x242829, 0.03, 0.81],
    trim: [0x545f65, 0.77, 0.32],
    alu: [0xb3babd, 0.81, 0.29],
    nickel: [0xd9d4bd, 0.88, 0.23],
    bronze: [0xb38041, 0.73, 0.32],
    glass: [0x163748, 0.48, 0.12, { envMapIntensity: 1.75 }],
    red: [0xb6100a, 0.18, 0.33],
    lamp: [0xe5e2d3, 0.35, 0.19],
    blue: [0x45899d, 0.48, 0.19],
    stop: [0x790704, 0.15, 0.28, { emissive: 0xff1908, emissiveIntensity: 0.6 }],
  });
}

// Local +Z is the outside of a wheel. Both sides share the same revolved
// carcass, shoulder blocks and hub. Each spin pivot is at its physics centre.
function wheel(m, r, w, heavy) {
  const b = new Parts(m),
    half = w / 2,
    rim = r * (heavy ? 0.553 : 0.635),
    count = heavy ? 31 : 41;
  const lathe = (key, profile, n = 48) =>
    b.add(
      key,
      new T.LatheGeometry(
        profile.map((p) => new T.Vector2(...p)),
        n
      ).rotateX(Math.PI / 2)
    );
  const bead = half * 0.91,
    belt = r * (heavy ? 0.943 : 0.978);
  lathe('rubber', [
    [rim, -bead],
    [rim + 0.015, -half],
    [r * 0.76, -half * 1.035],
    [belt * 0.962, -bead],
    [belt, -half * 0.76],
    [belt, half * 0.76],
    [belt * 0.964, bead],
    [r * 0.78, half * 1.04],
    [rim + 0.019, half],
    [rim, bead],
    [rim, -bead],
  ]);
  for (const rr of [rim + 0.027, r * 0.779, r * 0.81])
    b.add('tread', new T.TorusGeometry(rr, r * 0.009, 5, 42), [0, 0, half * (rr < rim + 0.029 ? 1 : 1.034)]);
  for (let i = 0; i < count; i++) {
    for (const s of sides) {
      const a = (tau * (i + (s > 0 ? 0.32 : 0))) / count;
      const block = (z, d, angle, f, cap) => {
        const outer = r * f;
        const thick = outer - belt + cap,
          edge = ((r * tau) / count) * (heavy ? 0.71 : 0.8);
        const g = new T.BoxGeometry(edge, thick, d);
        g.rotateY(angle * s)
          .translate(0, outer - thick / 2 - 0.003, z * s)
          .rotateZ(a);
        b.add('tread', g);
      };
      block(half * 0.39, half * 0.74, 0.32, 1, 0.01);
      block(half * 0.855, half * 0.31, -0.21, 0.975, 0.039);
    }
  }
  lathe('trim', [
    [0, -bead],
    [rim, -bead],
    [rim + 0.012, bead],
    [rim - 0.008, bead + 0.018],
    [rim - 0.028, bead],
    [rim - 0.032, -bead * 0.55],
    [0, -bead * 0.55],
  ]);
  const ring = heavy ? 'paint' : 'alu';
  const face = bead + 0.014;
  lathe(ring, [
    [rim - 0.037, bead - 0.014],
    [rim + 0.008, bead - 0.01],
    [rim + 0.006, face],
    [rim - 0.032, face],
    [rim - 0.037, bead - 0.014],
  ]);
  b.rod('alu', rim * 0.795, [0, 0, 0.014], [0, 0, 0.033], 32);
  b.rod('body', rim * 0.56, [0, 0, 0.035], [0, 0, 0.058], 24);
  b.rod('body', rim * 0.438, [0, 0, -half], [0, 0, face], 18);
  b.rod(ring, rim * 0.393, [0, 0, face - 0.039], [0, 0, face + 0.012], 18, rim * 0.345);
  b.rod('dark', rim * 0.259, [0, 0, face + 0.012], [0, 0, face + 0.029], 12);
  const n = heavy ? 8 : 10;
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      c = Math.cos(a),
      s = Math.sin(a);
    const at = (d, z) => [c * rim * d, s * rim * d, z];
    b.rod('nickel', heavy ? 0.014 : 0.009, at(0.29, face + 0.007), at(0.29, face + 0.027), 6);
    if (heavy) b.rod('alu', 0.009, at(0.942, face), at(0.942, face + 0.009), 6);
    for (const v of sides) {
      const spoke = new T.BoxGeometry(rim * 0.62, rim * (heavy ? 0.13 : 0.084), 0.042);
      spoke
        .rotateZ(0.105 * v)
        .rotateY(0.17)
        .translate(rim * 0.613, v * rim * 0.09, bead - 0.053)
        .rotateZ(a);
      b.add(heavy ? 'trim' : 'bronze', spoke);
    }
    const lug = a + Math.PI / n;
    b.rod(
      'black',
      0.009,
      [Math.cos(lug) * rim * 0.68, Math.sin(lug) * rim * 0.68, 0.033],
      [Math.cos(lug) * rim * 0.68, Math.sin(lug) * rim * 0.68, 0.035],
      6
    );
  }
  return b.finish(new T.Group(), heavy ? 'Trail' : 'Rally');
}

function runningGear(rover, m) {
  const tire = finishWheel(wheel(m, R, 0.421, true));
  const chunks = new Map();
  function part(id, name, parent, build) {
    if (!chunks.has(id)) {
      const b = new Parts(m);
      build(b);
      chunks.set(id, b.finish(new T.Group(), id));
    }
    const o = chunks.get(id).clone();
    o.name = name;
    parent.add(o);
    return o;
  }
  for (const { s, sd, tag } of CORNERS) {
    const kn = part('Hub' + s, 'Knuckle_' + tag, rover, (b) => {
      b.rod('trim', 0.061, [0, 0, -0.21], [0, 0, 0.21]);
      b.rod('body', 0.135, [0, 0, 0], [0, 0.16 * s, 0], 14);
      b.box('paint', [-0.155, 0.16 * s, 0.064], [0.082, 0.08, 0.16], 0.024);
      for (const d of sides) b.rod('trim', 0.027, [0, 0, 0], [d * 0.2, 0.075 * s, 0.065]);
    });
    const spin = group(kn, 'Wheel_' + tag);
    const rim = tire.clone();
    rim.rotation.x = (-s * Math.PI) / 2;
    spin.add(rim);
    for (const name of ['UpperArm', 'LowerArm']) {
      part('Arm' + s, name + '_' + tag, rover, (b) => {
        for (const d of sides) {
          b.rod('trim', 0.035, [d * 0.25, 0, 0], [0, ARM_L * s, 0], 8, 0.043);
          b.rod('dark', 0.049, [d * 0.25 - 0.061, 0, 0], [d * 0.25 + 0.061, 0, 0]);
        }
        b.rod('body', 0.032, [-0.105, 0.31 * s, 0], [0.105, 0.31 * s, 0]);
        b.rod('alu', 0.052, [0, (ARM_L - 0.052) * s, 0], [0, (ARM_L + 0.035) * s, 0]);
      });
    }
    part('Halfshaft', 'Halfshaft_' + tag, rover, (b) => {
      b.rod('alu', 0.027, [0, 0, 0], [0, 0, 1]);
      for (const end of [0, 0.83]) b.rod('dark', 0.066, [0, 0, end], [0, 0, end + 0.17], 9);
    });
    if (sd) part('TieRod', 'TieRod_' + tag, rover, (b) => b.rod('trim', 0.02, [0, 0, 0], [0, 0, 1]));
    part('ShockLow', 'ShockLow_' + tag, rover, (b) => {
      b.rod('nickel', 0.025, [0, 0, -0.05], [0, 0, 0.31]);
      b.rod('dark', 0.075, [0, 0, 0.103], [0, 0, SH_LOW_PERCH]);
    });
    part('ShockUp', 'ShockUp_' + tag, rover, (b) => {
      b.rod('trim', 0.044, [0, 0, -0.046], [0, 0, 0.284], 12);
      b.rod('dark', 0.078, [0, 0, 0.031], [0, 0, SH_UP_PERCH]);
    });
    part('Spring', 'Spring_' + tag, rover, (b) => {
      const path = Array.from(
        { length: 85 },
        (_, j) =>
          new T.Vector3(0.063 * Math.cos((j * tau) / 12), 0.063 * Math.sin((j * tau) / 12), (j * SPRING_REST) / 84)
      );
      b.add('yellow', new T.TubeGeometry(new T.CatmullRomCurve3(path), 84, 0.011, 5, false));
    });
  }
}

// M.E.C. field surveyor. The shell is built Y-up, with the original Z-up
// suspension underneath. The body datum is 80 cm above the tire contact plane.
export function createRover() {
  const root = group(null, 'Rover'),
    m = finishes();
  finishVehicle(m);
  const cab = group(root, 'Expedition');
  cab.rotation.x = Math.PI / 2;
  cab.position.z = WZ - R;
  const b = new Parts(m);
  b.hull(
    'dark',
    [
      [-2.39, 0.59, 0.98, 0.61, 0.91],
      [-1.98, 0.414, 1.34, 0.644, 0.91],
      [1.93, 0.414, 1.34, 0.644, 0.91],
      [2.37, 0.68, 1.1, 0.64, 0.82],
    ],
    0.105
  );
  b.hull('body', [
    [-2.32, 1, 1.47, 0.87, 0.96],
    [-1.98, 0.96, 1.51, 0.98, 1.04],
    [1.94, 0.96, 1.51, 0.98, 1.02],
    [2.38, 1.03, 1.29, 0.8, 0.8],
  ]);
  b.hull(
    'porcelain',
    [
      [-2.26, 1.29, 1.59, 0.93, 0.88],
      [-1.99, 1.28, 1.86, 0.98, 0.85],
      [0.75, 1.28, 1.86, 0.98, 0.85],
      [1.96, 1.29, 1.724, 0.96, 0.86],
      [2.34, 1.26, 1.42, 0.84, 0.78],
    ],
    0.075
  );
  // Wraparound glazing and a raised roof visor.
  b.hull(
    'dark',
    [
      [-1.1, 1.74, 2.09, 0.905, 0.77],
      [-0.8, 1.74, 2.29, 0.905, 0.745],
      [1.08, 1.72, 2.29, 0.92, 0.73],
      [1.82, 1.66, 1.755, 0.917, 0.817],
    ],
    0.035
  );
  b.hull(
    'glass',
    [
      [0.67, 1.83, 2.259, 0.894, 0.779],
      [1.115, 1.81, 2.281, 0.898, 0.772],
      [1.765, 1.761, 1.804, 0.917, 0.79],
    ],
    0.014
  );
  b.hull(
    'paint',
    [
      [-1.1, 2.06, 2.18, 0.785, 0.757],
      [-0.79, 2.21, 2.36, 0.804, 0.734],
      [1.13, 2.21, 2.36, 0.8, 0.74],
      [1.27, 2.18, 2.235, 0.79, 0.77],
    ],
    0.035
  );
  b.box('dark', [0.03, 2.359, 0], [1.78, 0.029, 1.27], 0.012);
  for (const x of [-1.6, 0, 1.6]) {
    b.box('body', [x, 0.566, 0], [0.405, 0.285, 0.945], 0.068);
    for (const s of sides) {
      b.box('trim', [x, 1.047, s * 0.58], [0.24, 0.73, 0.137], 0.03, [s * 0.11, 0, 0]);
      b.box('dark', [x, 1.352, s * 1.138], [1.52, 0.049, 0.813], 0.021);
      const shell = [
        [x - 0.765, 1.406],
        [x - 0.58, 1.582],
        [x + 0.514, 1.582],
        [x + 0.76, 1.445],
        [x + 0.719, 1.385],
        [x - 0.74, 1.385],
      ];
      b.panel('porcelain', s * 1.149, 0.796, shell, 0.022);
      b.panel('body', s * 1.553, 0.03, [
        [x - 0.65, 1.436],
        [x - 0.54, 1.545],
        [x + 0.5, 1.545],
        [x + 0.637, 1.46],
        [x + 0.546, 1.428],
      ]);
      for (const dx of [-0.55, 0.55]) {
        b.rod('alu', 0.024, [x + dx, 1.471, s * 1.56], [x + dx, 1.471, s * 1.58], 6);
      }
      b.box('paint', [x + 0.405, 1.491, s * 1.573], [0.177, 0.045, 0.024], 0.008);
    }
  }
  for (const s of sides) {
    b.box('dark', [0, 0.68, s * 0.38], [4.38, 0.32, 0.24], 0.04);
    for (const x of [-1.6, 0, 1.6]) {
      for (const y of [0.35, 0.75]) b.rod('body', 0.052, [x - 0.34, y, s * 0.5], [x + 0.34, y, s * 0.5]);
    }
    // Door, pillars, rescue rail and hard cases.
    b.panel('glass', s * 0.908, 0.024, [
      [-0.824, 1.847],
      [-0.749, 2.142],
      [-0.585, 2.205],
      [0.319, 2.205],
      [0.513, 1.847],
    ]);
    b.panel(
      'paint',
      s * 0.939,
      0.089,
      [
        [-0.98, 1.575],
        [-0.982, 2.14],
        [-0.778, 2.275],
        [-0.609, 2.243],
        [-0.76, 2.103],
        [-0.79, 1.801],
        [-0.56, 1.595],
      ],
      0.014
    );
    b.panel('paint', s * 0.916, 0.096, [
      [0.336, 2.207],
      [0.49, 2.207],
      [0.723, 1.794],
      [0.553, 1.781],
    ]);
    b.pipe('body', 0.036, [
      [1.79, 1.78, s * 0.839],
      [1.08, 2.269, s * 0.756],
      [0.342, 2.268, s * 0.756],
    ]);
    b.box('paint', [0.145, 1.741, s * 0.948], [1.663, 0.131, 0.055], 0.02);
    b.box('dark', [-1.577, 1.88, s * 0.882], [1.01, 0.59, 0.246], 0.047);
    for (let j = 0; j < 9; j++)
      b.box('trim', [-1.988 + j * 0.102, 1.966, s * 1.014], [0.041, 0.295, 0.033], 0, [0, 0, -0.28]);
    b.box('paint', [-1.572, 2.159, s * 0.879], [1.047, 0.085, 0.269], 0.019);
    b.box('body', [-1.577, 1.698, s * 1.021], [0.93, 0.135, 0.026]);
    b.pipe('trim', 0.025, [
      [-2.14, 1.591, s * 1.364],
      [-2.091, 1.731, s * 1.364],
      [-0.962, 1.731, s * 1.364],
      [-0.88, 1.591, s * 1.364],
    ]);
    b.box('body', [0.132, 1.606, s * 1.207], [1.378, 0.071, 0.52], 0.027);
    b.box('paint', [0.14, 1.66, s * 1.207], [1.25, 0.1, 0.495], 0.023);
    for (const x of [-0.275, 0.518]) b.box('dark', [x, 1.672, s * 1.211], [0.077, 0.122, 0.51], 0.01);
    b.box('dark', [2.263, 1.36, s * 1.09], [0.26, 0.267, 0.729], 0.06);
    b.box('paint', [2.321, 1.384, s * 1.103], [0.194, 0.245, 0.661], 0.039);
    b.box('black', [2.423, 1.38, s * 1.119], [0.034, 0.178, 0.481], 0.016);
    for (const z of [0.985, 1.134, 1.282]) {
      b.rod('alu', 0.07, [2.422, 1.38, s * z], [2.455, 1.38, s * z], 14);
      b.rod('lamp', 0.053, [2.455, 1.38, s * z], [2.468, 1.38, s * z], 14);
    }
    b.box('dark', [-2.312, 1.351, s * 1.141], [0.112, 0.293, 0.667], 0.032);
    for (let j = 0; j < 3; j++)
      b.box('stop', [-2.379, 1.286 + j * 0.068, s * 1.155], [0.034, 0.034, 0.393], 0.012);
    for (const d of sides) {
      b.box('body', [d * 2.307, 0.896, s * 0.57], [0.266, 0.24, 0.187], 0.037);
      b.box('paint', [d * 2.386, 0.805, s * 0.739], [0.253, 0.239, 0.593], 0.05);
      b.add('red', new T.TorusGeometry(0.076, 0.021, 6, 14), [d * 2.495, 0.715, s * 0.672], [Math.PI / 2, 0, 0]);
    }
    // Deck-mounted aerials.
    b.rod('dark', 0.035, [-2.025, 2.06, s * 0.675], [-2.025, 2.321, s * 0.675]);
    b.rod('body', 0.014, [-2.025, 2.32, s * 0.675], [-2.166, 2.978, s * 0.675], 6, 0.006);
    b.rod('yellow', 0.017, [-2.166, 2.957, s * 0.675], [-2.166, 3.002, s * 0.675]);
    decal(cab, 'M.E.C.', 0.725, 0.13, [-1.58, 1.7, s * 1.037], [0, s > 0 ? 0 : Math.PI, 0]);
    decal(cab, '06', 0.341, 0.111, [1.6, 1.49, s * 1.57], [0, s > 0 ? 0 : Math.PI, 0]);
  }
  for (const d of sides) {
    b.box('dark', [d * 2.343, 1.229, 0], [0.105, 0.522, 1.469], 0.045);
    for (let j = 0; j < 6; j++) b.box('trim', [d * 2.411, 1.039 + j * 0.078, 0], [0.064, 0.026, 1.25]);
    b.box('trim', [d * 2.386, 0.782, 0], [0.168, 0.14, 1.593], 0.025);
    b.box('body', [d * 2.418, 0.865, 0], [0.202, 0.241, 0.727], 0.034);
    b.rod('alu', 0.093, [d * 2.491, 0.878, -0.236], [d * 2.491, 0.878, 0.236], 14);
    for (let i = -6; i <= 6; i++)
      b.rod('trim', 0.097, [d * 2.491, 0.878, i * 0.034], [d * 2.491, 0.878, i * 0.034 + 0.014], 12);
    b.box('dark', [d * 2.346, 1.538, 0], [0.114, 0.185, 0.52], 0.023);
    for (const z of [-0.139, 0, 0.139]) b.rod('blue', 0.054, [d * 2.395, 1.534, z], [d * 2.433, 1.534, z], 14);
  }
  b.box('dark', [-1.517, 1.961, 0], [1.108, 0.606, 1.473], 0.06);
  b.box('paint', [-1.516, 2.268, 0], [1.131, 0.144, 1.502], 0.046);
  for (const z of [-0.507, 0.507]) b.box('body', [-1.508, 2.255, z], [1.151, 0.196, 0.071], 0.01);
  for (let i = -2; i <= 2; i++) b.box('trim', [-1.52, 2.344, i * 0.16], [0.94, 0.023, 0.046]);
  for (const [r, y, h, key] of [
    [0.356, 2.37, 0.075, 'body'],
    [0.228, 2.445, 0.119, 'alu'],
    [0.282, 2.564, 0.103, 'glass'],
    [0.299, 2.667, 0.077, 'porcelain'],
  ]) {
    b.rod(key, r, [-0.284, y, 0], [-0.284, y + h, 0], 28);
  }
  b.box('body', [0.908, 2.4, 0], [0.226, 0.164, 1.396], 0.036);
  for (let j = -5; j <= 5; j++) b.box('lamp', [1.024, 2.399, j * 0.119], [0.032, 0.069, 0.096], 0.009);
  for (const s of sides) {
    b.pipe('dark', 0.013, [
      [1.772, 1.794, s * 0.716],
      [1.694, 1.87, s * 0.452],
      [1.639, 1.896, s * 0.179],
    ]);
    b.rod('trim', 0.01, [1.748, 1.812, s * 0.06], [1.645, 1.899, s * 0.569]);
    b.box('dark', [2.025, 1.63, s * 0.52], [0.315, 0.026, 0.354], 0.011, [0, 0, -0.551]);
    for (let j = 0; j < 4; j++)
      b.box('trim', [1.952 + 0.055 * j, 1.721 - 0.036 * j, s * 0.52], [0.025, 0.024, 0.303], 0, [0, 0, -0.53]);
    b.rod('trim', 0.024, [-2.193, 1.512, s * 0.915], [-2.177, 1.872, s * 0.915]);
    b.rod('dark', 0.026, [-2.177, 1.872, s * 0.915], [-2.105, 1.953, s * 0.871]);
    for (const x of [-1.6, 0, 1.6]) {
      for (const off of [-0.433, 0.433])
        b.rod('trim', 0.027, [x + off, 1.255, s * 0.81], [x + off, 1.395, s * 1.391]);
    }
  }
  // Bolted winch fairleads and the protective cage around the survey head.
  for (const d of sides) {
    for(const j of sides) {
      b.rod('nickel', .036, [d*2.563,.786,j*.276],[d*2.563,.977,j*.276],12);
      for(const k of [0,.113]) b.rod('alu',.026,[d*2.502,.776+k,j*.927],[d*2.527,.776+k,j*.927],6);
      b.rod('dark',.012,[-.284+.212*d,2.525,j*.203],[-.284+.212*d,2.704,j*.203]);
    }
    for (let i=-3;i<4;i++)
      b.box('trim',[d*2.406,1.224,i*.17],[.017,.428,.012]);
  }
  headlights(cab,2.468,1.38,1.134);
  b.finish(cab, 'Explorer');
  runningGear(root, m);
  return { root, mats: { Emit_Red: m.stop } };
}
