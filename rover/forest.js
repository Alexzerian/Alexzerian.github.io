import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bed, inCamp, routeDistance } from './crossing.js';
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintGeo(geo, color) {
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Each skirt is made of individual conifer sprays. Leave openings between
// growth rings so the branch structure holds up against the bright water.
function makeBoughMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d'), rng = mulberry32(770);
  g.lineCap = 'round';
  function stroke(x,y,u,v,w,l) {
    g.strokeStyle = 'rgb('+l+','+l+','+l+')';
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x,y); g.lineTo(u,v); g.stroke();
  }
  // Keep a solid patch of bark for the main stem.
  g.fillStyle = '#fff'; g.fillRect(0,0,12,12);
  for (let k = 0; k < 7; k++) {
    const ex = 44 + k*70 + rng()*24, ey = 422 - Math.abs(k-3)*58 + rng()*59;
    const sx = 256 + (rng()-.5)*24;
    stroke(sx,0,ex,ey,6,145);
    for (let j = 0; j < 49; j++) {
      const t = j / 49, dx = ex-sx, side = j%2 ? 1 : -1;
      const x = sx+dx*t, y = ey*t;
      const w = side*(19+rng()*56)*(1-t*.68);
      const u = x+w+dx*.045, v = y+18+rng()*40;
      const shade = Math.round(141+70*rng()+32*t);
      stroke(x,y,u,v,3,shade);
      for (let m = 0; m < 16; m++) {
        const p = m/16, ax = x+(u-x)*p, ay = y+(v-y)*p;
        stroke(ax,ay,ax+w*.18+(rng()-.5)*15,ay+9+14*rng(),1.5+2*rng(),shade);
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  const mat = makeTrunkMaterial();
  mat.map = map;
  mat.alphaTest = .31;
  mat.side = THREE.DoubleSide;
  return mat;
}

function makePineGeometry(variant = 0) {
  const rng = mulberry32(1838+variant);
  const h = [8.4,6.7,10.9][variant], n = [62,54,74][variant];
  const trunk = new THREE.CylinderGeometry(.022,.19,h,7,1,true);
  trunk.translate(0,h*.5-.13,0);
  paintGeo(trunk,0x594433);
  for (let i=0; i<trunk.attributes.uv.count; i++) trunk.attributes.uv.setXY(i,.009,.991);
  const pos = [], uv = [], colors = [], index = [];
  const tint = new THREE.Color([0x546c48,0x436053,0x536a52][variant]);
  for (let i = 0; i < n; i++) {
    const f = i/n, a = i*2.39996 + .18*rng(), c = Math.cos(a), s = Math.sin(a);
    const limb = (.25 + 2.15 * (1-f)**.72) * (.8+rng()*.36) * (variant===1?.84:1);
    const y = h * (.3 + f*.707) + .18*rng();
    const drop = .3+limb*(.38+.38*rng());
    const hue = tint.clone().multiplyScalar((.7+rng()*.7)*(.65+.71*f));
    for (let k=0; k<4; k++) {
      const tip = k >= 2, dx = tip ? limb : -.08;
      const dz = (k%2 ? 1 : -1) * (tip ? .61*limb : .05);
      pos.push(dx*c-dz*s, y-(tip ? drop+.24*rng() : 0), dx*s+dz*c);
      uv.push(k%2,tip ? 0 : 1);
      const value = tip ? 1.12 : .39;
      colors.push(hue.r*value,hue.g*value,hue.b*value);
    }
    const k = i*4;
    index.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  const branches = new THREE.BufferGeometry();
  branches.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  branches.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  branches.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  branches.setIndex(index);
  branches.computeVertexNormals();
  return mergeGeometries([trunk, branches]);
}

// One textured spray per branch. A solid UV sample keeps the trunk and
// twig geometry opaque while the surrounding leaves use alpha cutouts.
function leafMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'),
    rng = mulberry32(990);
  g.lineCap = 'round';
  for (let j = 0; j < 17; j++) {
    const x = 128 + (rng() - 0.5) * 193,
      y = 12 + rng() * 123;
    g.strokeStyle = '#99897a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(128, 252);
    g.quadraticCurveTo(112, 142, x, y);
    g.stroke();
    for (let k = 0; k < 28; k++) {
      const a = rng() * 6.28,
        r = Math.sqrt(rng()) * 38,
        tone = 123 + rng() * 132;
      g.fillStyle = 'rgb(' + tone + ',' + tone + ',' + tone + ')';
      g.beginPath();
      g.ellipse(x + r * Math.cos(a), y + r * Math.sin(a), 4 + rng() * 4, 7 + rng() * 8, a, 0, 6.29);
      g.fill();
    }
  }
  g.fillStyle = '#fff';
  g.fillRect(118, 230, 20, 26);
  const mat = makeTrunkMaterial();
  mat.map = new THREE.CanvasTexture(c);
  mat.alphaTest = 0.34;
  mat.side = THREE.DoubleSide;
  return mat;
}

function scrubGeometry(birch) {
  const parts = [],
    rng = mulberry32(birch ? 44 : 64);
  function branch(a, b, w, w2, color) {
    const dir = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(w2, w, dir.length(), birch ? 6 : 4, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    const mid = a.clone().lerp(b, 0.5);
    g.translate(mid.x, mid.y, mid.z);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.5, 0.046);
    parts.push(paintGeo(g, color));
  }
  if (birch) {
    branch(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(0, 6.34, 0), 0.156, 0.046, 0xc9bba7);
    for (let j = 0; j < 6; j++) {
      const y = 0.21 + j * 0.463 + rng() * 0.13,
        r = 0.156 - y * 0.016;
      branch(new THREE.Vector3(0, y, 0), new THREE.Vector3(0, y + 0.043, 0), r + 0.004, r + 0.004, 0x4c443b);
    }
  }
  const n = birch ? 17 : 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      a = i * 2.391,
      extent = (0.81 + 0.36 * rng()) * (1 - 0.79 * t) * (birch ? 1.12 : 0.5);
    const start = new THREE.Vector3(0, birch ? 2.35 + t * 3.25 : 0, 0);
    const tip = start
      .clone()
      .add(new THREE.Vector3(Math.sin(a) * extent, birch ? 1.25 : 0.26, Math.cos(a) * extent));
    branch(start, tip, birch ? 0.054 : 0.022, 0.009, birch ? 0x978974 : 0x423426);
    for (const v of [-1, 1]) {
      const w = (birch ? 1.98 : 0.61) * (0.84 + rng() * 0.28);
      const spray = new THREE.PlaneGeometry(w, w);
      spray.translate(0, w * 0.5, 0);
      spray.rotateX(0.28 + rng() * 0.57);
      spray.rotateY(a + v * 0.91);
      const mid = start.clone().lerp(tip, 0.62);
      spray.translate(mid.x, mid.y, mid.z);
      const color = new THREE.Color(birch ? (i % 3 ? 0x839448 : 0xb8ad51) : 0x597141);
      parts.push(paintGeo(spray, color.multiplyScalar(0.68 + t * 0.48)));
    }
  }
  return mergeGeometries(parts);
}

function makeTrunkMaterial() {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
}

export function createForest(scene, options = {}) {
  const mobile = !!options.mobile;
  const rng = mulberry32(77);
  const pines = [];
  const spruces = [];
  const tall = [];
  const birches = [];
  const trunks = [];

  function pushTree(px, pz, scale, kind) {
    const rec = {
      x: px,
      z: pz,
      y: bed(px, pz),
      scale,
      lean: (rng() - 0.5) * 0.1,
      yaw: rng() * Math.PI * 2,
    };
    if (kind === 'birch') birches.push(rec);
    else if (kind === 'spruce') spruces.push(rec);
    else if (kind === 'tall') tall.push(rec);
    else pines.push(rec);
    const trunkR = (kind === 'birch' ? 0.12 : 0.2) * scale;
    if (trunkR >= 0.13) {
      trunks.push({ x: px, z: pz, r: trunkR + 0.04, h: 5.6 * scale, winch: true });
    }
  }

  // Broken tree lines open up at the bank. Live stems double as winch points.
  for (let i = 0; i < (mobile ? 2550 : 4600); i++) {
    const x = rng() * 349 - 174, z = rng() * 349 - 174;
    const y = bed(x, z);
    if (y < .52 || inCamp(x, z, 6) || routeDistance(x, z) < 5.6) continue;
    const shade = Math.sin(x * .13 + z * .09) + Math.cos(z * .19 - x * .06);
    if (shade < -.7 && rng() < .84) continue;
    if (trunks.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 7)) continue;
    const scale = (.72 + rng() * .82) * Math.min(1.12, .68 + y * .17);
    pushTree(x, z, scale, rng() < .065 ? 'birch' : rng() < .47 ? 'spruce' : rng() < .44 ? 'tall' : 'pine');
  }
  for (const [x,z] of [[-25, 42], [-11, 3], [-26, -3], [-11, -41], [75, -10], [90, 36], [-111, 4]]) {
    if (bed(x,z) > .18 && !trunks.some(t => Math.hypot(t.x-x,t.z-z) < 2)) pushTree(x,z,1.2,'pine');
  }

  const group = new THREE.Group();
  group.name = 'Forest';
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  const needleTone = new THREE.Color(.72, .67, .74);
  function addInstances(geo, mat, list, name) {
    // Cull entire groves outside the camera and its reflected view.
    const groups = new Map();
    for (const t of list) {
      const key = Math.floor((t.x+180)/90)+4*Math.floor((t.z+180)/90);
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(t);
    }
    for (const cell of groups.values()) addGrove(geo,mat,cell,name);
  }

  function addGrove(geo, mat, list, name) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.04, t.z);
      dummy.rotation.set(t.lean, t.yaw, t.lean * 0.6);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.setRGB(0.72 + (i % 7) * 0.03, 0.88 + (i % 5) * 0.02, 0.62 + (i % 3) * 0.03);
      color.multiply(needleTone);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    return mesh;
  }

  const pineMat = makeBoughMaterial();
  addInstances(makePineGeometry(0), pineMat, pines, 'Pines');
  addInstances(makePineGeometry(1), pineMat, spruces, 'Spruces');
  addInstances(makePineGeometry(2), pineMat, tall, 'TallPines');
  const leafMat = leafMaterial();
  addInstances(scrubGeometry(true), leafMat, birches, 'Birches');
  const cell = 8;
  const hash = new Map();
  function key(ix, iz) {
    return `${ix},${iz}`;
  }
  trunks.forEach((t, i) => {
    const ix = Math.floor(t.x / cell);
    const iz = Math.floor(t.z / cell);
    const k = key(ix, iz);
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(i);
  });

  function nearby(x, z) {
    const ix = Math.floor(x / cell);
    const iz = Math.floor(z / cell);
    const out = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = hash.get(key(ix + dx, iz + dz));
        if (!list) continue;
        for (const i of list) out.push(trunks[i]);
      }
    }
    return out;
  }

  function collide(x, z, radius = 1.3) {
    let nx = x;
    let nz = z;
    let hit = false;
    let nnx = 0;
    let nnz = 0;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const t of nearby(nx, nz)) {
        const dx = nx - t.x;
        const dz = nz - t.z;
        const d = Math.hypot(dx, dz);
        const min = t.r + radius;
        if (d < min - 1e-4 && d > 1e-4) {
          const push = (min - d) / d;
          nx += dx * push;
          nz += dz * push;
          nnx += dx / d;
          nnz += dz / d;
          hit = true;
          moved = true;
        } else if (d <= 1e-4) {
          nx += min;
          nnx += 1;
          hit = true;
          moved = true;
        }
      }
      if (!moved) break;
    }
    const nlen = Math.hypot(nnx, nnz);
    return {
      x: nx,
      z: nz,
      hit,
      nx: nlen > 1e-8 ? nnx / nlen : 0,
      nz: nlen > 1e-8 ? nnz / nlen : 0,
    };
  }

  function findWinchTree(x, z, maxDist = 28, aim = null) {
    let best = null;
    let bestScore = -1e9;
    const ax = aim && Number.isFinite(aim.x) ? aim.x : 0;
    const az = aim && Number.isFinite(aim.z) ? aim.z : 0;
    const aimLen = Math.hypot(ax, az);
    const hasAim = aimLen > 1e-4;
    const nx = hasAim ? ax / aimLen : 0;
    const nz = hasAim ? az / aimLen : 0;
    const cone = aim && aim.cone != null ? aim.cone : 0.34;
    for (const t of trunks) {
      if (!t.winch) continue;
      const dx = t.x - x;
      const dz = t.z - z;
      const d = Math.hypot(dx, dz);
      if (d < 2.6 || d > maxDist) continue;
      if (!hasAim) {
        const score = -d;
        if (score > bestScore) {
          bestScore = score;
          best = t;
        }
        continue;
      }
      const align = (dx / d) * nx + (dz / d) * nz;
      if (align < cone) continue;
      let rayAlign = align;
      if (aim.camX != null && aim.camZ != null) {
        const cx = t.x - aim.camX;
        const cz = t.z - aim.camZ;
        const cd = Math.hypot(cx, cz) || 1;
        rayAlign = (cx / cd) * nx + (cz / cd) * nz;
      }
      const score = align * align * 5.4 + Math.max(0, rayAlign) * 3.6 - (d / maxDist) * 0.42;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  function nearestWinchTree(x, z, maxDist = 28) {
    return findWinchTree(x, z, maxDist, null);
  }

  scene.add(group);
  return {
    group,
    trunks,
    collide,
    findWinchTree,
    nearestWinchTree,
    counts: {
      pines: pines.length,
      spruces: spruces.length,
      tall: tall.length,
      birches: birches.length,
      trunks: trunks.length,
    },
  };
}
