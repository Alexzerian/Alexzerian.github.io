#!/usr/bin/env node
/**
 * Headless verification for driving.html road contact, signs, racer top speed, and V10 audio.
 * Usage: node scripts/verify-rover.mjs [baseUrl]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const baseUrl = process.argv[2] || 'http://127.0.0.1:8765';
const outDir = process.env.ROVER_VERIFY_OUT || '/tmp/rover-verify-out';
fs.mkdirSync(outDir, { recursive: true });

async function loadPuppeteer() {
  const candidates = [
    'puppeteer-core',
    '/tmp/pptr/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js',
  ];
  for (const candidate of candidates) {
    try {
      if (candidate.startsWith('/')) return await import(pathToFileURL(candidate).href);
      return await import(candidate);
    } catch {
      // try next
    }
  }
  throw new Error('puppeteer-core is required to run scripts/verify-rover.mjs');
}

function chromePath() {
  for (const p of [
    process.env.CHROME_PATH,
    ...['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].map(key =>
      process.env[key] && path.join(process.env[key], 'Google', 'Chrome', 'Application', 'chrome.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
  ].filter(Boolean)) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome executable not found');
}

const puppeteer = await loadPuppeteer();
const browser = await puppeteer.default.launch({
  executablePath: chromePath(),
  headless: 'new',
  protocolTimeout: 300000,
  args: [
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
    '--mute-audio',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1440,900',
  ],
});

const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.setCacheEnabled(false);
const errors = [];
page.on('pageerror', (err) => errors.push(String(err)));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.goto(`${baseUrl}/driving.html?manualFrames=1&verify=${Date.now()}`, { waitUntil: 'domcontentloaded', timeout: 210000 });
await page.waitForFunction(() => window.__rover && window.__rover.ready, { timeout: 120000 });

const roads = await page.evaluate(() => window.__rover.auditRoads());
const signsOnRoad = roads.signs.filter((s) => s.onRoad || s.onShoulder);
const placement = await page.evaluate(() => window.__rover.auditPlacement());

await page.evaluate(async () => { await window.__rover.setVehicle('racer'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'racer', { timeout: 60000 });

async function shot(name, fn) {
  await page.evaluate(fn);
  await page.evaluate(() => window.__rover.drawFrame());
  await new Promise((r) => setTimeout(r, 350));
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

const shots = [];
shots.push(await shot('racer-ridge-asphalt', () => {
  window.__rover.teleport(-50, -14, -2.35);
  window.__rover.step(0.65, []);
  window.__rover.setLook(-44.5, 7.4, -7.5, -54.5, 4.4, -16.5);
}));
shots.push(await shot('bridge-sign', () => {
  window.__rover.teleport(16.5, -34.8, Math.PI);
  window.__rover.step(0.65, []);
  window.__rover.setLook(13.2, 2.8, -33.6, 10.0, 1.5, -36.5);
}));
shots.push(await shot('racer-ridge-contact', () => {
  window.__rover.teleport(-48.5, -14.6, -2.4);
  window.__rover.setCamera('Suspension');
  window.__rover.step(1.2, ['KeyW']);
}));
shots.push(await shot('clear-asphalt-ridge', () => {
  window.__rover.teleport(-50.2, -13.6, -2.35);
  window.__rover.step(0.65, []);
  window.__rover.setLook(-46.8, 5.4, -8.8, -51.4, 1.6, -14.8);
}));
shots.push(await shot('clear-bridge-crossing', () => {
  window.__rover.teleport(16.5, -36.6, Math.PI);
  window.__rover.step(0.65, []);
  window.__rover.setLook(16.5, 4.6, -33.8, 16.5, 1.3, -44.2);
}));
shots.push(await shot('offroad-rocks-dirt', () => {
  window.__rover.teleport(-22, 8, 0.8);
  window.__rover.step(0.65, []);
  window.__rover.setLook(-16.5, 6.8, 14.5, -24.5, 1.2, 4.5);
}));

const topSpeed = await page.evaluate(async () => {
  const yaw = Math.atan2(12 - 6, 66 - 50);
  window.__rover.teleport(48, 11.6, yaw);
  await window.__rover.unlockAudio();
  const samples = [];
  for (let i = 0; i < 28; i++) {
    window.__rover.setSpeed(22.4);
    window.__rover.simulate(0.10, ['KeyW']);
    const s = window.__rover.getState();
    samples.push({
      speed: s.speed,
      rpm: s.audio.rpm,
      gear: s.audio.gear,
      limiter: s.audio.limiter,
      surface: s.surface,
    });
  }
  const held = samples.filter((s) => s.gear === 6 && s.rpm > 7600);
  return {
    samples: held.slice(-8),
    maxRpm: held.length ? Math.max(...held.map((s) => s.rpm)) : 0,
    minRpm: held.length ? Math.min(...held.map((s) => s.rpm)) : 0,
    limiterHits: samples.filter((s) => s.limiter).length,
    endSpeed: samples[samples.length - 1].speed,
    endGear: samples[samples.length - 1].gear,
    heldCount: held.length,
  };
});

const roverOk = await page.evaluate(async () => {
  await window.__rover.setVehicle('rover');
  window.__rover.teleport(0, 0, 0);
  const state = window.__rover.step(0.8, ['KeyW']);
  return { vehicle: state.vehicle, speed: state.speed, surface: state.surface };
});

await page.evaluate(async () => { await window.__rover.setVehicle('k700'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'k700', { timeout: 60000 });

const contacts = await page.evaluate(async () => {
  const { testScene } = window.__rover;
  const terrain = await import('./rover/terrain.js');
  const { K700_CORNERS } = await import('./rover/k700.js');
  const boards = testScene.getObjectByName('Obstacles').children.filter(o => o.name.startsWith('BridgeDeck_'));
  let deckError = 0, drySamples = 0, wetVertices = 0, riverClearance = Infinity;
  const river = testScene.getObjectByName('RiverSurface');
  const { position, waterAlpha } = river.geometry.attributes;
  for (const board of boards) {
    const { x, y, z } = board.position;
    const { width, height, depth } = board.geometry.parameters;
    for (const dx of [-2, 0, 2]) {
      deckError = Math.max(deckError, Math.abs(y + height/2 - terrain.supportHeightAt(x + dx, z)));
      if (terrain.surfaceAt(x + dx, z).id === 'timber') drySamples++;
    }
    for (let i = 0; i < position.count; i++) {
      if (waterAlpha.getX(i) < 0.01 || Math.abs(position.getX(i) + river.position.x - x) > width/2 ||
          Math.abs(position.getZ(i) + river.position.z - z) > depth/2) continue;
      wetVertices++;
      riverClearance = Math.min(riverClearance, y + height/2 - position.getY(i) - river.position.y);
    }
  }
  const radii = K700_CORNERS.map(({ tag, radius }) => {
    const pivot = testScene.getObjectByName('K700WheelPivot_' + tag);
    let outer = 0;
    pivot.traverse(o => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) outer = Math.max(outer, Math.hypot(p.getX(i), p.getY(i)));
    });
    return { tag, radius, outer };
  });
  const { TERRAIN_HALF } = terrain;
  const fenceSamples = [];
  const tires = [];
  const hoses = [];
  const { testScene: scene } = window.__rover;
  for (const sign of [-1, 1]) {
    for (const [x, z] of [[sign*200, 0], [0, sign*200], [sign*200, -200], [sign*200, 200]]) {
      const hit = window.__rover.collideAt(x, z, 1);
      fenceSamples.push(hit.hit && Math.max(Math.abs(hit.x),Math.abs(hit.z)) <= TERRAIN_HALF - 3);
    }
  }
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (o.name.startsWith('BrakeTube_')) {
      const p = o.geometry.attributes.position;
      hoses.push(p.count > 0 && p.array.every(Number.isFinite));
    }
    if (/^Wheel_[FMR]_[LR]$|^WheelSpin_[FR][LR]$/.test(o.name)) {
      let size = 0;
      o.traverse(m => {
        if (!m.isMesh || !m.name) return;
        const attr = m.geometry.attributes.position;
        const pt = o.position.clone(), transform = o.matrixWorld.clone().invert().multiply(m.matrixWorld);
        for (let i = 0; i < attr.count; i++) {
          pt.fromBufferAttribute(attr,i).applyMatrix4(transform);
          size = Math.max(size, Math.hypot(pt.x, o.name.startsWith('Wheel_') ? pt.z : pt.y));
        }
      });
      const nominal = o.name.startsWith('Wheel_') ? .55 : o.name.includes('_F') ? .372 : .455;
      tires.push({ name:o.name, size, nominal });
    }
  });
  return { boards: boards.length, deckError, drySamples, wetVertices, riverClearance, radii, tires, hoses, fenceSamples };
});

const k700Ok = await page.evaluate(() => {
  window.__rover.teleport(0, 0, 0);
  const state = window.__rover.step(1.0, ['KeyW']);
  return {
    vehicle: state.vehicle,
    speed: state.speed,
    surface: state.surface,
    wheels: state.wheelCount,
    spec: window.__rover.vehicleSpec(),
  };
});

const spots = await page.evaluate(() => {
  const found = { mud: null, water: null, dirt: null, asphalt: null, hill: null };
  let bestHill = -1;
  for (let x = -80; x <= 80; x += 4) {
    for (let z = -80; z <= 80; z += 4) {
      const surf = window.__rover.sampleSurface(x, z);
      if (!found.mud && surf.id === 'mud') found.mud = { x, z, id: surf.id };
      if (!found.water && surf.id === 'water' && (surf.depth || 0) > 0.12) found.water = { x, z, id: surf.id, depth: surf.depth };
      if (!found.dirt && surf.id === 'dirt') found.dirt = { x, z, id: surf.id };
      if (!found.asphalt && surf.id === 'asphalt') found.asphalt = { x, z, id: surf.id };
      const hL = window.__rover.sampleDeform(x - 2, z).depth;
      const y0 = window.__rover.getState();
      void hL;
      void y0;
    }
  }
  const marks = window.__rover.landmarks;
  const candidates = [
    [marks.mudStart.x, marks.mudStart.z],
    [marks.bog.x, marks.bog.z],
    [marks.ford.x, marks.ford.z],
    [marks.ridge.x, marks.ridge.z],
    [marks.yard.x, marks.yard.z],
    [48, 11.6],
    [-50, -14],
  ];
  for (const [x, z] of candidates) {
    const surf = window.__rover.sampleSurface(x, z);
    if (surf.id === 'mud') found.mud = { x, z, id: surf.id };
    if (surf.id === 'water') found.water = { x, z, id: surf.id, depth: surf.depth };
    if (surf.id === 'dirt') found.dirt = { x, z, id: surf.id };
    if (surf.id === 'asphalt') found.asphalt = { x, z, id: surf.id };
  }
  for (let x = -70; x <= 70; x += 3) {
    for (let z = -70; z <= 70; z += 3) {
      const y = window.__rover.sampleSurface(x, z);
      void y;
    }
  }
  // Prefer landmark mud/water if the coarse scan missed a deep patch.
  if (!found.mud) found.mud = { x: marks.bog.x, z: marks.bog.z, id: window.__rover.sampleSurface(marks.bog.x, marks.bog.z).id };
  if (!found.water) found.water = { x: marks.ford.x, z: marks.ford.z, id: window.__rover.sampleSurface(marks.ford.x, marks.ford.z).id };
  if (!found.dirt) found.dirt = { x: 0, z: 0, id: window.__rover.sampleSurface(0, 0).id };
  if (!found.asphalt) found.asphalt = { x: 48, z: 11.6, id: window.__rover.sampleSurface(48, 11.6).id };

  for (let x = -60; x <= 20; x += 2) {
    for (let z = -10; z <= 30; z += 2) {
      const y0 = window.__rover.sampleDeform(x, z);
      void y0;
    }
  }
  found.hill = { x: marks.ridge.x, z: marks.ridge.z, yaw: 0.4 };
  return found;
});

async function probeVehicle(id, spot, seconds = 2.4) {
  return page.evaluate(async ({ id, spot, seconds }) => {
    await window.__rover.setVehicle(id);
    window.__rover.setLowRange(false);
    window.__rover.teleport(spot.x, spot.z, spot.yaw || 0);
    window.__rover.step(0.35, []);
    return window.__rover.gripProbe(seconds, ['KeyW']);
  }, { id, spot, seconds });
}

const grip = { spots, vehicles: {} };
for (const id of ['rover', 'racer', 'k700']) {
  grip.vehicles[id] = {
    spec: await page.evaluate(async (vid) => {
      await window.__rover.setVehicle(vid);
      return window.__rover.vehicleSpec();
    }, id),
    mud: await probeVehicle(id, spots.mud, 2.6),
    water: await probeVehicle(id, spots.water, 2.4),
    dirt: await probeVehicle(id, spots.dirt, 2.0),
    asphalt: await probeVehicle(id, spots.asphalt, 2.0),
    hill: await probeVehicle(id, spots.hill, 2.6),
  };
}

const mudPhysics = await page.evaluate(() => window.__rover.mudPhysicsAudit());

async function bogCrawl(id, lowRange, seconds = 4.2) {
  return page.evaluate(async ({ id, lowRange, seconds }) => {
    await window.__rover.setVehicle(id);
    window.__rover.setLowRange(!!lowRange);
    const bog = window.__rover.landmarks.bog;
    window.__rover.teleport(bog.x, bog.z, 0.18);
    window.__rover.step(0.45, []);
    const start = window.__rover.getState();
    const startSurf = window.__rover.sampleSurface(start.x, start.z);
    const samples = [];
    const steps = 6;
    const slice = seconds / steps;
    for (let i = 0; i < steps; i++) {
      window.__rover.step(slice, ['KeyW']);
      const s = window.__rover.getState();
      samples.push({
        t: slice * (i + 1),
        dist: Math.hypot(s.x - start.x, s.z - start.z),
        speed: s.speed,
        surface: s.surface,
        slipVel: (s.slipVel || []).reduce((a, b) => a + Math.abs(b), 0) / Math.max(1, (s.slipVel || []).length),
        stuck: !!s.stuck,
      });
    }
    const probe = samples[samples.length - 1];
    const inBog = samples.filter((s) => s.surface === 'mud' || s.surface === 'water');
    const bogDist = inBog.length ? inBog[inBog.length - 1].dist : probe.dist;
    const bogSpeed = inBog.length ? inBog.reduce((a, s) => a + s.speed, 0) / inBog.length : probe.speed;
    const bogSlip = inBog.length ? inBog.reduce((a, s) => a + s.slipVel, 0) / inBog.length : probe.slipVel;
    const totalDist = probe.dist;
    const endSpeed = probe.speed;
    const end = window.__rover.getState();
    const endSurf = window.__rover.sampleSurface(end.x, end.z);
    return {
      ...probe,
      dist: bogDist,
      totalDist,
      endSpeed,
      speed: bogSpeed,
      slipVel: bogSlip,
      samples,
      startSurface: startSurf.id,
      endSurface: endSurf.id,
      startDepth: startSurf.depth || 0,
      endDepth: endSurf.depth || 0,
      yaw: end.heading,
      lowRange: !!end.lowRange,
    };
  }, { id, lowRange, seconds });
}

const bog = { vehicles: {} };
for (const id of ['rover', 'racer', 'k700']) {
  bog.vehicles[id] = {
    low: await bogCrawl(id, true, 4.2),
    high: await bogCrawl(id, false, 4.2),
  };
}

// An unobstructed paved run makes acceleration and gearing reproducible
// independently of valley traffic, corners, collisions and tire ruts.
const gearing = await page.evaluate(async () => {
  const p = await import('./rover/physics.js');
  const results = {};
  for (const spec of [p.K700_SPEC, p.ABRAMS_SPEC, p.AMX_SPEC, p.ROVER_SPEC, p.RACER_SPEC]) {
    const vehicle = p.createVehicle(() => 0, (x, z, out) => out.set(0, 1, 0),
      spec, () => ({ id: 'asphalt', drag: 0.05 }));
    const { state } = vehicle;
    const run = (throttle, lowRange) => {
      vehicle.reset(0, 0, 0);
      let firstSecond, to30 = 0;
      for (let tick = 1; tick <= 90 * 120; tick++) {
        vehicle.step(1 / 120, { throttle, steer: 0, lowRange });
        if (tick === 120) firstSecond = state.vel.x * 3.6;
        if (!to30 && state.vel.x * 3.6 >= 30) to30 = tick / 120;
      }
      return { firstSecond, to30, kmh: state.vel.x * 3.6 };
    };
    const road = run(1, false);
    const reverse = run(-1, false).kmh;
    const low = run(1, true).kmh;
    const close = (kmh, target) => Math.abs(kmh - target * 3.6) < 0.35;
    results[spec.kind] = { ...road, reverse, low, withinLimits:
      close(road.kmh, spec.topSpeed) && close(-reverse, spec.reverseSpeed) && close(low, spec.topSpeedLow) };
  }
  return results;
});

const armor = await page.evaluate(async () => {
  const game = window.__rover;
  const results = {};
  for (const [id, model, contacts] of [['abrams', 'M1 Abrams', 14], ['amx', 'AMX-10 RC', 6]]) {
    await game.setVehicle(id);
    game.setLowRange(false);
    game.reset();
    const rest = game.step(0.75, ['KeyU']);
    const rig = game.testScene.getObjectByName(model);
    const turret = rig.getObjectByName('Turret');
    const gun = rig.getObjectByName('Gun');
    const turn = game.step(1.5, ['KeyA', 'KeyJ', 'KeyI']);
    const aimed = turret.rotation.y > 0.2 && gun.rotation.z > 0.1;
    game.reset();
    const drive = game.step(3, ['KeyW', 'KeyU']);
    results[id] = {
      ready: rest.vehicle === id && rest.audio.vehicle === id && rest.audio.samplesReady && rig.visible,
      supported: rest.grounded.filter(Boolean).length === contacts,
      pivots: turn.heading > 0.3 && turn.spin[0] * turn.spin[1] < 0,
      aimsAndCenters: aimed && turret.rotation.y === 0 && gun.rotation.z === 0,
      drives: drive.speed > 2 && drive.speed < 7,
    };
  }
  return results;
});

const headlights = {};
for (const id of ['rover', 'racer', 'k700', 'abrams', 'amx']) {
  headlights[id] = await page.evaluate(async (vid) => {
    await window.__rover.setVehicle(vid);
    window.__rover.teleport(0, 0, 0);
    window.__rover.step(0.2, []);
    return window.__rover.headlightAudit();
  }, id);
}

const k700Transmission = await page.evaluate(async () => {
  await window.__rover.setVehicle('k700');
  return window.__rover.transmissionAudit();
});

await page.evaluate(async () => {
  await window.__rover.setVehicle('k700');
  window.__rover.setLowRange(false);
  window.__rover.teleport(4, 3, 0);
  window.__rover.step(0.35, []);
  const s = window.__rover.getState();
  window.__rover.setLook(s.x + 5.6, s.y + 2.2, s.z + 4.2, s.x + 0.3, s.y + 1.3, s.z);
});
shots.push(await shot('k700-front-34', () => {}));
shots.push(await shot('k700-rear-34', () => {
  const s = window.__rover.getState();
  window.__rover.setLook(s.x - 5.6, s.y + 2.3, s.z - 4.4, s.x - 0.2, s.y + 1.2, s.z);
}));
shots.push(await shot('k700-side-articulated', () => {
  window.__rover.teleport(4, 3, 0);
  window.__rover.step(1.0, ['KeyW', 'KeyA']);
  const s = window.__rover.getState();
  window.__rover.setLook(s.x + 0.1, s.y + 1.7, s.z + 7.2, s.x, s.y + 1.3, s.z);
}));
shots.push(await shot('k700-mud-water', () => {
  window.__rover.setLowRange(true);
  window.__rover.teleport(26, 11, 0.4);
  window.__rover.step(1.5, ['KeyW']);
  const s = window.__rover.getState();
  window.__rover.setLook(s.x + 6.2, s.y + 2.4, s.z + 5.0, s.x, s.y + 1.15, s.z);
}));
await page.evaluate(async () => {
  await window.__rover.setVehicle('racer');
  window.__rover.setLowRange(false);
  window.__rover.setCamera('Chase');
  window.__rover.teleport(-50, -14, -2.35);
  window.__rover.step(0.3, []);
});
shots.push(await shot('racer-high-no-headlights', () => {}));
await page.evaluate(async () => {
  await window.__rover.setVehicle('rover');
  window.__rover.teleport(0, 0, 0.3);
  window.__rover.step(0.65, []);
  window.__rover.setLook(6.4, 2.5, 5.2, 0.2, 1.0, 0.1);
});
shots.push(await shot('rover-high-no-headlights', () => {}));

const fps = await page.evaluate(() => window.__rover.getState().fps);

async function renderEngine(id, rpm) {
  return page.evaluate(async ({ id, rpm }) => {
    const ctx = new OfflineAudioContext(2, 48000 * 2, 48000);
    await ctx.audioWorklet.addModule('./rover/engine-worklet.js');
    const node = new AudioWorkletNode(ctx, 'combustion-engine', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: { rpm, load: 0.8, throttle: 0.85 },
    });
    node.port.postMessage({ type: 'vehicle', id });
    node.connect(ctx.destination);
    const rendered = await ctx.startRendering();
    const left = rendered.getChannelData(0);
    let peak = 0;
    let sum = 0;
    let bad = 0;
    for (let i = 0; i < left.length; i++) {
      const v = left[i];
      if (!Number.isFinite(v)) bad++;
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
    }
    const rms = Math.sqrt(sum / left.length);
    function bandEnergy(data, sr, f0, f1) {
      let e = 0;
      const n = Math.min(data.length, sr);
      for (let f = f0; f <= f1; f += 20) {
        let re = 0, im = 0;
        const w = 2 * Math.PI * f / sr;
        for (let i = 0; i < n; i += 4) {
          re += data[i] * Math.cos(w * i);
          im += data[i] * Math.sin(w * i);
        }
        e += re * re + im * im;
      }
      return e;
    }
    return {
      peak,
      rms,
      bad,
      low: bandEnergy(left, 48000, 80, 280),
      mid: bandEnergy(left, 48000, 400, 1200),
      high: bandEnergy(left, 48000, 1800, 4200),
    };
  }, { id, rpm });
}

const audio = await renderEngine('racer', 3200);
const k700Audio = await renderEngine('k700', 1100);

function gripBeats(surface) {
  const k = grip.vehicles.k700[surface];
  const r = grip.vehicles.rover[surface];
  const c = grip.vehicles.racer[surface];
  const specK = grip.vehicles.k700.spec;
  const specR = grip.vehicles.rover.spec;
  const specC = grip.vehicles.racer.spec;
  const specKey = surface === 'water' ? 'waterGrip'
    : surface === 'asphalt' ? 'asphaltGrip'
      : surface === 'dirt' ? 'mu'
          : surface === 'hill' ? 'mu'
          : 'mudGrip';
  const specBetter = specK[specKey] > specR[specKey] && specK[specKey] > specC[specKey];
  const traction = k.slip <= r.slip + 0.08 && k.slip <= c.slip + 0.08;
  const progress = k.dist + 0.25 >= r.dist && k.dist + 0.25 >= c.dist;
  const mudOrWater = surface === 'mud' || surface === 'water' || surface === 'hill';
  const empirical = mudOrWater
    ? progress || (traction && k.dist + 0.2 >= Math.min(r.dist, c.dist))
    : traction || progress || (k.speed > 1.0 && specBetter);
  return specBetter && empirical && !k.stuck;
}

function headlightsOff(entry) {
  return entry.spotIntensity === 0 && entry.visibleCones === 0 && entry.glowMeshes === 0 && entry.emitWhite === 0;
}

const report = {
  contacts,
  errors,
  roads,
  signsOnRoad,
  placement,
  topSpeed,
  roverOk,
  k700Ok,
  grip,
  mudPhysics,
  bog,
  armor,
  gearing,
  headlights,
  k700Transmission,
  fps,
  audio,
  k700Audio,
  shots,
  pass: {
    fence: contacts.fenceSamples.length === 8 && contacts.fenceSamples.every(Boolean),
    brakeLines: contacts.hoses.length === 6 && contacts.hoses.every(Boolean),
    roverAndRacerContact: contacts.tires.length === 10 && contacts.tires.every(t => Math.abs(t.size - t.nominal) < .006),
    deckContact: contacts.boards === 16 && contacts.deckError < 0.001 && contacts.drySamples === 48,
    waterBelowBridge: contacts.wetVertices > 0 && contacts.riverClearance > 0.05,
    tractorTireContact: contacts.radii.length === 4 && contacts.radii.every(w => Math.abs(w.outer - w.radius) < 0.001),
    asphaltMatch: roads.maxAbs < 0.03 && roads.visualAbove === 0,
    noDirtClip: roads.dirtOver === 0,
    signsClear: signsOnRoad.length === 0,
    noRocksOnRoads: placement.rocksOnRoad === 0,
    rockCollidersMatch: placement.colliderMismatches === 0 && placement.visualCount === placement.rockCount,
    noFloatingRocks: placement.floatingRocks === 0,
    noInvisibleWalls: placement.invisibleWalls === 0,
    topSpeedHold: topSpeed.limiterHits === 0 && topSpeed.heldCount >= 4 && topSpeed.maxRpm < 8300 && (topSpeed.maxRpm - topSpeed.minRpm) < 220,
    audioClean: audio.bad === 0 && audio.peak < 0.98 && audio.rms > 0.01,
    k700AudioClean: k700Audio.bad === 0 && k700Audio.peak < 0.98 && k700Audio.rms > 0.01,
    noPageErrors: errors.length === 0,
    bothVehicles: roverOk.vehicle === 'rover' && roverOk.speed > 0.2,
    k700Drives: k700Ok.vehicle === 'k700' && k700Ok.speed > 0.2 && k700Ok.wheels === 4,
    k700GripMud: gripBeats('mud'),
    k700GripWater: gripBeats('water'),
    k700GripDirt: gripBeats('dirt'),
    k700GripAsphalt: gripBeats('asphalt'),
    k700GripHill: gripBeats('hill'),
    k700NoTransmission: k700Transmission.maxTransmission === 0 && k700Transmission.transmissive === 0,
    speedLimits: Object.values(gearing).every(run => run.withinLimits),
    tractorGears: Math.abs(gearing.k700.kmh - 31.7) < .15 && Math.abs(gearing.k700.low - 10) < .15
      && Math.abs(gearing.k700.reverse + 28.7) < .15 && gearing.k700.to30 > 7 && gearing.k700.to30 < 13,
    armorControls: Object.values(armor).every(checks => Object.values(checks).every(Boolean)),
    highGraphics: Object.values(headlights).every((s) => s.graphics === 'high'),
    headlightsOffHigh: Object.values(headlights).every(headlightsOff),
    mudSlipPeak: !!(mudPhysics && mudPhysics.slip1BeatsSlip10 && mudPhysics.slip1 > mudPhysics.slip10),
    k700LowBogCrawl: !!(bog.vehicles.k700.low.dist > 2.4
      && bog.vehicles.k700.low.speed > 0.35
      && !bog.vehicles.k700.low.stuck
      && (bog.vehicles.k700.low.startSurface === 'mud' || bog.vehicles.k700.low.startSurface === 'water'
        || bog.vehicles.k700.low.endSurface === 'mud' || bog.vehicles.k700.low.endSurface === 'water'
        || bog.vehicles.k700.low.surface === 'mud' || bog.vehicles.k700.low.surface === 'water')),
    k700HighestMudGrip: !!(mudPhysics && mudPhysics.k700HighestMud
      && grip.vehicles.k700.spec.mudGrip > grip.vehicles.rover.spec.mudGrip
      && grip.vehicles.k700.spec.mudGrip > grip.vehicles.racer.spec.mudGrip
      && bog.vehicles.k700.low.dist + 0.15 >= bog.vehicles.rover.low.dist
      && bog.vehicles.k700.low.dist + 0.15 >= bog.vehicles.racer.low.dist),
    lowRangeBeatsHighInMud: !!(bog.vehicles.k700.low.totalDist > bog.vehicles.k700.high.totalDist
      && bog.vehicles.k700.low.endSpeed > bog.vehicles.k700.high.endSpeed
      && bog.vehicles.k700.low.slipVel + 0.4 < bog.vehicles.k700.high.slipVel),
  },
};
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (!Object.values(report.pass).every(Boolean)) process.exit(1);
