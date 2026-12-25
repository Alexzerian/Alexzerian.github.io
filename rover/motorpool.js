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
    amber: [0xfa5912, 0.29, 0.34],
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
  const ring = heavy ? 'amber' : 'alu';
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
      b.box('amber', [-0.155, 0.16 * s, 0.064], [0.082, 0.08, 0.16], 0.024);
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
    'amber',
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
      b.box('amber', [x + 0.405, 1.491, s * 1.573], [0.177, 0.045, 0.024], 0.008);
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
      'amber',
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
    b.panel('amber', s * 0.916, 0.096, [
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
    b.box('amber', [0.145, 1.741, s * 0.948], [1.663, 0.131, 0.055], 0.02);
    b.box('dark', [-1.577, 1.88, s * 0.882], [1.01, 0.59, 0.246], 0.047);
    for (let j = 0; j < 9; j++)
      b.box('trim', [-1.988 + j * 0.102, 1.966, s * 1.014], [0.041, 0.295, 0.033], 0, [0, 0, -0.28]);
    b.box('amber', [-1.572, 2.159, s * 0.879], [1.047, 0.085, 0.269], 0.019);
    b.box('body', [-1.577, 1.698, s * 1.021], [0.93, 0.135, 0.026]);
    b.pipe('trim', 0.025, [
      [-2.14, 1.591, s * 1.364],
      [-2.091, 1.731, s * 1.364],
      [-0.962, 1.731, s * 1.364],
      [-0.88, 1.591, s * 1.364],
    ]);
    b.box('body', [0.132, 1.606, s * 1.207], [1.378, 0.071, 0.52], 0.027);
    b.box('amber', [0.14, 1.66, s * 1.207], [1.25, 0.1, 0.495], 0.023);
    for (const x of [-0.275, 0.518]) b.box('dark', [x, 1.672, s * 1.211], [0.077, 0.122, 0.51], 0.01);
    b.box('dark', [2.263, 1.36, s * 1.09], [0.26, 0.267, 0.729], 0.06);
    b.box('amber', [2.321, 1.384, s * 1.103], [0.194, 0.245, 0.661], 0.039);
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
      b.box('amber', [d * 2.386, 0.805, s * 0.739], [0.253, 0.239, 0.593], 0.05);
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
  b.box('amber', [-1.516, 2.268, 0], [1.131, 0.144, 1.502], 0.046);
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

// #55 runs staggered, nearly slick tires with a deep negative-offset rim.
function slick(m, r, w) {
  const parts = new Parts(m),
    h = w / 2,
    rim = r * 0.61;
  function turn(key, profile) {
    parts.add(
      key,
      new T.LatheGeometry(
        profile.map((v) => new T.Vector2(...v)),
        64
      ).rotateX(Math.PI / 2)
    );
  }
  turn('rubber', [
    [rim, -h],
    [r * 0.79, -h],
    [r * 0.914, -h * 0.976],
    [r * 0.972, -h * 0.894],
    [r * 0.995, -h * 0.75],
    [r, -h * 0.55],
    [r, h * 0.55],
    [r * 0.997, h * 0.76],
    [r * 0.982, h * 0.873],
    [r * 0.941, h * 0.951],
    [r * 0.88, h * 0.998],
    [r * 0.78, h * 1.016],
    [r * 0.695, h * 1.01],
    [rim, h * 0.963],
    [rim, -h],
  ]);
  // Rolled bead and rim lip.
  turn('racing', [
    [0, -h],
    [rim, -h],
    [rim + 0.009, h * 0.914],
    [rim, h * 0.999],
    [rim - 0.012, h * 1.01],
    [rim - 0.02, h * 0.952],
    [rim - 0.026, -h * 0.44],
    [0, -h * 0.44],
  ]);
  for (const k of [0.649, 0.696, 0.931])
    parts.add('tread', new T.TorusGeometry(k * r, 0.0036, 5, 56), [
      0,
      0,
      h * (k > 0.9 ? 0.955 : k > 0.68 ? 1.014 : 0.982),
    ]);
  parts.rod('trim', rim * 0.839, [0, 0, -h * 0.415], [0, 0, -h * 0.348], 32);
  parts.rod('black', rim * 0.62, [0, 0, -h * 0.334], [0, 0, -h * 0.22], 24);
  parts.rod('racing', rim * 0.297, [0, 0, -h * 0.4], [0, 0, 0.033], 18);
  parts.rod('red', rim * 0.16, [0, 0, 0.033], [0, 0, 0.048], 10);
  parts.rod('trim', rim * 0.099, [0, 0, 0.048], [0, 0, 0.059], 6);
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    parts.add(
      'racing',
      new T.BoxGeometry(rim * 0.726, 0.067, 0.041)
        .rotateY(-0.36)
        .translate(0.541 * rim, 0, h * 0.13)
        .rotateZ(a)
    );
    parts.rod(
      'trim',
      0.009,
      [rim * Math.cos(a) * 0.234, rim * Math.sin(a) * 0.234, 0.034],
      [rim * Math.cos(a) * 0.234, rim * Math.sin(a) * 0.234, 0.043],
      6
    );
  }
  const lip = () => new T.TorusGeometry(rim - 0.011, 0.004, 5, 58, 0.38);
  parts.add('red', lip().rotateZ(-1.18), [0, 0, h * 1.012]);
  parts.add('alu', lip().rotateZ(2.1), [0, 0, h * 1.012]);
  const obj = parts.finish(new T.Group(), 'Slick');
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.translate(256, 256);
  ctx.font = '900 30px Arial';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#767873';
  for (const word of ['STRADA', 'R  /  55']) {
    const step = 0.134;
    ctx.rotate(-word.length * step * 0.5);
    for (const l of word) {
      ctx.fillText(l, 0, -194);
      ctx.rotate(step);
    }
    ctx.rotate(Math.PI - word.length * step * 0.5);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const text = new T.Mesh(
    new T.PlaneGeometry(2 * r, 2 * r),
    new T.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.9 })
  );
  text.position.z = h * 1.02;
  obj.add(text);
  return finishWheel(obj);
}

