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
  const blocked = await page.evaluate(() => {
    const g = window.__rover;
    return g.collisionAudit().rocks.filter(r => g.collideAt(r.x,r.z,2.05).hit);
  });
  assert.deepEqual(blocked,[], 'A rock is blocked by a solid obstacle');
  for (const id of ['rover','k700','abrams','amx','racer']) {
    const result = await page.evaluate(async id => {
      const g = window.__rover;
      await g.setVehicle(id);
      g.reset();
      let s = g.step(.55), water = false, channels = 0;
      const loads = {};
      // Small steering corrections, exactly the same keys as a human drive.
      for (let n=0; n<560 && s.z > -85; n++) {
        const keys = ['KeyW'];
        const error = Math.atan2(s.x - g.landmarks.ford.x,8) + Math.PI/2 - s.heading;
        if (Math.abs(error) > .045) keys.push(error>0 ? 'KeyA' : 'KeyD');
        s = g.step(.12,keys);
        const wet = g.sampleSurface(s.x,s.z).id === 'water';
        if (wet && !water) channels++;
        water = wet;
        // Sample on the approach, before climbing out of the first channel,
        // on the island, and in the second channel. Check every contact.
        for (const [name,z] of [['approach',44],['washed',15],['island',0],['rinsed',-28]]) {
          if (s.z <= z && !loads[name]) loads[name] = s.film.map(v => v.slice(0,3));
        }
      }
      g.drawFrame();
      return { vehicle:s.vehicle, z:s.z, channels, ruts:s.deform.carved, loads };
    }, id);
    assert.equal(result.vehicle,id);
    assert.ok(result.channels>=2 && result.z<=-85 && result.ruts>0, JSON.stringify(result));
    const {approach, washed, island, rinsed} = result.loads;
    for (let i=0; i<approach.length; i++) {
      assert.ok(approach[i][0] > .7 && approach[i][1] > .5, id+' missed mud at contact '+i);
      for (let k=0; k<3; k++) {
        assert.ok(washed[i][k] < approach[i][k] && island[i][k] > washed[i][k] &&
          rinsed[i][k] < island[i][k], id+' coating '+k+' at contact '+i);
      }
    }
    console.log(id,'crossed both channels and washed off the mud twice');
    const drive = await page.evaluate(() => {
      const g = window.__rover;
      // Start partway up each slope with no approach speed. Reuse the
      // rutted ground rather than giving each vehicle fresh terrain.
      function climb(x,z,yaw,seconds) {
        g.teleport(x,z,yaw);
        const start = g.step(1,['Space']);
        const end = g.step(seconds,['KeyW']);
        const locked = g.step(1/120,['Space']);
        const stop = g.step(3.5,['Space']);
        const held = g.step(.8,['Space']);
        return {
          progress: (end.x-start.x)*Math.cos(yaw) - (end.z-start.z)*Math.sin(yaw),
          locked: locked.spinRate.every(v=>v===0) && locked.omega.every(v=>v===0),
          drift: Math.hypot(held.x-stop.x,held.z-stop.z),
        };
      }
      const mill = climb(-11.5,-88,-.153,3.5);
      const wet = climb(-18,-62,Math.PI/2,4);
      const mud = climb(-18,50,-Math.PI/2,6);
      const tracks = g.deformStats().treads;
      return {mill, wet, mud, tracks, surface:g.sampleSurface(-18,55).id};
    });
    for (const slope of [drive.mill, drive.wet, drive.mud]) {
      assert.ok(slope.progress > 4 && slope.locked && slope.drift < .1, id+' '+JSON.stringify(drive));
    }
    assert.equal(drive.surface,'mud');
    assert.ok(drive.tracks.active > 0 && drive.tracks.active <= drive.tracks.capacity);
    if (id === 'k700') {
      const turn = await page.evaluate(() => {
        const g = window.__rover;
        g.reset();
        const start = g.step(.8,['Space']);
        const s = g.step(2.3,['KeyW','KeyD']);
        const pivot = g.testScene.getObjectByName('K700FrontPivot');
        return {
          angle: start.heading - s.heading,
          hinge: pivot.rotation.y,
          steer: s.steer,
          attached: ['FL','FR'].every(tag=>!!pivot.getObjectByName('K700WheelPivot_'+tag)),
        };
      });
      assert.ok(turn.angle > .55 && turn.attached && Math.abs(turn.hinge-turn.steer)<.001, JSON.stringify(turn));
    }
    // Put one side of the vehicle over the boulder east of the clay pit.
    const clearance = await page.evaluate(() => {
      const g = window.__rover;
      g.teleport(-13,44.24,0);
      g.step(1,['Space']);
      return g.step(5,['KeyW']).x;
    });
    assert.ok(clearance > -4.5, id+' stopped at the rock at x='+clearance);
    // Reproduce the head-on impact at North Mill. Distances are from the
    // vehicle origin to the foremost bumper or muzzle in the neutral pose.
    const front = {rover:2.59, racer:2.48, k700:3.96, amx:5.84, abrams:6.41}[id];
    const wall = await page.evaluate(() => {
      const g = window.__rover;
      g.teleport(-30,-75,Math.PI/2);
      g.step(.8,['Space','KeyU']);
      g.setSpeed(9);
      const end = g.step(3.5,['KeyW']);
      g.step(.6,['Space']);
      const back = g.step(2.7,['KeyS']);
      return { clearance:end.z-(-91+3.224), retreat:back.z-end.z };
    });
    assert.ok(wall.clearance > front-.15 && wall.clearance < front+.6 && wall.retreat > 1,
      id+' at North Mill '+JSON.stringify(wall));
    console.log(id,'hill starts, tracks, brake hold, rock crossing and mill approach passed');
  }
  const aiming = await page.evaluate(async () => {
    const g = window.__rover;
    await g.setVehicle('abrams');
    const turret = g.testScene.getObjectByName('M1 Abrams').getObjectByName('Turret');
    // With the barrel turned aside the nose can reach the wall. Recentring
    // must stop the gun at the wall without shifting the parked vehicle.
    g.teleport(-30,-76,Math.PI/2);
    g.step(.8,['Space','KeyU']);
    g.step(1.82,['Space','KeyJ']);
    g.setSpeed(7);
    g.step(3,['KeyW']);
    const parked = g.step(1,['Space']);
    const blocked = g.step(.6,['Space','KeyU']);
    const angle = turret.rotation.y;
    g.step(2.5,['KeyS','KeyU']);
    return { z:parked.z, angle, drift:Math.hypot(blocked.x-parked.x,blocked.z-parked.z),
      clear:Math.abs(turret.rotation.y)<.001 };
  });
  assert.ok(aiming.z > -84.1 && aiming.z < -83.3 && aiming.angle > .7 && aiming.angle < 1.25 &&
    aiming.drift < .1 && aiming.clear, JSON.stringify(aiming));
  console.log('Abrams hull, turret stop and reverse clearance passed');
  const tree = await page.evaluate(async () => {
    const g = window.__rover;
    await g.setVehicle('rover');
    g.teleport(-18,42,Math.PI);
    const start = g.step(.9,['Space']);
    const rover = g.step(2.7,['KeyW']);
    await g.setVehicle('abrams');
    g.teleport(-18,42,Math.PI);
    g.step(.85,['Space']);
    g.setOrbit(-Math.PI/2,.37,10);
    g.step(.01,['Space']);
    const link = g.toggleWinch();
    let s = link;
    for (let i=0; i<120 && s.forest.felled===start.forest.felled; i++) s=g.step(.04,['KeyW']);
    const end = g.step(1.65,['KeyW']);
    return {
      stopped: rover.x > -25 && rover.forest.felled === start.forest.felled,
      anchor: link.winchTree,
      released: !s.winch && s.forest.falling === 1,
      down: end.forest.falling === 0 && end.forest.felled === start.forest.felled+1,
      passed: end.x < -25 && !g.collideAt(-25,42,1.9).hit,
    };
  });
  assert.deepEqual(tree,{stopped:true, anchor:{x:-25,z:42}, released:true, down:true, passed:true});
  console.log('Standing tree stopped the Rover, then fell to the Abrams and released the winch');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
