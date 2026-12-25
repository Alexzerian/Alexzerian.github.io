import { noise2 } from './materials.js';

// The river is the zero contour of the same height field used by the tires.
// Positive Z is south. The two channel mouths extend beyond both world edges.
export const start = { x: -18, z: 79, yaw: Math.PI / 2 };
export const landing = { x: -18, z: -89 };
export const tracks = [
  [[-18, 117], [-18, 79], [-18, 42], [-18, 12], [-18, -18], [-18, -52], [-18, -89], [-25, -104], [-47, -112]],
  [[-18, 75], [-46, 68], [-64, 72], [-89, 63], [-105, 48], [-105, 23], [-102, 3], [-92, -15], [-86, -47], [-69, -63], [-45, -73], [-18, -89]],
  [[-18, 66], [11, 61], [34, 71], [50, 68], [72, 52], [83, 29], [83, -9], [77, -43], [71, -65], [48, -80], [25, -74], [-5, -87], [-18, -89]],
  [[-105, 48], [-129, 60], [-139, 93], [-110, 119], [-68, 114], [-35, 126], [-18, 117], [7, 105], [38, 117], [86, 105], [97, 78], [72, 52]],
  [[-86, -47], [-118, -69], [-127, -95], [-101, -117], [-76, -125], [-47, -112], [-15, -126], [23, -119], [45, -122], [73, -94], [71, -65]],
];
export const camps = [
  { x: -31, z: 85, hx: 4.4, hz: 3.3, name: 'SOUTH YARD' },
  { x: -30, z: -91, hx: 4.4, hz: 3.3, name: 'NORTH MILL' },
  { x: 58, z: -89, hx: 4.4, hz: 3.3, name: 'EAST CAMP' },
];
export function inCamp(x, z, pad = 0) {
  return camps.some(c => Math.abs(x - c.x) < c.hx + pad && Math.abs(z - c.z) < c.hz + pad);
}
export function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}
export function ease(x, lo, hi) {
  const u = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return u * u * (3 - 2 * u);
}
const size = 721;
const height = new Float32Array(size * size);
const roads = new Float32Array(size * size).fill(36);
const mud = new Float32Array(size * size);
export function sample(field, x, z) {
  const u = Math.max(0, Math.min(719.99999, 360 + x * 2));
  const v = Math.max(0, Math.min(719.99999, 360 + z * 2));
  const i = (u | 0) + (v | 0) * size, s = u % 1, t = v % 1;
  return (field[i] * (1 - s) + field[i + 1] * s) * (1 - t) +
    (field[i + size] * (1 - s) + field[i + size + 1] * s) * t;
}
export const bed = (x, z) => sample(height, x, z);
export const routeDistance = (x, z) => sample(roads, x, z);
export const softness = (x, z) => sample(mud, x, z);

function rasterRoad([ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, den = dx * dx + dz * dz;
  for (let z = Math.min(az, bz) - 12; z <= Math.max(az, bz) + 12; z += .5) {
    for (let x = Math.min(ax, bx) - 12; x <= Math.max(ax, bx) + 12; x += .5) {
      const s = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / den));
      const i = 360 + x * 2 + (360 + z * 2) * size;
      roads[i] = Math.min(roads[i], Math.hypot(x - ax - s * dx, z - az - s * dz));
    }
  }
}

