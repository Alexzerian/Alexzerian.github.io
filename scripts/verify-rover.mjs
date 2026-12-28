#!/usr/bin/env node
/**
 * Headless verification for driving.html road contact, signs, traction and engine audio.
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
      return await import(pathToFileURL(require.resolve(candidate)).href);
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

const placement = await page.evaluate(() => window.__rover.auditPlacement());

await page.evaluate(async () => { await window.__rover.setVehicle('amx'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'amx', { timeout: 60000 });

async function shot(name, fn) {
  await page.evaluate(fn);
  await page.evaluate(() => window.__rover.drawFrame());
  await new Promise((r) => setTimeout(r, 350));
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

const shots = [];
for(const [name,x,z,yaw] of [
  ['east-camp',128,-122,-Math.PI/2], ['gas-station',-130,-123,Math.PI/2],
  ['north-lumbermill',-18,-134,Math.PI/2], ['south-yard',-18,120,-Math.PI/2],
  ['river-crossing',-18,49,Math.PI/2], ['rough-trail',100,-113,Math.PI]
]) {
  await page.evaluate(([x,z,yaw])=>window.__rover.teleport(x,z,yaw),[x,z,yaw]);
  shots.push(await shot(name, () => { window.__rover.step(.65,['Space']); }));
}
await page.evaluate(() => {window.__rover.reset();return window.__rover.unlockAudio();});

const roverOk = await page.evaluate(async () => {
  await window.__rover.setVehicle('rover');
  window.__rover.reset();
  const state = window.__rover.step(0.8, ['KeyW']);
  return { vehicle: state.vehicle, speed: state.speed, surface: state.surface };
});

await page.evaluate(async () => { await window.__rover.setVehicle('k700'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'k700', { timeout: 60000 });

const contacts = await page.evaluate(async () => {
  const { testScene } = window.__rover;
  const terrain = await import('./rover/river-ground.js');
  const { K700_CORNERS } = await import('./rover/k700.js');
  const {depots,tracks,bed}=await import('./rover/crossing.js');
  const pads = Object.values(depots).map(({x,z}) => ({
    clear: !window.__rover.collideAt(x,z,2.1).hit, ground:terrain.surfaceAt(x,z).id
  }));
  const channels = [];
  for (const path of tracks.slice(0,3)) {
    const wet=path.filter(([x,z])=>bed(x,z)<-.025);
    channels.push({samples:wet.length,deepest:Math.max(...wet.map(([x,z])=>-bed(x,z)))});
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
    if (/^Wheel_[FMR]_[LR]$/.test(o.name)) {
      let size = 0;
      o.traverse(m => {
        if (!m.isMesh || !m.name) return;
        const attr = m.geometry.attributes.position;
        const pt = o.position.clone(), transform = o.matrixWorld.clone().invert().multiply(m.matrixWorld);
        for (let i = 0; i < attr.count; i++) {
          pt.fromBufferAttribute(attr,i).applyMatrix4(transform);
          size = Math.max(size, Math.hypot(pt.x, pt.z));
        }
      });
      const nominal = .55;
      tires.push({ name:o.name, size, nominal });
    }
  });
  return { pads, channels, radii, tires, hoses, fenceSamples };
});

const k700Ok = await page.evaluate(() => {
  window.__rover.reset();
  const state = window.__rover.step(1.0, ['KeyW']);
  return {
    vehicle: state.vehicle,
    speed: state.speed,
    surface: state.surface,
    wheels: state.wheelCount,
    spec: window.__rover.vehicleSpec(),
  };
});

const spots = {
  mud: {x:-135,z:-111,yaw:Math.PI/2}, water:{x:-18,z:46,yaw:Math.PI/2},
  dirt: {x:-18,z:128,yaw:Math.PI/2}, hill:{x:-18,z:-95,yaw:Math.PI/2},
};

async function probeVehicle(id, spot, seconds = 2.4) {
  return page.evaluate(async ({ id, spot, seconds }) => {
    await window.__rover.setVehicle(id);
    window.__rover.setLowRange(false);
    window.__rover.teleport(spot.x, spot.z, spot.yaw || 0);
    window.__rover.step(0.35, []);
    const result=window.__rover.gripProbe(seconds, ['KeyW']);
    window.__rover.reset();
    return result;
  }, { id, spot, seconds });
}

const grip = { spots, vehicles: {} };
for (const id of ['rover', 'k700']) {
  grip.vehicles[id] = {
    spec: await page.evaluate(async (vid) => {
      await window.__rover.setVehicle(vid);
      return window.__rover.vehicleSpec();
    }, id),
    mud: await probeVehicle(id, spots.mud, 2.6),
    water: await probeVehicle(id, spots.water, 2.4),
    dirt: await probeVehicle(id, spots.dirt, 2.0),
    hill: await probeVehicle(id, spots.hill, 2.6),
  };
}

const mudPhysics = await page.evaluate(() => window.__rover.mudPhysicsAudit());

async function bogCrawl(id, lowRange, seconds = 4.2) {
  return page.evaluate(async ({ id, lowRange, seconds }) => {
    await window.__rover.setVehicle(id);
    window.__rover.setLowRange(!!lowRange);
    const bog = { x:-111, z:-121 };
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
    window.__rover.reset();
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
for (const id of ['rover', 'k700']) {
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
  for (const spec of [p.K700_SPEC, p.ABRAMS_SPEC, p.AMX_SPEC, p.ROVER_SPEC]) {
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
    const drive = game.step(1.5, ['KeyW', 'KeyU']);
    game.reset();
    results[id] = {
      ready: rest.vehicle === id && rest.audio.vehicle === id && rest.audio.samplesReady && rig.visible,
      supported: rest.grounded.filter(Boolean).length === contacts,
      pivots: turn.heading - rest.heading > 0.3 && turn.spin[0] * turn.spin[1] < 0,
      aimsAndCenters: aimed && turret.rotation.y === 0 && gun.rotation.z === 0,
      drives: drive.speed > 2 && drive.speed < 7,
    };
  }
  return results;
});

const headlights = {};
for (const id of ['rover', 'k700', 'abrams', 'amx']) {
  headlights[id] = await page.evaluate(async (vid) => {
    await window.__rover.setVehicle(vid);
    window.__rover.reset();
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
  await window.__rover.setVehicle('amx');
  window.__rover.setLowRange(false);
  window.__rover.setCamera('Chase');
  window.__rover.teleport(-50, -14, -2.35);
  window.__rover.step(0.3, []);
});
shots.push(await shot('amx-headlights', () => {}));
await page.evaluate(async () => {
  await window.__rover.setVehicle('rover');
  window.__rover.teleport(0, 0, 0.3);
  window.__rover.step(0.65, []);
  window.__rover.setLook(6.4, 2.5, 5.2, 0.2, 1.0, 0.1);
});
shots.push(await shot('rover-headlights', () => {}));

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

const audio = await renderEngine('rover', 2400);
const k700Audio = await renderEngine('k700', 1100);

function gripBeats(surface) {
  const k = grip.vehicles.k700[surface];
  const r = grip.vehicles.rover[surface];
  const specK = grip.vehicles.k700.spec;
  const specR = grip.vehicles.rover.spec;
  const specKey = surface === 'water' ? 'waterGrip'
      : surface === 'dirt' ? 'mu'
          : surface === 'hill' ? 'mu'
          : 'mudGrip';
  const specBetter = specK[specKey] > specR[specKey];
  // Grip measures slip under power. The tractor has more traction but
  // accelerates more slowly than the three-tonne Rover.
  return specBetter && k.slip < r.slip && k.dist > 3 && !k.stuck;
}

function activeLights(entry) {
  return entry.spots === 2 && entry.spotIntensity > 0 && entry.visibleCones === 0 && entry.parkedLights === 0;
}

const report = {
  contacts,
  errors,
  placement,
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
    roverContact: contacts.tires.length === 6 && contacts.tires.every(t => Math.abs(t.size - t.nominal) < .006),
    loadingPads: contacts.pads.length===4 && contacts.pads.every(p=>p.clear && p.ground==='dirt'),
    shallowFords: contacts.channels.length===3 && contacts.channels.every(c=>c.samples>=3 && c.deepest<.96),
    tractorTireContact: contacts.radii.length === 4 && contacts.radii.every(w => Math.abs(w.outer - w.radius) < 0.001),
    rocksOnEastTrailOnly: placement.rocksOnRoad===placement.rocksOnRoadSample.length &&
      placement.rocksOnRoadSample.every(r=>r.x>=75 && r.z<=-90 && r.z>-123),
    rockCollidersMatch: placement.colliderMismatches === 0 && placement.visualCount === placement.rockCount,
    noFloatingRocks: placement.floatingRocks === 0,
    noInvisibleWalls: placement.invisibleWalls === 0,
    audioClean: audio.bad === 0 && audio.peak < 0.98 && audio.rms > 0.01,
    k700AudioClean: k700Audio.bad === 0 && k700Audio.peak < 0.98 && k700Audio.rms > 0.01,
    noPageErrors: errors.length === 0,
    bothVehicles: roverOk.vehicle === 'rover' && roverOk.speed > 0.2,
    k700Drives: k700Ok.vehicle === 'k700' && k700Ok.speed > 0.2 && k700Ok.wheels === 4,
    k700GripMud: gripBeats('mud'),
    k700GripWater: gripBeats('water'),
    k700GripDirt: gripBeats('dirt'),
    k700GripHill: gripBeats('hill'),
    k700NoTransmission: k700Transmission.maxTransmission === 0 && k700Transmission.transmissive === 0,
    speedLimits: Object.values(gearing).every(run => run.withinLimits),
    tractorGears: Math.abs(gearing.k700.kmh - 31.7) < .15 && Math.abs(gearing.k700.low - 10) < .15
      && Math.abs(gearing.k700.reverse + 28.7) < .15 && gearing.k700.to30 >= 7 - 1/120 && gearing.k700.to30 < 13,
    armorControls: Object.values(armor).every(checks => Object.values(checks).every(Boolean)),
    highGraphics: Object.values(headlights).every((s) => s.graphics === 'high'),
    onlyActiveHeadlights: Object.values(headlights).every(activeLights),
    mudSlipPeak: !!(mudPhysics && mudPhysics.slip1BeatsSlip10 && mudPhysics.slip1 > mudPhysics.slip10),
    k700LowBogCrawl: !!(bog.vehicles.k700.low.dist > 2.4
      && bog.vehicles.k700.low.speed > 0.35
      && !bog.vehicles.k700.low.stuck
      && (bog.vehicles.k700.low.startSurface === 'mud' || bog.vehicles.k700.low.startSurface === 'water'
        || bog.vehicles.k700.low.endSurface === 'mud' || bog.vehicles.k700.low.endSurface === 'water'
        || bog.vehicles.k700.low.surface === 'mud' || bog.vehicles.k700.low.surface === 'water')),
    k700HighestMudGrip: !!(mudPhysics && mudPhysics.k700HighestMud
      && grip.vehicles.k700.spec.mudGrip > grip.vehicles.rover.spec.mudGrip
      && bog.vehicles.k700.low.dist + 0.15 >= bog.vehicles.rover.low.dist),
    // Measure inside the mud. High range accelerates after exiting.
    lowRangeTraction: bog.vehicles.k700.low.speed > bog.vehicles.k700.high.speed
      && bog.vehicles.k700.low.slipVel < bog.vehicles.k700.high.slipVel,
  },
};
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (!Object.values(report.pass).every(Boolean)) process.exit(1);
