#!/usr/bin/env node
/**
 * Headless benchmark for rover.html frame-freeze fixes.
 * Usage: node scripts/bench-rover-perf.mjs [baseUrl]
 */
import fs from 'node:fs';
import path from 'node:path';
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
      return await import(candidate);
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

await page.goto(`${baseUrl}/rover.html?manualFrames=1&bench=${Date.now()}`, { waitUntil: 'domcontentloaded', timeout: 180000 });
await page.waitForFunction(() => window.__rover && window.__rover.ready, { timeout: 180000 });

const roverPerf = await page.evaluate(() => window.__rover.perfAudit());
await page.evaluate(async () => { await window.__rover.setVehicle('racer'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'racer', { timeout: 60000 });
const racerTransmission = await page.evaluate(() => window.__rover.transmissionAudit());
const racerHeadlights = await page.evaluate(() => {
  window.__rover.setGraphics(true);
  window.__rover.step(0.15, []);
  return window.__rover.headlightAudit();
});
await page.evaluate(() => {
  window.__rover.setGraphics(false);
  window.__rover.teleport(-48.5, -14.6, -2.4);
  window.__rover.step(0.6, ['KeyW']);
});
const racerPerfGfx = await page.evaluate(() => window.__rover.getState());
await page.evaluate(() => window.__rover.setGraphics(true));
await page.evaluate(async () => { await window.__rover.setVehicle('k700'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'k700', { timeout: 60000 });
const k700Transmission = await page.evaluate(() => window.__rover.transmissionAudit());
const k700Headlights = await page.evaluate(() => {
  window.__rover.setGraphics(true);
  window.__rover.teleport(0, 0, 0);
  return { state: window.__rover.step(0.6, ['KeyW']), lights: window.__rover.headlightAudit() };
});
await page.evaluate(async () => { await window.__rover.setVehicle('rover'); });
await page.waitForFunction(() => window.__rover.getState().vehicle === 'rover', { timeout: 60000 });
const roverState = await page.evaluate(() => {
  window.__rover.teleport(0, 0, 0);
  return window.__rover.step(0.5, ['KeyW']);
});
const roverHeadlights = await page.evaluate(() => window.__rover.headlightAudit());

const lightsOff = (a) => a && a.spotIntensity === 0 && a.visibleCones === 0 && a.glowMeshes === 0 && a.emitWhite === 0;

const report = {
  errors,
  roverPerf,
  racerTransmission,
  racerHeadlights,
  k700Transmission,
  k700Headlights: { vehicle: k700Headlights.state.vehicle, speed: k700Headlights.state.speed, lights: k700Headlights.lights },
  roverHeadlights,
  racerPerfGfx: { vehicle: racerPerfGfx.vehicle, speed: racerPerfGfx.speed, graphics: racerPerfGfx.graphics },
  roverState: { vehicle: roverState.vehicle, speed: roverState.speed },
  pass: {
    asphaltMatch: roverPerf.maxQuery < 1e-6 && roverPerf.maxGround < 1e-6,
    queryFaster: roverPerf.fastQueryMs < roverPerf.scanQueryMs && roverPerf.fastGroundMs < roverPerf.scanGroundMs,
    idleRuts: roverPerf.idleMs < 0.05 && roverPerf.idleMaxMs < 0.2,
    dirtyRuts: roverPerf.dirtyMs < 1,
    rutsFaster: roverPerf.legacyMs > roverPerf.dirtyMs,
    noTransmission: roverPerf.transmission.maxTransmission === 0
      && racerTransmission.maxTransmission === 0
      && racerTransmission.transmissive === 0
      && k700Transmission.maxTransmission === 0
      && k700Transmission.transmissive === 0,
    noHeadlightFx: lightsOff(racerHeadlights) && lightsOff(k700Headlights.lights) && lightsOff(roverHeadlights),
    noPageErrors: errors.length === 0,
    bothVehicles: roverState.vehicle === 'rover' && roverState.speed > 0.1
      && racerPerfGfx.vehicle === 'racer',
    k700Drives: k700Headlights.state.vehicle === 'k700' && k700Headlights.state.speed > 0.1,
  },
};
fs.writeFileSync(`${outDir}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (!Object.values(report.pass).every(Boolean)) process.exit(1);