// Gravel spits are elongated along the current. Offset the crown from the
// waterline to leave a gradual slip face on the downstream end of each bar.
const bars = [
  [-29, 1, 30, 12, -.16, 1.5], [-4, -4, 19, 7, -.24, .75],
  [-112, 5, 27, 11, .24, 1.65], [-83, 13, 16, 5, .1, .65],
  [60, -12, 23, 10, -.1, 1.12], [87, -10, 17, 6, .19, .6],
  [116, 20, 19, 7, -.24, 1.2], [17, 19, 11, 4, -.2, .39],
  [-59, -22, 14, 5, .15, .63], [-148, -12, 16, 6, .15, .62],
];
function buildLandscape() {
  for (const path of tracks) for (let i = 1; i < path.length; i++) rasterRoad(path[i - 1], path[i]);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i - 360) / 2, z = (j - 360) / 2, k = j * size + i;
    const broad = noise2(x * .031 + 4.7, z * .036 + 28);
    const hummock = noise2(x * .115 + 24, z * .112 - 6);
    const grit = noise2(x * .46, z * .46);
    const lane = 1 - ease(roads[k], 1.8, 4.3);
    const clearing = Math.min(1, ...camps.map(c => ease(Math.hypot(x - c.x, z - c.z), 6.2, 14)));
    const rough = clearing * (1 - lane * .87);
    const meander = Math.sin(x * .045) * 6 + Math.sin(x * .079 + 1) * 2.8;
    const width = 37 + Math.cos(x * .062) * 6.8 + Math.sin(x * .118) * 2.4;
    const bank = Math.abs(z - meander) - width + (broad - .5) * 15 + (hummock - .5) * 4;
    const ford = 1 - ease(roads[k], 2.7, 12);
    const bottom = -.92 - .53 * broad + .13 * hummock;
    const shelf = -.28 - .085 * hummock - .17 * ease(Math.abs(x + 18), 9, 48) - .135 * ease(-x, 60, 94);
    let h = Math.max(bottom + ford * (shelf - bottom), bank * .103);
    if (bank > 0) {
      const hills = noise2(x * .014 + 34, z * .014 + 1.7);
      const upland = 2.3 + 10 * hills + 4 * (broad - .5) * rough + 2.2 * Math.cos(x * .047);
      h = Math.min(2.4, h) + ease(bank, 10, 75) * upland +
        ease(Math.abs(z), 121, 182) * (12 + 21 * hills + 6 * broad);
      h += ease(bank, 0, 8) * rough * (.6 * (hummock - .5) + .11 * (grit - .5));
    }
    if (Math.abs(z) < 36) for (const [cx, cz, rx, rz, skew, top] of bars) {
      const dx = x - cx;
      if (Math.abs(dx) > rx * 1.4) continue;
      const u = dx / rx, v = (z - cz - dx * skew + (hummock - .5) * 1.7) / rz;
      const crown = 1 - u * u - v * v + (broad - .5) * .45;
      h = Math.max(h, crown * (crown > 0 ? top : .95) + (grit - .5) * .038);
    }
    const track = 1 - ease(Math.abs(roads[k] - 1.02), .1, .58);
    h += (grit - .5) * .035 - track * .055 - lane * .06;
    for (const c of camps) {
      const dist = Math.hypot(x - c.x, z - c.z);
      h += ((c.z < 0 ? 5.5 : 5.9) - h) * (1 - ease(dist, 6, 20));
    }
    // Grade the haul road onto a firm gravel shelf. Flanking mud and the
    // unmarked channels are left deep, and both yards have level starting pads.
    const centre = 1 - ease(Math.abs(x + 18), 3.25, 10);
    const landingGrade = z > 0 ? Math.min(6.6, (z - 31.5) * .155) : Math.min(5.6, (-z - 39.5) * .137);
    const shoal = Math.max(-.30, .68 - .0082 * (z + .75) ** 2);
    const crown = Math.max(shoal, landingGrade) + (hummock-.5) * .052 + (grit-.5)*.026 - track*.032;
    // Ease the eastbound exit of North Mill into the hillside. The old
    // narrow blend made a short, abrupt ramp at the edge of the yard.
    const mill = 1 - ease(Math.abs(z + 88), 4, 11);
    const apron = x > -18 ? Math.max(centre, mill * (1 - ease(x + 18, 2.5, 15))) : centre;
    h += (crown - h) * apron * (1 - ease(Math.abs(z), 95, 112));
    height[k] = h;
    const silt = (1 - ease(h, .23, 1.6)) * ease(h, -.32, -.05);
    const clay = ease(broad + .28 * hummock, .65, 1.08) * lane * ease(h, 0, 1);
    mud[k] = Math.min(1, Math.max(silt * (.34 + .53 * hummock), clay) * clearing * (1-.61*centre) * (1-.63*lane*(1-centre)));
    // Wide clay stretch on the dry approach, north of South Yard. It
    // tapers into the road before the water and leaves the side routes open.
    if (z > 39 && z < 71 && Math.abs(x + 18) < 7) {
      const along = ease(z, 40, 47) * (1 - ease(z, 64, 70));
      const across = 1 - ease(Math.abs(x + 18 + (broad - .5) * 1.4), 3.1, 5.8);
      mud[k] = Math.max(mud[k], along * across * (.65 + .28 * hummock + .07 * grit));
    }
  }
  // Ease the two off-road approaches into the gravel bars without changing
  // the high banks beside them. Smooth perpendicular and along the tire line.
  const smoothed = height.slice();
  for (let pass=0; pass<4; pass++) {
    for (let z=231; z<490; z++) for (let x=55; x<651; x++) {
      const k=z*size+x;
      if (roads[k] > 7 || Math.abs(x-360)<99) continue;
      let sum=0;
      for (let d=1; d<=6; d++) sum += height[k+d]+height[k-d]+height[k+d*size]+height[k-d*size];
      smoothed[k] = height[k]+(sum/24-height[k])*(1-ease(roads[k],2.25,7));
    }
    height.set(smoothed);
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, h = height[k];
    if (h <= -.3 || h >= 2.1) continue;
    const x = (i - 360) / 2, z = (j - 360) / 2;
    const island = (1 - ease(Math.abs(x + 21), 29, 42)) * (1 - ease(Math.abs(z), 12, 18));
    const drift = .72 * noise2(x * .079 + 8.7, z * .214 - x * .036 + 3.6)
      + .28 * noise2(x * .34, z * .46);
    const reach = .08 + .57 * drift + .34 * island;
    const wet = (1 - ease(h, reach, reach + .44 + .43 * drift + .19 * island)) * ease(h, -.3, -.06);
    const packed = 1 - (.20 - .10 * island) * (1 - ease(roads[k], 1.5, 4));
    mud[k] = Math.max(mud[k], wet * packed * (.50 + .36 * drift + .11 * island));
  }
}
buildLandscape();

