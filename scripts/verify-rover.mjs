#!/usr/bin/env node
/**
 * Headless verification for rover.html road contact, signs, racer top speed, and V10 audio.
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
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium']) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome executable not found');
}

const puppeteer = await loadPuppeteer();
const browser = await puppeteer.default.launch({
  executablePath: chromePath(),
  headless: 'new',
  args: [
    '--no-sandbox',
    '--disable-gpu-sandbox',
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

await page.goto(`${baseUrl}/rover.html?verify=${Date.now()}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction(() => window.__rover && window.__rover.ready, { timeout: 120000 });

const roads = await page.evaluate(() => window.__rover.auditRoads());
const signsOnRoad = roads.signs.filter((s) => s.onRoad || s.onShoulder);

await page.evaluate(async () => { await window.__rover.setVehicle('racer'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'racer', { timeout: 60000 });

async function shot(name, fn) {
  await page.evaluate(fn);
  await new Promise((r) => setTimeout(r, 350));
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  return file;
}

const shots = [];
shots.push(await shot('racer-ridge-asphalt', () => {
  window.__rover.teleport(-50, -14, -2.35);
  window.__rover.setLook(-44.5, 7.4, -7.5, -54.5, 4.4, -16.5);
}));
shots.push(await shot('bridge-sign', () => {
  window.__rover.teleport(16.5, -34.8, Math.PI);
  window.__rover.setLook(13.2, 2.8, -33.6, 10.0, 1.5, -36.5);
}));
shots.push(await shot('racer-ridge-contact', () => {
  window.__rover.teleport(-48.5, -14.6, -2.4);
  window.__rover.setCamera('Suspension');
  window.__rover.step(1.2, ['KeyW']);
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

const fps = await page.evaluate(() => window.__rover.getState().fps);

const audio = await page.evaluate(async () => {
  const ctx = new OfflineAudioContext(2, 48000 * 2, 48000);
  await ctx.audioWorklet.addModule('./rover/engine-worklet.js');
  const node = new AudioWorkletNode(ctx, 'combustion-engine', {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    parameterData: { rpm: 3200, load: 0.8, throttle: 0.85 },
  });
  node.port.postMessage({ type: 'vehicle', id: 'racer' });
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
  // Coarse spectrum via Goertzel-like bins for low growl vs high howl windows.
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
});

const report = {
  errors,
  roads,
  signsOnRoad,
  topSpeed,
  roverOk,
  fps,
  audio,
  shots,
  pass: {
    asphaltMatch: roads.maxAbs < 0.03 && roads.visualAbove === 0,
    noDirtClip: roads.dirtOver === 0,
    signsClear: signsOnRoad.length === 0,
    topSpeedHold: topSpeed.limiterHits === 0 && topSpeed.heldCount >= 4 && topSpeed.maxRpm < 8300 && (topSpeed.maxRpm - topSpeed.minRpm) < 220,
    audioClean: audio.bad === 0 && audio.peak < 0.98 && audio.rms > 0.01,
    noPageErrors: errors.length === 0,
    bothVehicles: roverOk.vehicle === 'rover' && roverOk.speed > 0.2,
  },
};
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (!Object.values(report.pass).every(Boolean)) process.exit(1);
