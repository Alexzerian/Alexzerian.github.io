#!/usr/bin/env node
/**
 * Headless benchmark for driving.html frame-freeze fixes.
 * Usage: node scripts/bench-rover-perf.mjs [baseUrl]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
import { pathToFileURL } from 'node:url';

const baseUrl = process.argv[2] || 'http://127.0.0.1:8765';
const outDir = process.env.ROVER_BENCH_OUT || '/tmp/rover-bench-out';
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
  throw new Error('puppeteer-core is required to run scripts/bench-rover-perf.mjs');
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

await page.goto(`${baseUrl}/driving.html?manualFrames=1&bench=${Date.now()}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => window.__rover && window.__rover.ready, { timeout: 180000 });

// Time the actual river simulation. The terrain grid replaced the legacy
// asphalt scanner, and parking the fleet changed the draw-call baseline.
const roverPerf = await page.evaluate(() => {
  const game=window.__rover;
  game.teleport(-18,114,Math.PI/2);
  game.step(.5,['Space']);
  game.drawFrame();
  const start=performance.now();
  const frameTimes=[];
  for(let n=0;n<300;n++) {
    const t=performance.now();
    game.step(1/60,['KeyW']);
    frameTimes.push(performance.now()-t);
  }
  const simulationMs=performance.now()-start;
  frameTimes.sort((a,b)=>a-b);
  game.drawFrame();
  const stats={...game.perfAudit(),simulationMs,p95Ms:frameTimes[284],transmission:game.transmissionAudit()};
  game.reset();
  return stats;
});
await page.evaluate(async () => { await window.__rover.setVehicle('amx'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'amx', { timeout: 60000 });
const amxTransmission = await page.evaluate(() => window.__rover.transmissionAudit());
const amxHeadlights = await page.evaluate(() => {
  window.__rover.step(0.15, []);
  return window.__rover.headlightAudit();
});
await page.evaluate(() => {
  window.__rover.teleport(-18, -110, 0);
  window.__rover.step(0.6, ['KeyW']);
});
const amxState = await page.evaluate(() => window.__rover.getState());
await page.evaluate(async () => { await window.__rover.setVehicle('k700'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'k700', { timeout: 60000 });
const k700Transmission = await page.evaluate(() => window.__rover.transmissionAudit());
const k700Headlights = await page.evaluate(() => {
  window.__rover.teleport(-18, 128, Math.PI/2);
  return { state: window.__rover.step(0.6, ['KeyW']), lights: window.__rover.headlightAudit() };
});
await page.evaluate(async () => { await window.__rover.setVehicle('rover'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'rover', { timeout: 60000 });
const roverState = await page.evaluate(() => {
  window.__rover.teleport(-18, 66, Math.PI/2);
  return window.__rover.step(0.5, ['KeyW']);
});
const roverHeadlights = await page.evaluate(() => window.__rover.headlightAudit());

const activeLights = a => a.spots===2 && a.spotIntensity>0 && a.visibleCones===0 && a.parkedLights===0;

const report = {
  errors,
  roverPerf,
  amxTransmission,
  amxHeadlights,
  k700Transmission,
  k700Headlights: { vehicle: k700Headlights.state.vehicle, speed: k700Headlights.state.speed, lights: k700Headlights.lights },
  roverHeadlights,
  amxState: { vehicle: amxState.vehicle, speed: amxState.speed, graphics: amxState.graphics },
  roverState: { vehicle: roverState.vehicle, speed: roverState.speed },
  pass: {
    rendersValley: roverPerf.map==='river' && roverPerf.render.calls>0 && roverPerf.render.triangles>0,
    activeRuts: roverPerf.ground.carved>0 && roverPerf.ground.treads.active>0,
    physics60Hz: roverPerf.p95Ms < 1000/60,
    noTransmission: roverPerf.transmission.maxTransmission === 0
      && amxTransmission.maxTransmission === 0
      && amxTransmission.transmissive === 0
      && k700Transmission.maxTransmission === 0
      && k700Transmission.transmissive === 0,
    onlyActiveHeadlights: activeLights(amxHeadlights) && activeLights(k700Headlights.lights) && activeLights(roverHeadlights),
    noPageErrors: errors.length === 0,
    highGraphics: [roverState, amxState, k700Headlights.state].every((s) => s.graphics === 'high'),
    bothVehicles: roverState.vehicle === 'rover' && roverState.speed > 0.1
      && amxState.vehicle === 'amx',
    k700Drives: k700Headlights.state.vehicle === 'k700' && k700Headlights.state.speed > 0.1,
  },
};
fs.writeFileSync(`${outDir}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (!Object.values(report.pass).every(Boolean)) process.exit(1);