const gravel = { id: 'dirt', mu: .91, drag: .105, sink: .009, deform: false, spray: 'dust', depth: .02, wet: .08, mud: .02, grade: 'firm' };
const turf = { ...gravel, id: 'grass', mu: .8, drag: .16 };
export function riverSurface(x, z, offset) {
  const h = bed(x, z) + offset;
  if (h < -.025) {
    const deep = ease(-h, .25, 1.18);
    return { id: 'water', mu: .79 - .35 * deep, drag: .36 + deep * 1.25, sink: .02 + deep * .07,
      deform: false, spray: 'water', depth: -h, wet: 1, mud: .09 + .45 * deep,
      firmBed: routeDistance(x,z) < 4.8 && h > -.96, grade: 'deep' };
  }
  const m = softness(x, z);
  if (m > .105 && m < .38) return { ...gravel, id: 'light-mud', mu: .82, drag: .19, spray: 'mud',
    deform: true, firmBed: true, mud: m * .52, wet: .34 + m, grade: 'light' };
  if (m >= .38) return { id: 'mud', mu: .76 - .24 * m, drag: .25 + .51 * m, sink: .023 + .059 * m,
    deform: true, spray: 'mud', depth: m * .6, wet: .46 + .48 * m, mud: m, grade: 'deep', rut: Math.max(0, -offset) };
  return routeDistance(x, z) < 3.15 ? gravel : turf;
}
