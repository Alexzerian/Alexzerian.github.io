import * as T from 'three';

// Keep each vehicle's coating when the driver changes seats. Each contact
// carries packed tread, lower body, high spray and residual water, in order.
const deposits = new Map();
export function coating(vehicle) {
  const { kind } = vehicle.spec;
  if (!deposits.has(kind)) deposits.set(kind, vehicle.corners.map(() => new T.Vector4(0,0,0,0)));
  return deposits.get(kind);
}

// Called with the surface already sampled for each tire print. Use travel
// as well as spin, so a bogged tire can sling mud even at a standstill.
export function collectClay(layer, surface, speed, rimSpeed, dt) {
  const motion = Math.min(18, Math.max(speed, Math.abs(rimSpeed)));
  layer.w *= 1 - dt * .06;
  if (!surface || motion < .1) return;
  const travel = (motion - .1) * dt;
  if (surface.id === 'water') {
    const depth = T.MathUtils.smoothstep(surface.depth, .025, .45);
    const spray = depth * T.MathUtils.smoothstep(motion, .5, 5);
    layer.x *= Math.exp(-travel * (.12 + .50 * depth));
    layer.y *= Math.exp(-travel * (.04 + .26 * depth + .16 * spray));
    layer.z *= Math.exp(-travel * (.09 * depth + .20 * spray));
    layer.w += (1 - layer.w) * (1 - Math.exp(-travel * (.36 + depth)));
    return;
  }
  if (surface.spray !== 'mud') return;
  const amount = surface.mud;
  const impact = T.MathUtils.smoothstep(motion, .35, 6);
  const dose = travel * amount;
  layer.x += (1 - layer.x) * (1 - Math.exp(-dose * .47));
  layer.y += (1 - layer.y) * (1 - Math.exp(-dose * (.045 + .16 * impact)));
  layer.z += (1 - layer.z) * (1 - Math.exp(-dose * .14 * impact));
  layer.w += (1 - layer.w) * (1 - Math.exp(-dose * .19));
}

// Three longitudinal stations on either side, independent of axle count.
// Blend the two axles at the middle of a four-wheeler. Each continuous
// track circulates through every contact along its own side.
// A parked truck has its own projection and mud history, even while another
// is fording the river. The uniforms are bound before the first shader compile.
const layers = new WeakMap();
const byMaterial = new WeakMap();
export function bindFilm(root,vehicle) {
  const uniforms = {
    film:{ value:Array.from({length:6},()=>new T.Vector4()) },
    roadSpace:{ value:new T.Matrix4() },
    sprayScale:{ value:new T.Vector2() },
  };
  layers.set(vehicle,uniforms);
  root.traverse(o=>{ if (o.material) byMaterial.set(o.material,uniforms); });
}
export const filmFor = material => byMaterial.get(material);
export function roadFilm(vehicle) {
  const {film,roadSpace,sprayScale}=layers.get(vehicle);
  const { state, spec, corners } = vehicle;
  const local = roadSpace.value.makeRotationFromQuaternion(state.quat).setPosition(state.pos).invert();
  local.elements[13] += spec.rideHeight;
  sprayScale.value.set(1 / corners[0].xw, 1 / (spec.kind === 'abrams' ? .62 : spec.restRadius));
  const source = coating(vehicle), a = film.value;
  for (let i=0; i<2; i++) {
    a[i].copy(source[i]);
    a[4+i].copy(source[source.length-2+i]);
    if (source.length === 4) a[2+i].lerpVectors(a[i],a[4+i],.5);
    else if (source.length === 6) a[2+i].copy(source[2+i]);
    else {
      a[2+i].set(0,0,0,0);
      for (let j=i; j<source.length; j+=2) {
        a[2+i].add(source[j]);
      }
      a[2+i].multiplyScalar(2 / source.length);
      a[i].x = a[4+i].x = a[2+i].x;
    }
  }
}

// Tile a seeded pattern of broken clods and their smaller satellite drops.
// A single mipmapped channel serves the entire fleet, including mobile.
let spatter;
export function sprayMap() {
  if (spatter) return spatter;
  const side = 512, pixels = new Uint8Array(side * side);
  let seed = 3351;
  const random = () => (seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296;
  function dab(x,y,r,strength) {
    const lean = random() * .48, wide = r * (.55 + random() * .61);
    for (let j=Math.floor(y-r); j<=y+r; j++) for (let i=Math.floor(x-2*r); i<=x+2*r; i++) {
      const u = (i-x+(j-y)*lean)/wide, v = (j-y)/r;
      const d = u*u+v*v;
      if (d >= 1) continue;
      const k = (j & (side-1))*side + (i & (side-1));
      pixels[k] = Math.max(pixels[k], strength * Math.min(1,(1-d)*2.8));
    }
  }
  for (let i=0; i<710; i++) {
    const x=random()*side, y=random()*side, size=1.1+8*random()**4;
    const strength=120+135*random();
    dab(x,y,size,strength);
    for (let j=0; j<10; j++) {
      const dx=(random()-.5)*size*(3+j), dy=(random()-.5)*size*(2+j*.5);
      dab(x+dx,y+dy-dx*.55,.6+random()*size*.51,strength);
    }
  }
  spatter = new T.DataTexture(pixels,side,side,T.RedFormat);
  spatter.wrapS = spatter.wrapT = T.RepeatWrapping;
  spatter.generateMipmaps = true;
  spatter.minFilter = T.LinearMipmapLinearFilter;
  spatter.magFilter = T.LinearFilter;
  spatter.needsUpdate = true;
  return spatter;
}
