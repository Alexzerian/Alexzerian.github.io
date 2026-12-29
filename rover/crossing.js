import { noise2 } from './materials.js';

// The river is the zero contour of the same height field used by the tires.
// Positive Z is south. The two channel mouths extend beyond both world edges.
// North is -Z. Delivery points are in front of the structures, clear of walls.
// The river stays at Z=0. The new square extends twice as far north as south.
// All raster data, physics, scenery and the map share these world coordinates.
export const HALF = 270, SPAN = HALF * 2, CENTER_Z = -90, NORTH = CENTER_Z - HALF;
export function cellKey(x,z,cell) {
  return Math.floor((x+HALF)/cell) + Math.ceil(SPAN/cell)*Math.floor((z-NORTH)/cell);
}
export const depots = {
  oil: { x:218, z:-232, name:'East Camp', radius:18 },
  gas: { x:-212, z:-216, name:'Gas Station', radius:10 },
  wood: { x:-18, z:128, name:'South Yard', radius:11 },
  mill: { x:-18, z:-318, name:'North Lumbermill', radius:10 },
};
const {oil,gas,mill,wood} = depots;
export const bays = { rover:oil.x-3, k700:oil.x-10, abrams:oil.x+4, amx:oil.x+11 };
export const parking = id => ({x:bays[id], z:oil.z-3, yaw:-Math.PI/2});
export const start = parking('rover');
export const landing = mill;
export const camps = [
  { x:wood.x, z:wood.z+13, id:'wood' },
  { x:mill.x, z:mill.z-13, id:'mill' },
  { x:oil.x+22, z:oil.z-8, id:'oil' },
  { x:gas.x, z:gas.z-13, id:'gas' },
].map(c=>({...c,hx:4.4,hz:3.3,name:depots[c.id].name.toUpperCase()}));