function raceShell(root, m) {
  const b = new Parts(m);
  // The central tub stays narrow inside the wheel wells.
  b.hull('black', [
    [-2.114, 0.212, 0.58, 0.565],
    [-1.8, 0.119, 0.675, 0.605],
    [-0.94, 0.107, 0.71, 0.619],
    [0.9, 0.107, 0.67, 0.643],
    [2.2, 0.155, 0.497, 0.576],
  ]);
  b.hull(
    'stone',
    [
      [-0.97, 0.31, 0.846, 0.706],
      [-0.695, 0.212, 0.904, 0.776, 0.731],
      [0.885, 0.208, 0.835, 0.792, 0.771],
      [1.049, 0.29, 0.759, 0.669, 0.716],
    ],
    0.055
  );
  b.hull(
    'stone',
    [
      [0.81, 0.38, 0.847, 0.7, 0.74],
      [1.195, 0.339, 0.802, 0.59, 0.66],
      [1.827, 0.314, 0.744, 0.578, 0.641],
      [2.118, 0.306, 0.672, 0.713, 0.667],
      [2.238, 0.36, 0.544, 0.699, 0.682],
    ],
    0.038
  );
  b.hull(
    'carbon',
    [
      [-2.227, 0.337, 0.773, 0.566, 0.625],
      [-2.12, 0.292, 0.867, 0.592, 0.617],
      [-1.04, 0.256, 0.954, 0.61, 0.643],
      [-0.72, 0.241, 0.875, 0.67, 0.68],
    ],
    0.033
  );
  // Cockpit. The sloped side glazing meets the pillars at the belt line.
  b.box('racing', [-0.598, 0.986, 0], [0.152, 0.42, 1.365], 0.017, [0, 0, -0.29]);
  b.box('carbon', [0.623, 0.872, 0], [0.393, 0.102, 1.369], 0.027);
  b.box('black', [0.481, 0.938, 0.357], [0.114, 0.06, 0.333], 0.025);
  b.rod('trim', 0.022, [0.45, 0.918, 0.36], [0.266, 0.976, 0.36]);
  b.add('racing', new T.TorusGeometry(0.119, 0.014, 6, 20), [0.278, 0.972, 0.36], [0, 1.15, 0]);
  for (const s of sides) {
    b.box('racing', [-0.208, 0.916, s * 0.343], [0.137, 0.317, 0.327], 0.043, [0, 0, 0.137]);
    b.box('carbon', [-0.226, 1.071, s * 0.343], [0.136, 0.138, 0.206], 0.04);
    b.rod('oxide', 0.021, [-0.46, 0.87, s * 0.595], [-0.345, 1.138, -s * 0.505]);
    b.rod('carbon', 0.026, [0.359, 1.166, s * 0.603], [0.933, 0.831, s * 0.694]);
    b.rod('carbon', 0.033, [0.348, 1.155, s * 0.598], [0.348, 1.142, s * 0.711]);
  }
  b.hull(
    'stone',
    [
      [-0.871, 1.104, 1.143, 0.605, 0.564],
      [-0.531, 1.164, 1.232, 0.632, 0.603],
      [0.306, 1.162, 1.221, 0.644, 0.617],
      [0.451, 1.138, 1.182, 0.651, 0.633],
    ],
    0.02
  );
  b.box('window', [0.652, 1.018, 0], [0.674, 0.009, 1.338], 0, [0, 0, -0.51]);
  b.hull(
    'stone',
    [
      [-0.649, 1.213, 1.272, 0.414, 0.391],
      [-0.463, 1.213, 1.302, 0.403, 0.381],
      [0.198, 1.207, 1.236, 0.379, 0.361],
    ],
    0.01
  );
  for (let j = 0; j < 7; j++)
    b.box('carbon', [-0.494 + 0.075 * j, 1.305 - j * 0.0076, 0], [0.036, 0.008, 0.62], 0, [0, 0, -0.104]);
  // Engine, transverse braces, rear cooling pack and twin exhausts.
  b.box('dark', [-1.587, 0.862, 0], [1.08, 0.204, 1.026], 0.051);
  b.box('racing', [-1.003, 1.032, 0], [0.495, 0.151, 0.958], 0.035, [0, 0, 0.19]);
  b.box('black', [-1.25, 1.024, 0], [0.056, 0.093, 0.812], 0.019);
  for (let i = -4; i <= 4; i++) b.box('trim', [-1.28, 1.031, i * 0.085], [0.027, 0.062, 0.019]);
  for (const s of sides) {
    b.box('body', [-1.614, 0.99, s * 0.225], [0.552, 0.112, 0.373], 0.027);
    for (let i = 0; i < 8; i++) b.box('trim', [-1.85 + i * 0.064, 1.057, s * 0.218], [0.024, 0.022, 0.31]);
    b.pipe('racing', 0.035, [
      [-2.183, 0.652, s * 0.462],
      [-2.023, 0.95, s * 0.449],
      [-1.324, 1.041, s * 0.495],
      [-0.811, 1.154, s * 0.52],
    ]);
    b.pipe('trim', 0.022, [
      [-2.029, 0.952, s * 0.45],
      [-1.378, 1.101, -s * 0.422],
    ]);
    b.rod('carbon', 0.085, [-2.231, 0.476, s * 0.45], [-1.847, 0.739, s * 0.286], 12);
    b.rod('nickel', 0.086, [-2.275, 0.449, s * 0.47], [-2.143, 0.506, s * 0.47], 20);
    b.rod('black', 0.069, [-2.278, 0.447, s * 0.47], [-2.256, 0.461, s * 0.47], 20);
    b.box('dark', [-2.202, 0.625, s * 0.411], [0.091, 0.132, 0.434], 0.026);
    for (const y of [0.59, 0.643]) b.box('stop', [-2.255, y, s * 0.41], [0.022, 0.028, 0.388], 0.006);
    b.box('oxide', [-2.175, 0.319, s * 0.619], [0.156, 0.198, 0.168], 0.037);
  }
  b.box('dark', [-2.167, 0.276, 0], [0.255, 0.11, 1.444], 0.016);
  for (let i = -3; i <= 3; i++)
    b.box('racing', [-2.079, 0.211, i * 0.167], [0.437, 0.118, 0.019], 0, [0, 0, -0.14]);
  b.rod('black', 0.009, [0.31, 1.2, -0.509], [-0.471, 1.506, -0.553], 7, 0.004);
  b.rod('black', 0.025, [0.31, 1.203, -0.509], [0.31, 1.244, -0.509], 8);
  for (const s of sides) {
    // Door skin, side armor and the exposed fasteners of the outrigger.
    const plate = (key, z, depth, points, r = 0.008) => b.panel(key, s * z, depth, points, r);
    const bolt = (x, y, z, r = 0.017) => {
      b.rod('black', r * 1.43, [x, y, s * z], [x, y, s * (z + 0.004)], 10);
      b.rod('trim', r, [x, y, s * (z + 0.004)], [x, y, s * (z + 0.015)], 6);
    };
    plate('black', 0.787, 0.021, [
      [-0.58, 0.298],
      [-0.493, 0.826],
      [0.851, 0.834],
      [0.977, 0.721],
      [0.946, 0.253],
      [-0.35, 0.214],
    ]);
    plate(
      'stone',
      0.808,
      0.033,
      [
        [-0.515, 0.343],
        [-0.451, 0.804],
        [0.83, 0.815],
        [0.949, 0.71],
        [0.926, 0.268],
        [0.729, 0.231],
        [-0.35, 0.229],
      ],
      0.006
    );
    plate(
      'window',
      0.75,
      0.007,
      [
        [-0.684, 0.835],
        [-0.571, 1.157],
        [0.317, 1.144],
        [0.859, 0.84],
      ],
      0
    );
    b.rod('black', 0.021, [-0.652, 0.837, s * 0.748], [0.817, 0.837, s * 0.748]);
    b.rod('black', 0.022, [0.259, 1.159, s * 0.725], [0.842, 0.834, s * 0.741]);
    b.pipe('stone', 0.029, [
      [-0.747, 1.145, s * 0.668],
      [0.273, 1.163, s * 0.715],
      [0.437, 1.107, s * 0.741],
      [0.931, 0.837, s * 0.785],
    ]);
    b.pipe('stone', 0.033, [
      [0.354, 1.18, s * 0.605],
      [0.932, 0.837, s * 0.71],
    ]);
    b.rod('carbon', 0.024, [-0.33, 0.858, s * 0.769], [-0.282, 1.149, s * 0.765]);
    b.rod('trim', 0.011, [-0.101, 0.865, s * 0.767], [-0.085, 1.122, s * 0.763]);
    b.pipe('racing', 0.022, [
      [0.597, 0.749, s * 0.816],
      [0.614, 0.854, s * 0.902],
      [0.641, 0.907, s * 0.985],
    ]);
    b.box('carbon', [0.619, 0.922, s * 0.977], [0.09, 0.088, 0.163], 0.021);
    b.box('alu', [0.569, 0.924, s * 0.979], [0.012, 0.061, 0.119]);
    b.rod('black', 0.025, [-0.382, 0.715, s * 0.825], [-0.382, 0.715, s * 0.843], 12);
    for (const [x, y] of [
      [-0.124, 0.252],
      [0.431, 0.254],
      [0.748, 0.263],
      [0.886, 0.683],
    ])
      bolt(x, y, 0.826, 0.011);
    b.box('carbon', [0.04, 0.157, s * 0.82], [1.879, 0.146, 0.173], 0.016);
    b.box('racing', [0.04, 0.101, s * 0.854], [1.924, 0.061, 0.184], 0.014);
    for (const x of [0.033, 0.513]) {
      b.rod('trim', 0.048, [x, 0.163, s * 0.89], [x, 0.163, s * 0.923], 12);
      bolt(x, 0.163, 0.924, 0.023);
    }
    b.pipe('trim', 0.016, [
      [-0.41, 0.219, s * 0.912],
      [0.631, 0.218, s * 0.912],
      [0.822, 0.162, s * 0.915],
      [0.999, 0.151, s * 0.91],
    ]);
    plate('carbon', 0.775, 0.114, [
      [-1.111, 0.493],
      [-1.02, 0.836],
      [-0.779, 0.986],
      [-0.495, 0.757],
      [-0.468, 0.545],
      [-0.146, 0.42],
      [-0.281, 0.149],
      [-0.784, 0.19],
    ]);
    plate('armor', 0.841, 0.104, [
      [-1.203, 0.849],
      [-1.101, 1.101],
      [-0.75, 1.162],
      [-0.632, 1.058],
      [-0.405, 0.936],
      [-0.542, 0.849],
      [-0.594, 0.73],
      [-1.096, 0.743],
    ]);
    plate('carbon', 0.873, 0.078, [
      [-1.029, 0.703],
      [-0.595, 0.697],
      [-0.463, 0.501],
      [-0.177, 0.354],
      [-0.216, 0.178],
      [-0.633, 0.221],
      [-0.811, 0.316],
    ]);
    plate('armor', 0.907, 0.062, [
      [-0.726, 0.705],
      [-0.555, 0.706],
      [-0.45, 0.534],
      [-0.102, 0.403],
      [-0.165, 0.244],
      [-0.586, 0.42],
    ]);
    plate('carbon', 0.883, 0.092, [
      [-0.819, 0.333],
      [-0.531, 0.363],
      [-0.18, 0.19],
      [-0.259, 0.092],
      [-0.844, 0.114],
    ]);
    plate('armor', 0.65, 0.126, [
      [-2.243, 0.718],
      [-2.141, 0.957],
      [-1.335, 1.026],
      [-1.086, 1.106],
      [-1.174, 0.782],
      [-1.67, 0.816],
      [-2.066, 0.748],
    ]);
    for (const [x, y] of [
      [-1.144, 0.839],
      [-1.057, 1.07],
      [-0.826, 1.115],
      [-0.628, 0.797],
      [-0.497, 0.928],
    ])
      bolt(x, y, 0.899);
    for (const [x, y] of [
      [-0.604, 0.659],
      [-0.176, 0.365],
      [-0.719, 0.224],
      [-0.392, 0.195],
    ])
      bolt(x, y, 0.942, 0.014);
    for (let j = 0; j < 5; j++) b.box('trim', [-0.517, 0.753 + j * 0.015, s * 0.86], [0.091, 0.007, 0.018]);
    b.pipe('carbon', 0.029, [
      [-2.177, 0.847, s * 0.413],
      [-2.05, 1.011, s * 0.446],
      [-1.379, 1.084, s * 0.424],
      [-1.04, 1.094, s * 0.438],
    ]);
    b.pipe('trim', 0.021, [
      [-0.844, 0.237, s * 0.706],
      [-1.155, 0.219, s * 0.699],
      [-1.522, 0.476, s * 0.731],
    ]);
    b.box('racing', [-0.948, 0.29, s * 0.758], [0.212, 0.129, 0.124], 0.012, [0, 0, -0.175]);
    bolt(-0.948, 0.295, 0.82, 0.029);
    b.rod('black', 0.01, [-2.095, 0.942, s * 0.721], [-1.205, 0.981, s * 0.721]);
    for (const x of [-2.061, -1.856, -1.405, -1.262]) bolt(x, 0.851, 0.714, 0.011);
    decal(root, '55', 0.447, 0.255, [-0.085, 0.563, s * 0.83], [0, s > 0 ? 0 : Math.PI, 0], '#101316', '', true);
    decal(root, 'ARX  /  55', 0.255, 0.046, [0.714, 0.418, s * 0.831], [0, s > 0 ? 0 : Math.PI, 0], '#222829');
    decal(
      root,
      'MEC SPORT',
      0.186,
      0.039,
      [-0.899, 0.798, s * 0.902],
      [0, s > 0 ? 0 : Math.PI, 0],
      '#e6ded5',
      '#8a4233',
      true
    );
  }

  // Inset hood vents, recessed lamp pods, and a three-piece armored nose.
  b.hull(
    'stone',
    [
      [0.927, 0.795, 0.847, 0.464],
      [1.193, 0.767, 0.857, 0.448],
      [1.854, 0.711, 0.777, 0.396],
      [1.958, 0.703, 0.733, 0.39],
    ],
    0.012
  );
  for (let i = 0; i < 4; i++)
    b.box('black', [1.656 + i * 0.057, 0.808 - i * 0.007, 0], [0.039, 0.012, 0.661], 0, [0, 0, -0.118]);
  for (const z of [-0.4, 0.4]) {
    b.rod('dark', 0.01, [0.925, 0.904, z], [0.81, 0.946, z + 0.183]);
    b.rod('black', 0.012, [0.824, 0.939, z - 0.261], [0.824, 0.939, z + 0.231]);
  }
  b.box('black', [2.211, 0.454, 0], [0.129, 0.298, 1.248], 0.029);
  for (let j = 0; j < 6; j++) b.box('trim', [2.285, 0.361 + j * 0.038, 0], [0.04, 0.009, 0.872]);
  b.box('carbon', [2.146, 0.127, 0], [0.538, 0.056, 1.659], 0.018);
  for (const s of sides) {
    b.panel(
      'oxide',
      s * 0.675,
      0.256,
      [
        [1.94, 0.132],
        [1.863, 0.423],
        [1.882, 0.479],
        [2.305, 0.464],
        [2.319, 0.412],
        [2.216, 0.153],
      ],
      0.015
    );
    b.panel(
      'black',
      s * 0.645,
      0.301,
      [
        [1.857, 0.465],
        [1.857, 0.478],
        [2.198, 0.49],
        [2.288, 0.463],
      ],
      0.004
    );
    b.panel('racing', s * 0.752, 0.149, [
      [2.114, 0.129],
      [2.242, 0.411],
      [2.321, 0.397],
      [2.375, 0.187],
      [2.311, 0.116],
    ]);
    b.rod('trim', 0.024, [2.227, 0.156, s * 0.839], [2.309, 0.378, s * 0.834]);
    for (const [x, y] of [
      [1.955, 0.38],
      [2.012, 0.177],
      [2.302, 0.235],
    ]) {
      b.rod('dark', 0.016, [x, y, s * 0.793], [x, y, s * 0.842], 6);
    }
    b.rod('trim', 0.022, [2.025, 0.133, s * 0.827], [2.297, 0.133, s * 0.827]);
    b.box('carbon', [2.156, 0.569, s * 0.585], [0.17, 0.178, 0.236], 0.022, [0, 0, 0.269]);
    b.box('glass', [2.239, 0.597, s * 0.585], [0.025, 0.131, 0.204], 0.011, [0, 0, 0.282]);
    for (const z of [0.531, 0.613]) {
      b.rod('alu', .04, [2.24,.584,s*z], [2.262,.584,s*z], 16);
      b.rod('lamp', .029, [2.262,.584,s*z], [2.272,.584,s*z], 16);
    }
    // A removable rally light pod with individual bezels, brackets and guards.
    b.rod('trim',.017,[2.273,.46,s*.32],[2.306,.571,s*.32]);
    b.rod('black',.021,[2.306,.531,0],[2.306,.531,s*.395]);
    for (const z of [.113,.34]) {
      const y = z>.2?.616:.633;
      b.rod('racing',.108,[2.199,y,s*z],[2.344,y,s*z],20);
      b.rod('nickel',.097,[2.339,y,s*z],[2.361,y,s*z],20);
      b.rod('dark',.087,[2.36,y,s*z],[2.37,y,s*z],20);
      b.rod('lamp',.08,[2.368,y,s*z],[2.376,y,s*z],20);
      for (const d of sides)
        b.rod('trim',.004,[2.381,y-.071,s*z+d*.032],[2.381,y+.071,s*z+d*.032],5);
    }
    b.pipe('racing', 0.041, [
      [2.335, 0.146, s * 0.683],
      [2.42, 0.286, s * 0.561],
      [2.368, 0.406, s * 0.458],
    ]);
    b.panel(
      'carbon',
      s * 0.399,
      0.197,
      [
        [2.127, 0.194],
        [2.281, 0.47],
        [2.384, 0.456],
        [2.459, 0.247],
        [2.418, 0.143],
      ],
      0.018
    );
    b.panel(
      'racing',
      s * 0.224,
      0.087,
      [
        [2.173, 0.238],
        [2.236, 0.561],
        [2.311, 0.519],
        [2.45, 0.281],
        [2.404, 0.127],
      ],
      0.017
    );
    for (const y of [0.224, 0.332]) b.rod('trim', 0.016, [2.3, y, s * 0.496], [2.3, y, s * 0.515], 6);
    b.rod('racing', 0.051, [1.449, 0.402, s * 0.41], [1.449, 0.402, s * 0.849]);
    b.rod('trim', 0.029, [1.271, 0.569, s * 0.552], [1.461, 0.393, s * 0.783]);
    b.rod('racing', 0.045, [-1.52, 0.45, s * 0.534], [-1.52, 0.45, s * 0.919]);
    b.rod('trim', 0.032, [-1.168, 0.635, s * 0.564], [-1.525, 0.448, s * 0.84]);
  }
  b.box('armor', [2.349, 0.332, 0], [0.134, 0.316, 0.423], 0.027, [0, 0, 0.39]);
  b.box('black', [2.439, 0.268, 0], [0.048, 0.13, 0.327], 0.019, [0, 0, 0.39]);
  headlights(root,2.385,.62,.318);
  b.finish(root, 'Interceptor');
}

