import { surfaceMap } from './surfaces.js';
import * as T from 'three';
import { noise2 } from './materials.js';
import { bed, ease, randomSource, routeDistance, softness, HALF, NORTH, SPAN } from './crossing.js';
import { shoulderAt } from './river-ground.js';
import { createTreads } from './treads.js';

// Packed, seamless microrelief. Red is grain, green and blue are slopes,
// alpha is the larger patches of silt, gravel and grass.
export function makeGrain() {
  const n = 512, mask = n - 1, random = randomSource(8171);
  const h = new Float32Array(n * n), pixels = new Uint8Array(n * n * 4);
  const at = (i, j) => (j & mask) * n + (i & mask);
  for (const f of [8, 16, 32, 64, 128, 256, 512]) {
    const field = Float32Array.from({ length: f * f }, () => random() - .5);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i * f / n, v = j * f / n, a = u | 0, b = v | 0;
      const c = (a + 1) % f, d = (b + 1) % f, s = u % 1, t = v % 1;
      const val = (1-t) * (field[a+b*f]*(1-s)+field[c+b*f]*s) + t * (field[a+d*f]*(1-s)+field[c+d*f]*s);
      h[at(i,j)] += val * .23;
      if (f === 32) pixels[at(i,j)*4+3] = T.MathUtils.clamp(128 + h[at(i,j)] * 486, 0, 255);
    }
  }
  for (let k = 0; k < 8300; k++) {
    const x = random() * n | 0, z = random() * n | 0, r = 1 + random() ** 4 * 6, tint = random() - .42;
    for (let v = -Math.ceil(r); v <= r; v++) for (let u = -Math.ceil(r); u <= r; u++) {
      const q = 1 - (u*u + v*v*1.7) / (r*r);
      if (q > 0) h[at(x+u,z+v)] += q * (.18 + tint * .36) - .068;
    }
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = at(i,j) * 4;
    pixels[k] = T.MathUtils.clamp(119 + h[k/4]*222, 0, 255);
    pixels[k+1] = T.MathUtils.clamp(128 + 250 * (h[at(i-1,j)] - h[at(i+1,j)]), 0, 255);
    pixels[k+2] = T.MathUtils.clamp(128 + 250 * (h[at(i,j-1)] - h[at(i,j+1)]), 0, 255);
  }
  const tex = new T.DataTexture(pixels, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function groundMaterial(grain, shade, treads) {
  const mat = new T.MeshStandardMaterial({ roughness: .9, envMapIntensity: .31 });
  const scans = {};
  for (const name of ['road','clay','soil','grass']) {
    scans[name+'Color'] = { value: surfaceMap(name) };
    scans[name+'Detail'] = { value: surfaceMap(name+'-detail') };
  }
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, scans);
    shader.uniforms.grain = { value: grain };
    shader.uniforms.bankShade = { value: shade };
    shader.uniforms.trackMap = { value: treads.lookup };
    shader.uniforms.trackInk = { value: treads.marks };
    shader.vertexShader = 'attribute vec4 soil; varying vec4 vSoil; varying vec3 vGround;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil = soil; vGround = position;');
    shader.fragmentShader = 'uniform sampler2D grain, bankShade, trackMap, roadColor, roadDetail, clayColor, clayDetail, soilColor, soilDetail, grassColor, grassDetail; uniform highp sampler2DArray trackInk; varying vec4 vSoil; varying vec3 vGround;\n' + shader.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace('#include <map_fragment>', `
        vec2 uv = vGround.xz;
        vec4 detail = texture2D(grain, uv * .24);
        vec4 wide = texture2D(grain, mat2(.057,-.026,.026,.057)*uv);
        float mottle = detail.a * .44 + wide.a * .56;
        float trail = smoothstep(.08, .68, vSoil.x + .73 * (mottle - .5));
        float silt = 1. - smoothstep(.02, 1.2, vGround.y + .56 * (mottle - .5));
        float wet = max(1. - smoothstep(.03,.41,vGround.y), max(vSoil.z, vSoil.w));
        vec2 worldOffset = uv + vec2(${HALF}.,${-NORTH}.);
        vec2 worldUV = worldOffset/${SPAN}.;
        float canopy = texture2D(bankShade,vec2(worldUV.x,1.-worldUV.y)).r;
        float cover = smoothstep(.33,.79,vSoil.y*.47 + mottle*.68 + canopy*.38 - .235);
        float gravel = max(trail,silt);
        float clay = smoothstep(.35, .84, vSoil.z + .25*(wide.a-.5));
        // Vary orientation and scale across the four surfaces. All coordinates
        // are in world metres, so the maps stay put when the ruts deepen.
        vec2 roadUV = mat2(.194,.021,-.021,.194)*uv + (wide.gb-.5)*.028;
        vec2 clayUV = mat2(.31,-.08,.08,.31)*uv;
        vec2 soilUV = mat2(.28,.16,-.16,.28)*uv;
        vec2 grassUV = mat2(.233,-.11,.11,.233)*uv;
        vec3 turf = texture2D(grassColor,grassUV).rgb * vec3(.21,.395,.35);
        vec3 forest = texture2D(soilColor,soilUV).rgb * vec3(.49,.59,.55);
        vec3 aggregate = texture2D(roadColor,roadUV).rgb;
        aggregate = mix(aggregate,vec3(dot(aggregate,vec3(.26,.52,.22))),.56)*vec3(.63,.69,.74);
        vec3 mud = texture2D(clayColor,clayUV).rgb * vec3(1.34,.94,.68);
        vec3 loam = mix(mix(forest,turf,cover),aggregate,gravel);
        loam = mix(loam, mud, clay);
        vec3 micro = mix(texture2D(soilDetail,soilUV).rgb,texture2D(grassDetail,grassUV).rgb,cover);
        micro = mix(micro,texture2D(roadDetail,roadUV).rgb,gravel);
        micro = mix(micro,texture2D(clayDetail,clayUV).rgb,clay);
        float pool = wide.a*.38 + detail.a*.26 + texture2D(grain,uv*vec2(.122,.097)).a*.36;
        float waterline = pool + .13*vSoil.w + .06*wet + .07*(.49-detail.r);
        float slick = smoothstep(.558,.613,waterline)*max(gravel,clay)*smoothstep(.977,.998,dot(vNormal,viewMatrix[1].xyz));
        float damp = max(wet,gravel*smoothstep(.24,.68,pool));
        loam *= (.66 + .41*detail.r + .32*(wide.a-.16)) * (1. - .49*damp);
        loam = mix(loam, vec3(.024,.015,.009), vSoil.w * .79);
        loam *= 1.-.38*slick;
        // Sample the actual displaced ground, so the marks follow the ruts
        // even as another axle cuts deeper or the terrain changes detail.
        vec2 cell = texture2D(trackMap, worldUV).rg;
        float track = 0.;
        if (cell.g > 0.) {
          vec2 local = fract(worldOffset * .1);
          float ink = texture(trackInk, vec3(local, floor(cell.r*255.+.5)-1.)).r;
          track = ink * cell.g * (1. - smoothstep(18., 40., distance(cameraPosition, vGround)));
          loam *= 1. - track * .77;
        }
        diffuseColor.rgb = loam * (.18+.82*canopy);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(.45+.54*micro.b-.45*damp,.26,.96),.105,slick*(1.-.68*track));')
      .replace('#include <normal_fragment_maps>', `
        vec2 mr = (micro.rg-.5)*vec2(1.,-1.);
        vec2 slope = (detail.gb-.5)*.18 + (wide.gb-.5)*.12 + mr*1.91;
        float relief = mix(1.,.71,damp)*(1.-.98*slick);
        normal = normalize(normal + mat3(viewMatrix) * vec3(slope.x, 0., slope.y) * relief);
        normal = normalize(mix(normal, mat3(viewMatrix)*vec3(0.,1.,0.),slick*.91));`)
      .replace('#include <opaque_fragment>', `
        // The little pools reflect the open patch of sky between trees.
        float grazing = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        vec3 overcast = vec3(.4,.54,.66) * (.39+.61*canopy);
        outgoingLight = mix(outgoingLight,overcast,slick*(.054+.58*grazing)*(1.-.66*track));
        outgoingLight *= mix(vec3(.53,.63,.73),vec3(1.),getShadowMask());
        #include <opaque_fragment>
        // In the opaque scene target, store puddle reflectance in spare alpha.
        gl_FragColor.a = 1.-slick*(.32+.48*grazing)*(1.-.66*track);`);
  };
  return mat;
}

// Reuse each tile's displaced attributes at every level. Only the triangle
// indices change. The outside edges retain every vertex to join finer tiles.
function reducedGrid(w, h, step, geo, cache) {
  const key = [w,h,step].join('/');
  if (!cache.has(key)) {
    const index = [];
    const at = (x,z) => z*w+x;
    for (let z = 0; z < h-1; z += step) for (let x = 0; x < w-1; x += step) {
      const r = Math.min(x+step, w-1), b = Math.min(z+step,h-1);
      if (x && z && r < w-1 && b < h-1) {
        index.push(at(x,z),at(x,b),at(r,z),at(x,b),at(r,b),at(r,z));
        continue;
      }
      const mid = at((x+r)>>1,(z+b)>>1);
      const fan = (a,b,s) => {
        for (let k=a;k!==b;k+=s) index.push(mid,k,k+s);
      };
      fan(at(x,z),at(x,b),x===0 ? w : w*(b-z));
      fan(at(x,b),at(r,b),b===h-1 ? 1 : r-x);
      fan(at(r,b),at(r,z),r===w-1 ? -w : -w*(b-z));
      fan(at(r,z),at(x,z),z===0 ? -1 : x-r);
    }
    cache.set(key,new T.Uint16BufferAttribute(index,1));
  }
  const coarse = new T.BufferGeometry();
  for (const [name,attr] of Object.entries(geo.attributes)) coarse.setAttribute(name,attr);
  coarse.setIndex(cache.get(key));
  coarse.boundingSphere = geo.boundingSphere;
  return coarse;
}

export function createFloodplain(scene, grain, mobile, shade) {
  // A quarter metre in the fords. Coarser spacing on the outer hills.
  // Adjacent tiles share their border samples, including displaced vertices.
  const axis = (origin, fine, mid) => {
    const a = [];
    for (let i = origin; i < origin+SPAN;) {
      const d = Math.abs(i+.125);
      a.push(i);
      i += d < fine && !mobile ? .25 : d < mid ? .5 : 1;
    }
    a.push(origin+SPAN);
    return a;
  };
  const xs = axis(-HALF,108,126), zs = axis(NORTH,54,96), cols = xs.length, rows = zs.length;
  const base = new Float32Array(cols * rows), offset = new Float32Array(base.length);
  const wet = new Float32Array(base.length), soil = new Uint8Array(base.length * 4);
  const treads = createTreads(mobile);
  const material = groundMaterial(grain, shade, treads);
  const group = new T.Group();
  group.name = 'Floodplain';
  scene.add(group);
  const tiles = [];
  const stride = 96, indexCache = new Map();
  const find = (a, x) => {
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (a[m] <= x) lo = m; else hi = m;
    }
    return lo;
  };
  const interp = (field, x, z) => {
    const i = find(xs, x), j = find(zs, z), k = j * cols + i;
    const u = (x - xs[i]) / (xs[i+1] - xs[i]), v = (z - zs[j]) / (zs[j+1] - zs[j]);
    return (1-v)*(field[k]*(1-u)+field[k+1]*u) + v*(field[k+cols]*(1-u)+field[k+cols+1]*u);
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = xs[i], z = zs[j], k = j * cols + i;
    const d = routeDistance(x,z);
    base[k] = bed(x,z) + shoulderAt(x,z);
    const road = 1 - ease(d, 1.86, 3.6), groove = 1 - ease(Math.abs(d - 1),.12,.62);
    soil[4*k] = (road * .7 + groove * .3) * 255;
    soil[4*k+1] = 255 * noise2(x * .13 + 30,z * .15 + 19);
    soil[4*k+2] = Math.min(1, softness(x,z) + groove * .47) * 255;
  }
  const y = k => base[k] + offset[k];
  function refresh(tile, x0, z0, x1, z1, build) {
    const { a, b, w, geo } = tile;
    const { position, normal, soil: color } = geo.attributes;
    for (let j = z0; j <= z1; j++) {
      for (let i = x0; i <= x1; i++) {
        const k = j * cols + i, q = (j-b) * w + i-a;
        position.setXYZ(q, xs[i], y(k), zs[j]);
        const dx = i && i < cols-1 ? (y(k-1)-y(k+1))/(xs[i+1]-xs[i-1]) : 0;
        const dz = j && j < rows-1 ? (y(k-cols)-y(k+cols))/(zs[j+1]-zs[j-1]) : 0;
        const norm = 1 / Math.sqrt(1 + dx * dx + dz * dz);
        normal.setXYZ(q, dx * norm, norm, dz * norm);
        color.array[q*4] = soil[4*k];
        color.array[q*4+1] = soil[4*k+1];
        color.array[q*4+2] = soil[4*k+2];
        color.array[q*4+3] = wet[k] * 255;
      }
      if (!build) for (const attr of [position, normal, color]) {
        attr.addUpdateRange(((j-b)*w+x0-a) * attr.itemSize, (x1-x0+1) * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
  }
  for (let b = 0; b < rows-1; b += stride) for (let a = 0; a < cols-1; a += stride) {
    const w = Math.min(stride+1, cols-a), h = Math.min(stride+1, rows-b);
    const geo = new T.PlaneGeometry(1,1,w-1,h-1);
    geo.setAttribute('soil', new T.BufferAttribute(new Uint8Array(w*h*4),4,true));
    const tile = { a, b, w, h, geo };
    refresh(tile, a, b, a+w-1, b+h-1, true);
    tiles.push(tile);
    const mesh = new T.Mesh(geo, material);
    mesh.name = 'RiverGround';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    geo.computeBoundingSphere();
    geo.boundingSphere.radius += .3;
    tile.mesh = mesh;
    tile.levels = [geo,...[2,4,8].map(s=>reducedGrid(w,h,s,geo,indexCache))];
    group.add(mesh);
  }

  let left = cols, right = -1, top = rows, bottom = -1;
  let min = 0, max = 0, carved = 0;
  return {
    setView(eye) {
      for (const {a,b,w,h,mesh,levels} of tiles) {
        const d = Math.max(xs[a]-eye.x,eye.x-xs[a+w-1],zs[b]-eye.z,eye.z-zs[b+h-1]);
        // Coarser outskirts already have metre-spaced samples.
        const scale = xs[a+1]-xs[a]+zs[b+1]-zs[b];
        const level = d < 14*scale + 8 ? 0 : d < 51*scale + 11 ? 1 : d < 120*scale + 15 ? 2 : 3;
        mesh.geometry = levels[level];
      }
    },
    sample: (x,z) => interp(offset,x,z),
    rutDepth: (x,z) => Math.min(0,interp(offset,x,z)),
    wetness: (x,z) => interp(wet,x,z),
    treads,
    stats: () => ({min,max,carved,cellX:xs[cols>>1] - xs[(cols>>1)-1],maxSink:.19,maxBerm:.066,treads:treads.stats()}),
    stamp(x,z,radius,surface,kind,speed,dt,extra) {
      if (surface !== 'mud' && surface !== 'light-mud') return;
      const soft = surface === 'mud';
      const dig = Math.abs(extra.throttle) > .16 && Math.abs(extra.slip) > .32;
      if (speed < .11 && !dig) return;
      const angle = extra.yaw, c = Math.cos(angle), s = Math.sin(angle);
      const width = kind === 'abrams' ? .50 : kind === 'k700' ? .49 : .36;
      const len = .36 + Math.min(.38, speed * dt * .65);
      const inc = (soft ? .91 : .34) * Math.min(.28, (speed + (dig ? 1.6 : 0)) * dt) * (kind === 'abrams' ? .042 : .135);
      const i1 = find(xs, x+1.1), j1 = find(zs, z+1.1);
      for (let j = find(zs,z-1.1); j <= j1; j++) for (let i = find(xs,x-1.1); i <= i1; i++) {
        const dx = xs[i]-x, dz = zs[j]-z, k = j * cols + i;
        const u = Math.abs(c*dx-s*dz)/len, v = Math.abs(s*dx+c*dz)/width;
        if (u > 1 || v > 1.75) continue;
        const old = offset[k], cut = 1-ease(v,.34,1.10);
        const lip = 1-ease(Math.abs(v-1.3),0,.45);
        const delta = inc * (1-u*u) * (.43*lip-cut);
        offset[k] = T.MathUtils.clamp(old + delta, soft ? -.19 : -.065, soft ? .066 : .026);
        if (old >= -.02 && offset[k] < -.02) carved++;
        if (old < -.02 && offset[k] >= -.02) carved--;
        min = Math.min(min,offset[k]); max = Math.max(max,offset[k]);
        wet[k] = Math.max(wet[k], cut * Math.min(.98,.22 - 8*offset[k]));
        left = Math.min(left,i-1); right = Math.max(right,i+1);
        top = Math.min(top,j-1); bottom = Math.max(bottom,j+1);
      }
    },
    updateMeshes() {
      treads.flush();
      if (right < left) return;
      for (const tile of tiles) {
        const { a,b,w,h } = tile;
        if (a > right || b > bottom || a+w <= left || b+h <= top) continue;
        refresh(tile, Math.max(left,a),Math.max(top,b),Math.min(right,a+w-1),Math.min(bottom,b+h-1),false);
      }
      left = cols; right = -1; top = rows; bottom = -1;
    },
  };
}