// The three river crossings keep their contours. The high pass between the
// depots is longer and firmer than the low timber road through the marshes.
export const tracks = [
  [[-18,128],[-18,-110],[-23,-136],[-48,-162],[-58,-183],[-52,-207],
    [-28,-222],[-13,-241],[-11,-263],[-31,-286],[-34,-303],[-18,-318]],
  [[-18,128],[-53,124],[-80,110],[-101,97],[-105,82],[-105,31],[-101,-3],
    [-94,-20],[-90,-37],[-86,-71],[-88,-89],[-93,-110],[-109,-123],[-130,-129],
    [-155,-153],[-180,-160],[-199,-180],[-212,-216]],
  [[-18,128],[16,118],[39,126],[61,115],[76,99],[80,82],[82,65],[83,48],[83,-3],
    [81,-20],[77,-54],[74,-71],[74,-88],[80,-104],[95,-113],[109,-112],
    [121,-123],[127,-145],[152,-157],[175,-153],[196,-167],[191,-189],[215,-213],[215,-235]],
  [[-101,97],[-138,98],[-146,126],[-119,141],[-75,151],[-43,144],[-18,128],[24,150],[78,144],[106,122],[106,96],[76,99]],
  [[-130,-129],[-118,-130],[-106,-141],[-78,-132],[-55,-118],[-18,-110],[9,-114],[35,-109],[55,-119],[80,-104]],
  [[-93,-110],[-70,-103],[-55,-118]],
  [[121,-123],[142,-109],[148,-95],[111,-92],[95,-113]],
  // Higher shelf with switchbacks, a saddle at the mill and a western descent.
  [[218,-232],[190,-233],[170,-248],[162,-276],[130,-291],[103,-280],
    [80,-283],[50,-309],[28,-313],[5,-303],[-18,-318],[-48,-317],
    [-79,-295],[-108,-299],[-133,-284],[-137,-256],[-155,-234],[-181,-226],[-212,-216]],
  // Faster cuts have stretches of sunken timber and churned clay.
  [[190,-233],[163,-212],[129,-210],[102,-189],[73,-195],[46,-180],
    [21,-202],[-7,-209],[-28,-222],[-69,-225],[-93,-208],[-117,-210],[-142,-189],[-167,-198],[-181,-226]],
  [[127,-145],[111,-166],[102,-189],[108,-232],[92,-255],[103,-280]],
  [[35,-109],[48,-139],[46,-180],[52,-219],[29,-247],[-13,-241]],
  [[-106,-141],[-100,-170],[-117,-210],[-110,-243],[-79,-295]],
  [[-180,-160],[-222,-147],[-241,-169],[-241,-201],[-212,-216]],
  [[-212,-216],[-230,-242],[-220,-271],[-191,-294],[-163,-288],[-133,-284]],
  [[215,-213],[243,-189],[241,-152],[215,-128],[177,-131],[148,-95]],
  [[-138,98],[-171,105],[-206,96],[-226,119],[-192,139],[-146,126]],
  [[106,96],[146,102],[192,86],[219,103],[203,134],[169,141],[137,124],[106,122]],
];
const pads = [
  // centre, half extents, elevation
  [oil.x+4,oil.z-1,23,15,9.7], [gas.x,gas.z-7,10,12,9.2],
  [mill.x,mill.z-7,13,12,14], [wood.x,wood.z+6,14,13,6.6],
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
const size = SPAN * 2 + 1, originX = HALF * 2, originZ = -NORTH * 2;
const height = new Float32Array(size * size);
const roads = new Float32Array(size * size).fill(36);
const mud = new Float32Array(size * size);
export function sample(field, x, z) {
  const u = Math.max(0, Math.min(size-1.00001, originX + x * 2));
  const v = Math.max(0, Math.min(size-1.00001, originZ + z * 2));
  const i = (u | 0) + (v | 0) * size, s = u-(u | 0), t = v-(v | 0);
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
      const i = originX + x * 2 + (originZ + z * 2) * size;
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
  [-201,8,26,8,-.2,.42],[-224,-16,17,5,.22,.88],
  [192,-12,20,7,-.22,.77],[223,9,18,6,.07,.53],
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
  [-219,39,32,20,-.27,2.11],[-208,-10,22,13,.37,.49],[-184,-46,27,25,.16,2.04],
  [191,41,33,27,-.3,2.16],[216,-47,37,27,.14,2.11],[218,-15,26,14,-.12,.47],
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
  // High shelf. The western entry to the station still has a firm line.
  [178,-240,8,6,.55],[149,-280,10,7,.68],[116,-288,9,6,.49],
  [64,-300,10,6,.62],[27,-310,7,8,.53],[-56,-314,7,8,.54],
  [-97,-296,10,7,.67],[-125,-287,7,8,.51],[-141,-247,8,8,.64],
  [-179,-238,10,8,.87],[-200,-198,11,9,1],[-225,-218,6,9,.85],
  [-224,-258,7,12,.73],[-188,-289,13,7,.88],
  // The lower valleys and feeder tracks stay soggy in the trees.
  [169,-218,12,7,.81],[142,-210,9,11,.76],[116,-196,14,8,.86],
  [82,-195,10,9,.73],[55,-184,15,8,.83],[22,-205,7,9,.71],
  [-5,-208,10,9,.86],[-46,-221,12,8,.78],[-88,-215,11,9,.87],
  [-123,-202,8,11,.74],[-154,-193,11,8,.84],[-175,-217,8,9,.91],
  [106,-226,8,13,.72],[34,-245,8,8,.77],[42,-144,8,11,.76],
  [-106,-173,8,13,.82],[-90,-275,10,8,.69],[-221,-150,10,10,.88],
  [-50,-164,8,9,.65],[-50,-208,7,8,.69],[-13,-257,7,11,.61],
  [-31,-299,8,6,.63],[147,-157,10,7,.72],[191,-184,8,8,.77],
  [237,-159,12,9,.72],[189,-131,13,8,.69],[219,-119,8,10,.81],
  [-160,-151,11,10,.87],[-171,108,12,8,.85],[-207,102,9,10,.84],
  [-197,139,11,6,.68],[131,99,14,7,.78],[175,140,11,7,.73],[207,122,7,11,.68],
  [52,119,8,9,.64],[-14,79,7,9,.63],[-103,91,9,6,.67],
];

// Root position, horizontal reach and root radius. Several logs lie partly
// across a muddy bend so the driver can pick the root end or the thinner tip.
export const blowdowns = [
  [102,-117,1.5,6.8,.21],[115,-111,4.4,-5.2,.19],
  [87,-106,-3,-6,.23],[137,-103,3,-7,.27],[74,-92,5.9,-1.6,.19],
  [169,-222,3.4,7.3,.28],[145,-206,-4.8,-6.7,.22],[113,-202,4.1,7.2,.31],
  [76,-199,1.4,6.7,.19],[52,-188,4,6.8,.27],[-7,-205,1.6,-7.2,.22],
  [-45,-220,-1.1,-6.8,.2],[-89,-220,5.2,6.9,.29],[-127,-205,6.8,4.3,.25],
  [-151,-197,-2,6.8,.2],[-180,-213,7.1,-2.2,.3],[194,-184,-6.2,2.5,.28],
  [152,-153,-3.6,-5.8,.19],[238,-164,6,4.2,.26],[-106,-174,7.7,-2.5,.27],
  [-54,-163,7.6,-2.8,.22],[-54,-208,5.8,5.8,.18],[-17,-257,7.7,-1.1,.19],
  [-145,-249,7.4,3.2,.21],[147,-277,3,-6.3,.19],[45,-144,6.8,1.4,.26],
  [-164,-150,3.6,-7,.23],[-176,108,3.4,-7.4,.22],[-201,106,-7,-3.4,.29],
  [129,104,4.1,-6.4,.22],[174,136,3.2,8,.26],[-83,107,1,7,.18],
];
const poolRows = Array.from({length:size},()=>[]);
for(const pool of pools) {
  const centre=originZ+2*pool[1], radius=Math.ceil(pool[3]*2.8);
  for(let j=Math.max(0,centre-radius); j<=Math.min(size-1,centre+radius); j++) poolRows[j].push(pool);
}
function buildLandscape() {
  for (const path of tracks) for (let i=1; i<path.length; i++) rasterRoad(path[i-1],path[i]);
  for(let j=0;j<size;j++) for(let i=0;i<size;i++){
    const x=(i-originX)/2, z=(j-originZ)/2, k=j*size+i;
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
      if(z < -110) {
        const rise = -z-110;
        // Let trails follow the hillside, cutting into ridges and climbing
        // above gullies instead of sitting in a trench along every road.
        h += rise*.046 + ease(rise,0,47)*(-3.3+rough*(3.6*(hills-.38)+.82*Math.sin(z*.21+x*.096)));
      }
      h+=Math.max(ease(z,151,183),ease(-z,332,365))*(10+14*hills+4*broad);
      h+=ease(bank,0,8)*rough*(.72*(hummock-.5)+.14*(grit-.5));
    }
    if(Math.abs(v)<36) for(const [cx,cz,rx,rz,skew,top] of bars){
      const dx=x-cx;
      if(Math.abs(dx)>rx*1.4)continue;
      const u=dx/rx,t=(v-cz-dx*skew+(hummock-.5)*1.7)/rz;
      const crown=1-u*u-t*t+(broad-.5)*.45;
      h=Math.max(h,crown*(crown>0?top:.95)+(grit-.5)*.038);
    }
    const centre=(1-ease(Math.abs(x+18),3.7,12))*(1-Math.max(ease(z,135,162),ease(-z,103,121)));
    const shoal=Math.max(-.29,.67-.0082*(v+.75)**2);
    const grade=z>0?Math.min(6.6,(z-65)*.123):Math.min(7.2,(-z-79)*.127);
    h+=(Math.max(grade,shoal)+(hummock-.5)*.06-h)*centre;
    // Grade the northern trails independently of the steep hillsides.
    const north=ease(-z,88,108)*(1-ease(roads[k],2.8,12));
    const east=ease(x,73,103)*ease(-z,79,99)*(1-ease(-z,196,221));
    const northern=4.1+(-z-110)*.046+.22*Math.sin(x*.13)+ease(-z,112,146)*(.7*Math.sin(.062*x+.07*z)+.5*Math.cos(z*.091));
    h+=(northern-h)*north;
    const groove=1-ease(Math.abs(roads[k]-1.02),.1,.58);
    h+=(grit-.5)*.035-groove*.05-lane*.055;
    let clearing=1;
    for(const [a,b,w,d,y] of pads){
      const dx=Math.abs(x-a)-w, dz=Math.abs(z-b)-d;
      if(dx>=13 || dz>=13) continue;
      const dist=Math.hypot(Math.max(0,dx),Math.max(0,dz));
      const f=ease(dist,0,13);
      h+=(y-h)*(1-f);
      clearing=Math.min(clearing,ease(dist,0,4));
      if(dist<2) roads[k]=Math.min(roads[k],.2+dist);
    }
    height[k]=h+east*clearing*(.11*Math.sin(.95*x+.78*z)+.34*(hummock-.5));
    const silt=(1-ease(h,.23,1.6))*ease(h,-.32,-.05);
    const clay=ease(broad+.28*hummock,.68,1.04)*lane*ease(h,0,1);
    let m=Math.max(silt*(.34+.53*hummock),.52*clay);
    for(const [a,b,w,d,depth] of poolRows[j]){
      if(Math.abs(x-a)>w*1.4)continue;
      const dist=Math.hypot((x-a)/w,(z-b)/d)+.44*(hummock-.5)+.15*(grit-.5);
      m=Math.max(m,depth*(1-ease(dist,.52,1.14)));
    }
    // Leave a firm approach from the north-east and a soft southern cut.
    if(x>gas.x && x<gas.x+43 && z<gas.z+2)m*=1-.94*lane*ease(-z,-gas.z-2,-gas.z+3);
    mud[k]=m*clearing;
  }
  const smoothed=height.slice();
  for(let pass=0;pass<4;pass++){
    for(let z=originZ-193;z<=originZ+193;z++)for(let x=12;x<size-12;x++){
      const k=z*size+x;
      if(roads[k]>7)continue;
      let sum=0;
      for(let d=1;d<=6;d++)sum+=height[k+d]+height[k-d]+height[k+d*size]+height[k-d*size];
      smoothed[k]=height[k]+(sum/24-height[k])*(1-ease(roads[k],2.25,7));
    }
    height.set(smoothed);
  }
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, h = height[k];
    if (h >= 2.1) continue;
    const x = (i - originX) / 2, z = (j - originZ) / 2;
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
