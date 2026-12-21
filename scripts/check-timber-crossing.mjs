#!/usr/bin/env node
// Focused smoke check for Driving. Pass the page URL, or the standalone file URL.
// Requires puppeteer-core and Chrome (CHROME_PATH overrides the platform default).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { launch } = require('puppeteer-core');
const url = new URL(process.argv[2] || 'http://127.0.0.1:8765/driving.html');
url.searchParams.set('manualFrames', '1');
const executablePath = [
  process.env.CHROME_PATH,
  ...['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].map(k => process.env[k] &&
    path.join(process.env[k], 'Google', 'Chrome', 'Application', 'chrome.exe')),
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(p => p && existsSync(p));

const browser = await launch({ executablePath, headless: true,
  args: ['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0,350)); });
  await page.setViewport({ width: 1120, height: 680 });
  if (url.protocol === 'file:') await page.setOfflineMode(true);
  await page.goto(url.href, { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => window.__rover?.ready || window.__roverError, {timeout:60000});
  assert.equal(await page.evaluate(() => window.__roverError || null), null);
  const camera = () => page.evaluate(() => {
    const s = __rover.step(1/120);
    const delta = [s.camX, s.camY, s.camZ].map((v,i) => s.pivot[i] - v);
    const radius = Math.hypot(...delta);
    return { radius, y:s.camY, aim:delta.reduce((sum,v,i) => sum+v*s.viewDir[i]/radius,0),
      heading:s.heading, map:document.getElementById('chart').toDataURL() };
  });
  const start = await camera();
  await page.mouse.move(480,211);
  await page.mouse.down();
  await page.mouse.move(480,338,{steps:4});
  const high = await camera();
  await page.mouse.move(758,338,{steps:5});
  await page.mouse.up();
  const side = await camera();
  assert.ok(high.y > start.y + 1);
  for (const s of [high,side]) {
    assert.ok(s.aim > .9999 && Math.abs(s.radius-start.radius) < .001, 'Camera pivot or radius changed');
    assert.ok(Math.abs(start.heading-s.heading) < .001);
  }
  assert.ok(side.map !== high.map, 'Camera cone did not rotate');
  await page.keyboard.press('g');
  assert.equal(await page.$eval('#minimap', el => el.getAttribute('aria-expanded')), 'true');
  await page.keyboard.press('Escape');
  await page.click('#btn-help');
  await page.click('#return-yard');
  const audit = await page.evaluate(() => __rover.auditPlacement());
  for (const field of ['floatingRocks','rocksOnRoad','colliderMismatches','invisibleWalls']) assert.equal(audit[field],0,field);
  console.log('Camera, minimap and placement passed. Rocks checked',audit.rockCount);
  for (const id of ['rover','k700','abrams','amx','racer']) {
    const result = await page.evaluate(async id => {
      const g = window.__rover;
      await g.setVehicle(id);
      g.reset();
      let s = g.step(.55), water = false, channels = 0;
      // Small steering corrections, exactly the same keys as a human drive.
      for (let n=0; n<560 && s.z > -85; n++) {
        const keys = ['KeyW'];
        const error = Math.atan2(s.x - g.landmarks.ford.x,8) + Math.PI/2 - s.heading;
        if (Math.abs(error) > .045) keys.push(error>0 ? 'KeyA' : 'KeyD');
        s = g.step(.12,keys);
        const wet = g.sampleSurface(s.x,s.z).id === 'water';
        if (wet && !water) channels++;
        water = wet;
      }
      g.drawFrame();
      return { vehicle:s.vehicle, z:s.z, channels, ruts:s.deform.carved };
    }, id);
    assert.equal(result.vehicle,id);
    assert.ok(result.channels>=2 && result.z<=-85 && result.ruts>0, JSON.stringify(result));
    console.log(id,'crossed both channels');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
