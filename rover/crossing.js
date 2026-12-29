import { noise2 } from './materials.js';

// The river is the zero contour of the same height field used by the tires.
// Positive Z is south. The two channel mouths extend beyond both world edges.
// North is -Z. Delivery points are in front of the structures, clear of walls.
export const depots = {
  oil: { x:124, z:-136, name:'East Camp', radius:18 },
  gas: { x:-130, z:-129, name:'Gas Station', radius:10 },
  wood: { x:-18, z:128, name:'South Yard', radius:11 },
  mill: { x:-18, z:-144, name:'North Lumbermill', radius:10 },
};
export const bays = { rover:121, k700:114, abrams:128, amx:135 };
export const parking = id => ({x:bays[id], z:-139, yaw:-Math.PI/2});
export const start = parking('rover');
export const landing = depots.mill;
export const camps = [
  { x:-18, z:141, id:'wood' },
  { x:-18, z:-157, id:'mill' },
  { x:146, z:-144, id:'oil' },
  { x:-130, z:-142, id:'gas' },
].map(c=>({...c,hx:4.4,hz:3.3,name:depots[c.id].name.toUpperCase()}));

// Trail centerlines shape the ground and the submerged shelves.
export const tracks = [
  [128,111,94,77,60,43,26,9,-8,-25,-42,-59,-76,-93,-110,-127,-144].map(z=>[-18,z]),
  [[-18,128],[-53,124],[-80,110],[-101,97],[-105,82],[-105,65],[-105,48],[-105,31],[-103,14],[-101,-3],[-94,-20],[-90,-37],[-88,-54],[-86,-71],[-88,-89],[-93,-110],[-109,-123],[-130,-129]],
  [[-18,128],[16,118],[39,126],[61,115],[76,99],[80,82],[82,65],[83,48],[83,31],[83,14],[83,-3],[81,-20],[79,-37],[77,-54],[74,-71],[74,-88],[80,-104],[95,-113],[109,-112],[121,-123],[121,-139]],
  [[-101,97],[-138,98],[-146,126],[-119,141],[-75,151],[-43,144],[-18,128],[24,150],[78,144],[106,122],[106,96],[76,99]],
  [[-130,-129],[-118,-130],[-106,-141],[-78,-132],[-55,-118],[-18,-110],[9,-114],[35,-109],[55,-119],[80,-104]],
  [[-78,-132],[-47,-143],[-18,-144],[18,-140],[39,-129],[55,-119]],
  [[-93,-110],[-70,-103],[-55,-118]],
  [[121,-123],[142,-109],[148,-95],[111,-92],[95,-113]],
];
const pads = [
  // centre, half extents, elevation
  [128,-137,23,15,6.8], [-130,-136,10,12,5.6],
  [-18,-151,13,12,7.2], [-18,134,14,13,6.6],
];
export function inCamp(x,z,pad=0) {
  return pads.some(([a,b,w,h]) => Math.abs(x-a)<w+pad && Math.abs(z-b)<h+pad);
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

// Submerged sandbars and scour pools. Each contour has a broad shoulder
// between its rim and its deepest point so a driver can still back out.
// Centre X/Z, half extents, skew along the current, target depth in metres.
const contours = [
  [-143,-44,32,21,-.23,.40], [-116,-52,27,22,.36,1.96],
  [-58,-17,25,16,.22,.43], [-39,-55,24,27,-.26,2.04],
  [8,-46,27,23,.32,1.96], [39,-36,24,14,.21,.46],
  [106,-55,29,28,-.45,2.07], [146,-19,24,20,.17,.45],
  [-145,23,30,26,.33,2.02], [-119,55,19,21,.3,.44],
  [-77,59,26,25,-.36,2.08], [-47,37,23,13,.12,.41],
  [7,64,27,23,-.18,1.98], [13,16,27,18,.16,.44],
  [41,31,30,27,.26,2.09], [57,52,23,15,.12,.48],
  [109,4,30,24,-.32,2.04], [145,16,25,16,-.2,.46],
];
function riverbed(x,z,h,road) {
  // Leave the shoreline, island edges and the existing fords intact.
  if (h >= -.35 || road <= 3.5) return h;
  const bend = 4 * (noise2(x*.054+38,z*.062+14) - .5);
  let depth = .35 + (-h-.35)*.70;
  for (const [cx,cz,rx,rz,skew,target] of contours) {
    const dx = x-cx;
    if (Math.abs(dx) >= rx) continue;
    const dz = z-cz-dx*skew+bend;
    const r2 = (dx/rx)**2 + (dz/rz)**2;
    if (r2 < 1) depth += (target-depth)*(1-ease(r2,.025,1));
  }
  return h - (h+depth)*ease(-h,.35,.95)*ease(road,3.5,19);
}

// Mud pockets are independent of the road mask. They soften the tire tracks
// without turning the safe filling-station entrance into a compulsory bog.
const pools = [
  [-111,-121,12,9,1],[-135,-111,10,10,.99],[-151,-136,8,12,.96],
  [-90,-137,7,5,.58],[-42,-115,8,5,.58],[25,-112,9,5,.64],
  [110,-113,7,5,.84],[92,-112,6,5,.73],[78,-100,6,6,.6],[135,-107,9,7,.92],
  [-22,100,8,10,.74],[-57,121,9,6,.68],[-83,111,6,8,.53],
  [-18,-125,6,7,.63],[32,124,10,6,.81],[76,105,8,7,.64],
  [-71,-103,7,6,.84],[-119,141,9,5,.87],[98,126,7,6,.65],
];
function buildLandscape() {
  for (const path of tracks) for (let i=1; i<path.length; i++) rasterRoad(path[i-1],path[i]);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++){
    const x=(i-360)/2, z=(j-360)/2, k=j*size+i;
    const broad=noise2(x*.031+4.7,z*.024+28);
    const hummock=noise2(x*.115+24,z*.112-6);
    const grit=noise2(x*.46,z*.46);
    const lane=1-ease(roads[k],1.9,5.2);
    // Stretch the original river and its shoals along Z in world space.
    const v=z*.5, meander=Math.sin(x*.045)*6+Math.sin(x*.079+1)*2.8;
    const width=37+Math.cos(x*.062)*6.8+Math.sin(x*.118)*2.4;
    const bank=2*(Math.abs(v-meander)-width+(broad-.5)*12+(hummock-.5)*2);
    const bottom=-.92-.53*broad+.13*hummock;
    const ford=1-ease(roads[k],2.8,11);
    const shelf=-.25-.08*hummock-.15*ease(Math.abs(x+18),9,48)-.11*ease(-x,60,94);
    let h=Math.max(bottom+ford*(shelf-bottom),bank*.094);
    if(bank>0){
      const hills=noise2(x*.014+34,z*.014+1.7);
      const rough=1-lane*.92;
      h=Math.min(h,2.5)+ease(bank,12,78)*(2.8+5*hills+rough*(3*(broad-.5)+1.7*Math.cos(x*.047)));
      h+=ease(Math.abs(z),151,183)*(10+14*hills+4*broad);
      h+=ease(bank,0,8)*rough*(.72*(hummock-.5)+.14*(grit-.5));
    }
    if(Math.abs(v)<36) for(const [cx,cz,rx,rz,skew,top] of bars){
      const dx=x-cx;
      if(Math.abs(dx)>rx*1.4)continue;
      const u=dx/rx,t=(v-cz-dx*skew+(hummock-.5)*1.7)/rz;
      const crown=1-u*u-t*t+(broad-.5)*.45;
      h=Math.max(h,crown*(crown>0?top:.95)+(grit-.5)*.038);
    }
    const centre=(1-ease(Math.abs(x+18),3.7,12))*(1-ease(Math.abs(z),135,162));
    const shoal=Math.max(-.29,.67-.0082*(v+.75)**2);
    const grade=z>0?Math.min(6.6,(z-65)*.123):Math.min(7.2,(-z-79)*.127);
    h+=(Math.max(grade,shoal)+(hummock-.5)*.06-h)*centre;
    // Grade both northern haul roads. A corrugated eastern spur remains
    // drivable over the roots even when the tractor is loaded.
    const north=ease(-z,88,108)*(1-ease(roads[k],2.8,12));
    const east=ease(x,73,103)*ease(-z,79,99)*(1-ease(-z,118,129));
    const northern=4.1+(-z-110)*.077+.22*Math.sin(x*.13);
    h+=(northern-h)*north;
    const groove=1-ease(Math.abs(roads[k]-1.02),.1,.58);
    h+=(grit-.5)*.035-groove*.05-lane*.055;
    let clearing=1;
    for(const [a,b,w,d,y] of pads){
      const dist=Math.hypot(Math.max(0,Math.abs(x-a)-w),Math.max(0,Math.abs(z-b)-d));
      const f=ease(dist,0,13);
      h+=(y-h)*(1-f);
      clearing=Math.min(clearing,ease(dist,0,4));
      if(dist<2) roads[k]=Math.min(roads[k],.2+dist);
    }
    height[k]=h+east*clearing*(.11*Math.sin(.95*x+.78*z)+.34*(hummock-.5));
    const silt=(1-ease(h,.23,1.6))*ease(h,-.32,-.05);
    const clay=ease(broad+.28*hummock,.68,1.04)*lane*ease(h,0,1);
    let m=Math.max(silt*(.34+.53*hummock),.52*clay);
    for(const [a,b,w,d,depth] of pools){
      if(Math.abs(z-b)>d*1.3 || Math.abs(x-a)>w*1.3)continue;
      const dist=Math.hypot((x-a)/w,(z-b)/d)+.44*(hummock-.5)+.15*(grit-.5);
      m=Math.max(m,depth*(1-ease(dist,.52,1.14)));
    }
    // Clear the signed approach from the north-east, leave the southern cut soft.
    if(x<-96 && z<-124)m*=1-.94*lane*ease(-z,124,129);
    mud[k]=m*clearing;
  }
  const smoothed=height.slice();
  for(let pass=0;pass<4;pass++){
    for(let z=12;z<size-12;z++)for(let x=12;x<size-12;x++){
      const k=z*size+x;
      if(roads[k]>7 || Math.abs(z-360)>193)continue;
      let sum=0;
      for(let d=1;d<=6;d++)sum+=height[k+d]+height[k-d]+height[k+d*size]+height[k-d*size];
      smoothed[k]=height[k]+(sum/24-height[k])*(1-ease(roads[k],2.25,7));
    }
    height.set(smoothed);
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, h = height[k];
    if (h >= 2.1) continue;
    const x = (i - 360) / 2, z = (j - 360) / 2;
    if (h <= -.3) {
      height[k] = riverbed(x,z,h,roads[k]);
      continue;
    }
    const island = (1 - ease(Math.abs(x + 21), 29, 42)) * (1 - ease(Math.abs(z), 24, 36));
    const drift = .72 * noise2(x * .079 + 8.7, z * .214 - x * .036 + 3.6)
      + .28 * noise2(x * .34, z * .46);
    const reach = .08 + .57 * drift + .34 * island;
    const wet = (1 - ease(h, reach, reach + .44 + .43 * drift + .19 * island)) * ease(h, -.3, -.06);
    const packed = 1 - (.20 - .10 * island) * (1 - ease(roads[k], 1.5, 4));
    mud[k] = Math.max(mud[k], wet * packed * (.50 + .36 * drift + .11 * island));
  }
  // A pool beside a steep island edge can otherwise form a submerged
  // cliff. Limit the drop past the shallows to 6 cm per half-metre cell
  // in both directions. This is baked once into the shared height field.
  for (const step of [1,-1]) {
    for (let row=1; row<size-1; row++) {
      const j = step>0 ? row : size-1-row;
      for (let col=1; col<size-1; col++) {
        const i = step>0 ? col : size-1-col;
        const k = j*size+i;
        if (height[k] >= -.35 || roads[k] <= 3.5) continue;
        const shoulder = Math.max(height[k-step],height[k-step*size]);
        height[k] = Math.max(height[k], Math.min(-.35,shoulder)-.06);
      }
    }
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
