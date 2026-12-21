const WORKLET_NAME = 'combustion-engine';

const BANKS = {
  rover: {
    idle: 650,
    redline: 3200,
    gears: [3.55, 2.18, 1.48, 1.08, 0.84],
    finalDrive: 10.4,
    wheelRadius: 0.55,
    upshiftRpm: 2780,
    downshiftRpm: 1120,
    revRate: 1380,
    fallRate: 980,
    shiftTime: 0.26,
    launchSlip: 0.42,
    gain: 1,
  },
  racer: {
    idle: 950,
    redline: 8500,
    gears: [4.15, 2.72, 1.96, 1.48, 1.16, 0.838],
    finalDrive: 17.6,
    wheelRadius: 0.41,
    upshiftRpm: 8150,
    downshiftRpm: 3400,
    revRate: 13800,
    fallRate: 9200,
    shiftTime: 0.085,
    launchSlip: 0.78,
    gain: 1,
  },
  k700: {
    idle: 600,
    redline: 1900,
    gears: [5.10, 3.25, 2.18, 1.52, 1.12, 0.86],
    finalDrive: 16.8,
    wheelRadius: 0.85,
    upshiftRpm: 1680,
    downshiftRpm: 820,
    revRate: 640,
    fallRate: 460,
    shiftTime: 0.34,
    launchSlip: 0.26,
    gain: 1,
  },
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function workletUrl() {
  return new URL('./engine-worklet.js', import.meta.url);
}

export function createEngineAudio() {
  let ctx = null;
  let master = null;
  let node = null;
  let unlocked = false;
  let muted = false;
  let loading = null;
  let loadError = null;
  let workletReady = false;
  let workletSource = null;
  let activeVehicle = 'rover';
  let lastShift = 0;

  const drive = {
    rpm: BANKS.rover.idle,
    gear: 1,
    shift: 0,
    vehicle: 'rover',
    load: 0,
    throttle: 0,
    limiter: 0,
  };

  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Web Audio API unavailable');
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    return ctx;
  }

  async function addWorkletModule(context) {
    const url = workletUrl();
    try {
      await context.audioWorklet.addModule(url);
      workletSource = 'module';
      return;
    } catch (err) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch engine worklet: ${res.status}`);
      const source = await res.text();
      const blob = new Blob([source], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      try {
        await context.audioWorklet.addModule(blobUrl);
        workletSource = 'blob';
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
      if (workletSource !== 'blob') throw err;
    }
  }

  function makeNode() {
    if (node || !ctx || !workletReady) return node;
    node = new AudioWorkletNode(ctx, WORKLET_NAME, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: {
        rpm: BANKS[activeVehicle].idle,
        load: 0,
        throttle: 0,
      },
    });
    node.port.postMessage({ type: 'vehicle', id: activeVehicle });
    node.connect(master);
    return node;
  }

  async function load() {
    if (workletReady && node) return;
    if (loading) return loading;
    loading = (async () => {
      const context = ensureContext();
      if (!context.audioWorklet) throw new Error('AudioWorklet unavailable');
      await addWorkletModule(context);
      workletReady = true;
      makeNode();
      loadError = null;
    })().catch((err) => {
      loadError = String(err && err.message || err);
      loading = null;
      throw err;
    });
    return loading;
  }

  async function unlock() {
    try {
      ensureContext();
      if (ctx.state === 'suspended') await ctx.resume();
      await load();
      makeNode();
      unlocked = ctx.state === 'running';
      if (unlocked && master) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
      }
      return unlocked;
    } catch (err) {
      loadError = String(err && err.message || err);
      console.error(err);
      return false;
    }
  }

  function setMuted(next) {
    muted = !!next;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.025);
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function setVehicle(id) {
    if (id !== 'rover' && id !== 'racer' && id !== 'k700') return;
    if (id === activeVehicle) return;
    activeVehicle = id;
    drive.vehicle = id;
    drive.rpm = BANKS[id].idle;
    drive.gear = 1;
    drive.shift = 0;
    drive.load = 0;
    drive.throttle = 0;
    drive.limiter = 0;
    if (node) {
      node.port.postMessage({ type: 'vehicle', id });
      const now = ctx.currentTime;
      node.parameters.get('rpm').setTargetAtTime(drive.rpm, now, 0.04);
      node.parameters.get('load').setTargetAtTime(0, now, 0.04);
      node.parameters.get('throttle').setTargetAtTime(0, now, 0.04);
    }
  }

  function gearRpm(profile, wheelSpeed, gear, lowRange) {
    const radius = profile.wheelRadius;
    const wheelRpm = (Math.max(0, wheelSpeed) / (Math.PI * 2 * radius)) * 60;
    const ratio = profile.gears[gear - 1] * profile.finalDrive * (lowRange ? 1.38 : 1);
    return wheelRpm * ratio;
  }

  function updateDrivetrain(dt, state) {
    const profile = BANKS[activeVehicle];
    const throttle = clamp(state.throttle || 0, -1, 1);
    const throttleAbs = Math.abs(throttle);
    const speed = Math.max(0, state.speed || 0);
    const wheelSpeed = Math.max(speed, state.wheelSpeed || 0);
    const slip = clamp(state.slip || 0, 0, 1);
    const airborne = !!state.airborne;
    const load = clamp(
      throttleAbs * 0.58
        + slip * 0.28
        + clamp(state.grade || 0, 0, 0.4) * 0.7,
      0,
      1,
    );

    if (drive.shift > 0) drive.shift = Math.max(0, drive.shift - dt);

    const matched = Math.max(profile.idle, gearRpm(profile, wheelSpeed, drive.gear, !!state.lowRange));
    const launchSpan = activeVehicle === 'racer' ? 8 : activeVehicle === 'k700' ? 3.6 : 5;
    const launch = throttleAbs * profile.launchSlip * (1 - clamp(speed / launchSpan, 0, 1));
    let target = lerp(profile.idle, matched, clamp(speed / 1.1 + wheelSpeed / 1.4, 0, 1));
    target = Math.max(target, profile.idle + (profile.redline - profile.idle) * launch);
    const loadRpm = activeVehicle === 'racer' ? 420 : activeVehicle === 'k700' ? 180 : 260;
    target += load * loadRpm * throttleAbs;
    if (throttle < -0.05 && speed > 0.6) target = Math.max(profile.idle, matched * 0.92);
    if (drive.shift > 0) target *= activeVehicle === 'racer' ? 0.78 : activeVehicle === 'k700' ? 0.90 : 0.86;
    target = clamp(target, profile.idle, profile.redline);

    if (speed < 0.35 && wheelSpeed < 0.55 && throttleAbs < 0.05) {
      target = profile.idle;
    }

    const rising = target > drive.rpm;
    const rate = rising
      ? profile.revRate
      : profile.fallRate * (throttleAbs < 0.05 ? 1.45 : 1);
    const maxDelta = rate * dt;
    if (drive.rpm < target) drive.rpm = Math.min(target, drive.rpm + maxDelta);
    else drive.rpm = Math.max(target, drive.rpm - maxDelta);

    const topGear = profile.gears.length;
    let shiftedUp = false;
    if (drive.shift <= 0 && throttleAbs > 0.2 && drive.gear < topGear && drive.rpm >= profile.upshiftRpm && speed > 1.4) {
      drive.gear += 1;
      drive.shift = profile.shiftTime;
      drive.rpm = Math.max(profile.idle, drive.rpm * (activeVehicle === 'racer' ? 0.72 : activeVehicle === 'k700' ? 0.84 : 0.78));
      shiftedUp = true;
    } else if (drive.shift <= 0 && drive.gear > 1 && (drive.rpm <= profile.downshiftRpm || speed < 1.1 || (throttleAbs < 0.05 && speed < 2.4 && drive.rpm < profile.downshiftRpm * 1.15))) {
      drive.gear -= 1;
      drive.shift = profile.shiftTime * 0.7;
    }

    const inTopGear = drive.gear >= profile.gears.length;
    const holdingTop = inTopGear && !airborne && slip < 0.42 && speed > 8;
    if (holdingTop) {
      const cruiseCap = profile.redline * 0.968;
      if (drive.rpm > cruiseCap) drive.rpm = cruiseCap;
      drive.limiter = 0;
    } else if (drive.rpm >= profile.redline * 0.992 && throttleAbs > 0.4) {
      drive.limiter = 1;
      drive.rpm = profile.redline - 70 * Math.abs(Math.sin(performance.now() * 0.028));
    } else {
      drive.limiter = 0;
    }

    drive.rpm = clamp(drive.rpm, profile.idle * 0.96, profile.redline);
    drive.load = load;
    drive.throttle = throttleAbs;
    return { load, throttleAbs, shiftedUp };
  }

  function applyEngine(mix) {
    if (!node || !ctx) return;
    const now = ctx.currentTime;
    node.parameters.get('rpm').setTargetAtTime(drive.rpm, now, 0.028);
    node.parameters.get('load').setTargetAtTime(mix.load, now, 0.04);
    node.parameters.get('throttle').setTargetAtTime(mix.throttleAbs, now, 0.03);
    if (mix.shiftedUp && now - lastShift > 0.05) {
      node.port.postMessage({ type: 'shift', load: mix.load });
      lastShift = now;
    }
  }

  function update(dt, state = {}) {
    if (!unlocked || !ctx || ctx.state !== 'running') return;
    const mix = updateDrivetrain(Math.max(0.001, dt), state);
    applyEngine(mix);
  }

  function getState() {
    return {
      unlocked,
      muted,
      contextState: ctx ? ctx.state : 'none',
      vehicle: activeVehicle,
      rpm: drive.rpm,
      gear: drive.gear,
      shift: drive.shift,
      load: drive.load,
      throttle: drive.throttle,
      limiter: drive.limiter,
      loadError,
      worklet: true,
      workletReady,
      workletSource,
      synth: 'combustion-firing-order',
      banks: {
        rover: { running: !!(unlocked && node && activeVehicle === 'rover'), gain: activeVehicle === 'rover' ? 1 : 0 },
        racer: { running: !!(unlocked && node && activeVehicle === 'racer'), gain: activeVehicle === 'racer' ? 1 : 0 },
        k700: { running: !!(unlocked && node && activeVehicle === 'k700'), gain: activeVehicle === 'k700' ? 1 : 0 },
      },
    };
  }

  return {
    unlock,
    load,
    setMuted,
    toggleMute,
    setVehicle,
    update,
    getState,
    isMuted: () => muted,
    isUnlocked: () => unlocked,
  };
}
