import * as T from 'three';
import { HALF, NORTH, SPAN } from './crossing.js';

// Only recently driven ground needs individual tread blocks. The lookup
// holds a layer number and opacity for each 10 m square. All trail lengths
// share the same fixed memory budget. The floodplain owns the lasting ruts.
const TILE = 10, GRID = SPAN / TILE;
const pitch = { rover: .28, k700: .48, amx: .32, abrams: .24 };

export function createTreads(mobile) {
  const dim = mobile ? 192 : 256, count = mobile ? 28 : 44;
  const scale = dim / TILE, area = dim * dim;
  const pixels = new Uint8Array(area * count), map = new Uint8Array(GRID * GRID * 2);
  const marks = new T.DataArrayTexture(pixels, dim, dim, count);
  marks.format = T.RedFormat;
  marks.minFilter = marks.magFilter = T.LinearFilter;
  marks.needsUpdate = true;
  const lookup = new T.DataTexture(map, GRID, GRID, T.RGFormat);
  lookup.needsUpdate = true;
  const layers = Array.from({length:count}, () => ({ key:-1, time:-Infinity }));
  // A winch can move two sets of wheels through the same tiles.
  const trails = new Map();
  let wheels;
  let time = 0, fadeAt = 0, dirty = false, changed = false;

  function writable(key) {
    let slot = map[key] - 1;
    if (slot < 0) {
      slot = 0;
      for (let i=1; i<count; i++) if (layers[i].time < layers[slot].time) slot = i;
      const old = layers[slot].key;
      if (old >= 0) map[old] = map[old+1] = 0;
      pixels.fill(0, slot * area, (slot+1) * area);
      layers[slot].key = key;
      map[key] = slot + 1;
    } else if (map[key+1] < 255) {
      // Bake in the remaining opacity before laying fresh tracks over old ones.
      const alpha = map[key+1] / 255;
      for (let i=slot*area; i<(slot+1)*area; i++) pixels[i] *= alpha;
    }
    if (map[key+1] !== 255) {
      map[key+1] = 255;
      changed = true;
    }
    layers[slot].time = time;
    marks.addLayerUpdate(slot);
    dirty = true;
    return slot * area;
  }

  function advance(dt, vehicle) {
    if (!trails.has(vehicle)) trails.set(vehicle, []);
    wheels = trails.get(vehicle);
    time += dt;
    if (time < fadeAt) return;
    fadeAt = time + .2;
    for (const cell of layers) {
      const key = cell.key;
      if (key < 0 || time - cell.time < 32) continue;
      const opacity = Math.max(0, Math.round(255 * (64 - time + cell.time) / 32));
      if (map[key+1] !== opacity) { map[key+1] = opacity; changed = true; }
      if (!opacity) {
        map[key] = 0;
        cell.key = -1;
        cell.time = -Infinity;
      }
    }
  }

  // Rasterize a short ribbon between two contact patches. Mark spacing
  // follows distance, so it is independent of frame rate, speed and reverse.
  function contact(i, x, z, yaw, kind, width, brake) {
    const prev = wheels[i];
    if (!prev) { wheels[i] = {x,z,travel:0}; return; }
    const dx = x - prev.x, dz = z - prev.z;
    const len = Math.hypot(dx,dz);
    if (len < .075) return;
    if (len > 2) { prev.x = x; prev.z = z; prev.travel = 0; return; }
    const fx = dx/len, fz = dz/len, radius = width * .55;
    const roll = fx*Math.cos(yaw) - fz*Math.sin(yaw);
    const skid = brake || Math.abs(roll) < .56;
    const x0 = Math.max(0, Math.floor((HALF + Math.min(prev.x,x) - radius) * scale));
    const z0 = Math.max(0, Math.floor((-NORTH + Math.min(prev.z,z) - radius) * scale));
    const x1 = Math.min(dim*GRID-1, Math.floor((HALF + Math.max(prev.x,x) + radius) * scale));
    const z1 = Math.min(dim*GRID-1, Math.floor((-NORTH + Math.max(prev.z,z) + radius) * scale));
    let lastKey = -1, base = 0;
    for (let b=z0; b<=z1; b++) for (let a=x0; a<=x1; a++) {
      const u = (a+.5)/scale - HALF - prev.x, v = (b+.5)/scale + NORTH - prev.z;
      const along = fx*u + fz*v;
      if (along < -.025 || along > len+.025) continue;
      const across = (fx*v - fz*u)/radius, edge = Math.abs(across);
      if (edge >= 1) continue;
      const key = 2*(Math.floor(b/dim)*GRID + Math.floor(a/dim));
      if (lastKey !== key) { base = writable(key); lastKey = key; }
      let t = (prev.travel + along*roll) / pitch[kind];
      // Straight steel shoes, alternating tractor lugs, road ribs and
      // narrower off-road chevrons each leave a different silhouette.
      if (kind === 'k700') t += edge * .65 + (across > 0 ? .46 : 0);
      else if (kind !== 'abrams') t += edge * .42;
      const phase = t - Math.floor(t);
      const lug = kind === 'abrams' ? phase < .69 && edge > .065 :
        phase < .52 && (kind !== 'k700' || edge > .065);
      const ink = skid ? 205 : lug ? 246 : 65;
      pixels[base + (b%dim)*dim + a%dim] = ink * Math.min(1,(1-edge)*6);
    }
    prev.travel += len*roll;
    prev.x = x; prev.z = z;
  }

  function flush() {
    if (dirty) marks.needsUpdate = true;
    if (changed) lookup.needsUpdate = true;
    dirty = changed = false;
  }

  return {
    marks, lookup, contact, advance, flush,
    lift(i) { wheels[i] = null; },
    reset() { trails.clear(); },
    stats: () => ({ active: layers.filter(c => c.key >= 0).length, capacity: count,
      bytes: pixels.byteLength + map.byteLength }),
  };
}