export function createRacer() {
  const root = group(null, 'Racer55');
  const m = {
    ...finishes(),
    ...palette({
      racing: [0x131619, 0.66, 0.33],
      carbon: [0x2c3338, 0.36, 0.5],
      armor: [0x4a545d, 0.44, 0.46],
      stone: [0xd6d9cf, 0.19, 0.34],
      oxide: [0x984634, 0.4, 0.51],
      window: [
        0x14202b,
        0.32,
        0.12,
        { envMapIntensity: 1.2, transparent: true, opacity: 0.51, depthWrite: false, side: T.DoubleSide },
      ],
    }),
  };
  finishVehicle(m);
  m.rubber.color.setHex(0x252a2c);
  raceShell(root, m);
  const front = slick(m, 0.372, 0.32),
    rear = slick(m, 0.455, 0.489);
  const corners = [];
  for (const [axle, xw, z, radius, tire] of [
    ['F', 1.45, 0.915, 0.372, front],
    ['R', -1.52, 0.945, 0.455, rear],
  ]) {
    for (const sign of sides) {
      const tag = axle + (sign < 0 ? 'L' : 'R');
      const pivot = group(root, 'WheelPivot_' + tag),
        spin = group(pivot, 'WheelSpin_' + tag);
      const mesh = tire.clone();
      mesh.rotation.y = sign > 0 ? 0 : Math.PI;
      spin.add(mesh);
      const c = { tag, xw, zw: z * sign, restY: radius, radius, s: -sign, sd: axle === 'F' ? 1 : 0, pivot, spin };
      pivot.position.set(c.xw, c.restY, c.zw);
      corners.push(c);
    }
  }
  return {
    root,
    corners,
    brakeMaterial: m.stop,
    applyPose(dz, steer, spinAngles) {
      corners.forEach((c, i) => {
        c.pivot.position.y = c.restY + dz[i];
        c.pivot.rotation.y = steer * c.sd;
        c.spin.rotation.z = -spinAngles[i];
      });
    },
  };
}
