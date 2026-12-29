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
  await page.click('#return-camp');
  const audit = await page.evaluate(() => __rover.auditPlacement());
  for (const field of ['floatingRocks','colliderMismatches','invisibleWalls']) assert.equal(audit[field],0,field);
  assert.ok(audit.rocksOnRoad > 0 && audit.rocksOnRoad===audit.rocksOnRoadSample.length &&
    audit.rocksOnRoadSample.every(r=>r.x>=75 && r.z<=-90 && r.z>-123), 'Rocks outside the East Camp obstacle section');
  console.log('Camera, minimap and placement passed. Rocks checked',audit.rockCount);
  const blocked = await page.evaluate(() => {
    const g = window.__rover;
    return g.collisionAudit().rocks.filter(r => g.collideAt(r.x,r.z,2.05).hit);
  });
  assert.deepEqual(blocked,[], 'A rock is blocked by a solid obstacle');
  for (const id of ['rover','k700','abrams','amx']) {
    const result = await page.evaluate(async id => {
      const g = window.__rover;
      await g.setVehicle(id);
      g.reset();
      g.teleport(-18,127,Math.PI/2);
      let s = g.step(.55), water = false, channels = 0;
      const loads = {};
      // Small steering corrections, exactly the same keys as a human drive.
      for (let n=0; n<1000 && s.z > -98; n++) {
        const keys = ['KeyW'];
        const error = Math.atan2(s.x - g.landmarks.ford.x,8) + Math.PI/2 - s.heading;
        if (Math.abs(error) > .045) keys.push(error>0 ? 'KeyA' : 'KeyD');
        s = g.step(.12,keys);
        const wet = g.sampleSurface(s.x,s.z).id === 'water';
        if (wet && !water) channels++;
        water = wet;
        // Sample on the approach, before climbing out of the first channel,
        // on the island, and in the second channel. Check every contact.
        for (const [name,z] of [['approach',67],['washed',26],['island',0],['rinsed',-49]]) {
          if (s.z <= z && !loads[name]) loads[name] = s.film.map(v => v.slice(0,3));
        }
      }
      g.drawFrame();
      return { vehicle:s.vehicle, z:s.z, channels, ruts:s.deform.carved, loads };
    }, id);
    assert.equal(result.vehicle,id);
    assert.ok(result.channels>=2 && result.z<=-98 && result.ruts>0, JSON.stringify(result));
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
        const idle = g.step(2);
        const end = g.step(seconds,['KeyW']);
        const locked = g.step(1/120,['Space']);
        const stop = g.step(3.5,['Space']);
        const held = g.step(.8,['Space']);
        return {
          progress: (end.x-start.x)*Math.cos(yaw) - (end.z-start.z)*Math.sin(yaw),
          held: idle.autoHold && !end.autoHold && Math.hypot(idle.x-start.x,idle.z-start.z) < .01
            && Math.abs(idle.heading-start.heading) < .001,
          locked: !locked.autoHold && locked.spinRate.every(v=>v===0) && locked.omega.every(v=>v===0),
          drift: Math.hypot(held.x-stop.x,held.z-stop.z),
        };
      }
      const mill = climb(-18,-102,Math.PI/2,4);
      const wet = climb(-18,-78,Math.PI/2,4);
      const mud = climb(-18,68,-Math.PI/2,6);
      const tracks = g.deformStats().treads;
      return {mill, wet, mud, tracks, surface:g.sampleSurface(-18,68).id};
    });
    for (const slope of [drive.mill, drive.wet, drive.mud]) {
      assert.ok(slope.progress > 4 && slope.held && slope.locked && slope.drift < .1, id+' '+JSON.stringify(drive));
    }
    const rolling = await page.evaluate(() => {
      const g = window.__rover;
      g.teleport(-18,118,Math.PI/2);
      const resting = g.step(1);
      const reverse = g.step(.9,['KeyS']);
      g.setSpeed(3);
      const coast = g.step(.2);
      g.setSpeed(.2);
      const caught = g.step(.5);
      const turn = g.step(.8,['KeyA']);
      return {
        release: resting.autoHold && !reverse.autoHold && reverse.z > resting.z,
        coast: !coast.autoHold && coast.speed > 1,
        catch: caught.autoHold && caught.spinRate.every(v=>v===0),
        pivot: !turn.autoHold && Math.abs(turn.heading-caught.heading) > .1,
      };
    });
    assert.ok(rolling.release && rolling.coast && rolling.catch, id+' '+JSON.stringify(rolling));
    assert.equal(rolling.pivot, id==='abrams' || id==='amx', id+' pivot');
    assert.equal(drive.surface,'mud');
    assert.ok(drive.tracks.active > 0 && drive.tracks.active <= drive.tracks.capacity);
    if (id === 'k700') {
      const turn = await page.evaluate(() => {
        const g = window.__rover;
        g.teleport(-18,118,Math.PI/2);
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
    // Put one side of the vehicle over a boulder on the East Camp spur.
    const clearance = await page.evaluate(() => {
      const g = window.__rover;
      g.teleport(94,-116,0);
      g.step(1,['Space']);
      return g.step(5,['KeyW']).x;
    });
    assert.ok(clearance > 102.5, id+' stopped at the rock at x='+clearance);
    // Reproduce the head-on impact at North Lumbermill. Distances are from the
    // vehicle origin to the foremost bumper or muzzle in the neutral pose.
    const front = {rover:2.59, k700:3.96, amx:5.84, abrams:6.41}[id];
    const wall = await page.evaluate(() => {
      const g = window.__rover;
      g.teleport(-18,-141,Math.PI/2);
      g.step(.8,['Space','KeyU']);
      g.setSpeed(9);
      const end = g.step(3.5,['KeyW']);
      g.step(.6,['Space']);
      const back = g.step(2.7,['KeyS']);
      return { clearance:end.z-(-157+3.224), retreat:back.z-end.z };
    });
    assert.ok(wall.clearance > front-.15 && wall.clearance < front+.6 && wall.retreat > 1,
      id+' at North Lumbermill '+JSON.stringify(wall));
    // Clear the loading pad before the next vehicle drives the same line.
    await page.evaluate(() => __rover.reset());
    console.log(id,'hill starts, tracks, brake hold, rock crossing and mill approach passed');
  }
  const aiming = await page.evaluate(async () => {
    const g = window.__rover;
    await g.setVehicle('abrams');
    const turret = g.testScene.getObjectByName('M1 Abrams').getObjectByName('Turret');
    // With the barrel turned aside the nose can reach the wall. Recentring
    // must stop the gun at the wall without shifting the parked vehicle.
    g.teleport(-18,-142,Math.PI/2);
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
  assert.ok(aiming.z > -150.1 && aiming.z < -149.3 && aiming.angle > .7 && aiming.angle < 1.25 &&
    aiming.drift < .1 && aiming.clear, JSON.stringify(aiming));
  console.log('Abrams hull, turret stop and reverse clearance passed');
  const tree = await page.evaluate(async () => {
    const g = window.__rover;
    await g.setVehicle('rover');
    g.teleport(-18,67,Math.PI);
    const start = g.step(.9,['Space']);
    const rover = g.step(2.7,['KeyW']);
    g.reset(); // The Rover would otherwise be parked in front of the tree.
    await g.setVehicle('abrams');
    g.teleport(-18,67,Math.PI);
    g.step(.85,['Space']);
    g.setOrbit(-Math.PI/2,.37,10);
    g.step(.01,['Space']);
    const link = g.toggleWinch();
    const parked = g.step(.1);
    const pull = g.step(1/120,['KeyE']);
    if (!parked.autoHold || pull.autoHold || !pull.winchPull) throw Error('Winch did not release brake hold');
    let s = pull;
    for (let i=0; i<120 && s.forest.felled===start.forest.felled; i++) s=g.step(.04,['KeyW']);
    const end = g.step(1.65,['KeyW']);
    return {
      stopped: rover.x > -25 && rover.forest.felled === start.forest.felled,
      anchor: link.winchTree,
      released: !s.winch && s.forest.falling === 1,
      down: end.forest.falling === 0 && end.forest.felled === start.forest.felled+1,
      passed: end.x < -25 && !g.collideAt(-25,67,1.9).hit,
    };
  });
  assert.deepEqual(tree,{stopped:true, anchor:{x:-25,z:67}, released:true, down:true, passed:true});
  console.log('Standing tree stopped the Rover, then fell to the Abrams and released the winch');
  const run = await page.evaluate(async () => {
    const g = window.__rover;
    const action = document.getElementById('transfer');
    function park(x,z,yaw=Math.PI/2) {
      g.teleport(x,z,yaw);
      return g.step(1,['Space']);
    }
    function transfer(n=1) {
      while(n--) {
        if (action.hidden || action.disabled) throw Error('No transfer at '+g.getState().depot);
        action.click();
      }
      return g.getState();
    }
    function rack(id) {
      return g.testScene.getObjectByName('Fleet_'+id).getObjectByName('Payload').children.length;
    }
    function bog(low) {
      g.setLowRange(low);
      const start=park(-135,-111);
      const idle=g.step(2);
      if (!idle.autoHold || Math.hypot(idle.x-start.x,idle.z-start.z) > .01) throw Error('Drift in deep mud');
      const end=g.step(5,['KeyW']);
      return {distance:Math.hypot(end.x-start.x,end.z-start.z),stuck:end.stuck};
    }
    await g.setVehicle('rover');
    g.reset();
    const start=g.step(.6,['Space']);
    const empty=bog(false);
    g.reset();
    g.step(.6,['Space']);
    const loaded=transfer(4);
    const full=action.hidden && loaded.cargo.count===4 && rack('rover')===4;
    const heavy=bog(false), low=bog(true);
    g.setLowRange(false);
    park(-130,-129);
    const gas=transfer().stocks.gas;
    await g.setVehicle('amx');
    park(-137,-129);
    const fuel=transfer(3);
    park(-18,128,-Math.PI/2);
    await g.setVehicle('k700');
    const parked=rack('amx')===6 && rack('k700')===0;
    await g.setVehicle('amx');
    const wood=transfer().stocks.wood;
    await g.setVehicle('k700');
    park(-11,128,-Math.PI/2);
    const timber=transfer(3);
    const visible=rack('k700')===3 && rack('amx')===0 && rack('rover')===0;
    park(-18,-144);
    const delivered=transfer();
    await g.setVehicle('rover');
    park(-130,-129);
    transfer();
    g.reset();
    const refund=g.getState();
    return {east:start.depot,full,oilKg:loaded.mass-start.mass,empty,heavy,low,
      gas,gasKg:fuel.payload,parked,wood,woodKg:timber.payload,visible,
      mill:delivered.stocks.mill,cleared:delivered.payload===0 && rack('k700')===0,
      refund:refund.cargo.count===0 && refund.stocks.gas===2 && refund.depot==='oil'};
  });
  assert.equal(run.east,'oil');
  assert.ok(run.full && run.parked && run.visible && run.cleared && run.refund,JSON.stringify(run));
  assert.deepEqual([run.gas,run.wood,run.mill],[8,3,3]);
  assert.deepEqual([run.oilKg,run.gasKg,run.woodKg],[760,930,1560]);
  assert.ok(run.heavy.stuck && run.heavy.distance<2 && run.empty.distance>8 && run.low.distance>8,
    JSON.stringify(run));
  console.log('Oil, gas, lumber, rack meshes, parked loads, recovery and deep mud passed');
  const recovery = await page.evaluate(async () => {
    const g = window.__rover;
    const rover = g.testScene.getObjectByName('Fleet_rover');
    const cable = g.testScene.getObjectByName('WinchCable');
    g.reset();
    g.step(.6);
    for (let i=0;i<4;i++) document.getElementById('transfer').click();
    g.teleport(-135,-111,Math.PI/2);
    g.step(1,['Space']);
    const bogged = g.step(4,['KeyW']);
    await g.setVehicle('k700');
    g.teleport(-135,-131,-Math.PI/2);
    const start = g.step(1);
    const aim = Math.atan2(bogged.x-start.x, bogged.z-start.z);
    g.setCamYaw(aim);
    const link = g.toggleWinch();
    const attached = link.winchTruck==='rover' && !link.winchTree && cable.visible;
    g.setCamYaw(aim+1); // Changing the view must not retarget a live cable.
    const pull = g.step(3,['KeyE']);
    const moving = pull.winchPull && pull.autoHold && rover.position.z < bogged.z-1;
    g.step(1);
    const paused = rover.position.clone();
    const hold = g.step(1);
    const stayed = hold.winch && !hold.winchPull && paused.distanceTo(rover.position)<.01;
    const finish = g.step(14,['KeyE']);
    const clear = !finish.winch && !cable.visible && Math.hypot(finish.x-start.x,finish.z-start.z)<.05;
    await g.setVehicle('rover');
    const freed = g.step(1);
    return {
      stuck:bogged.stuck, attached, moving, stayed, clear,
      saved:freed.payload===760 && freed.cargo.count===4 && rover.getObjectByName('Payload').children.length===4,
      rescued:freed.autoHold && !freed.stuck && freed.z < bogged.z-8 && g.sampleSurface(freed.x,freed.z).id!=='mud',
    };
  });
  assert.ok(Object.values(recovery).every(Boolean), JSON.stringify(recovery));
  console.log('K-700 recovered a loaded Rover from deep mud, stopped, resumed and cleared the cable');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
}
