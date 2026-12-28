import { createRoadAudio } from './road-audio.js';

const WORKLET_NAME = 'combustion-engine';

// Road speeds in km/h at rated rpm. The automatic box skips intermediate
// ratios on the K-700, with separate working and reverse ranges.
const BANKS = {
  abrams: {
    idle: 870, redline: 3100, rated: 2830, speeds: [17, 32, 51, 72], reverse: [18, 40],
    low: [9, 15, 23.76], revRate: 1170, fallRate: 920, shiftTime: .22, launch: .48,
  },
  amx: {
    idle: 675, redline: 2780, rated: 2600, speeds: [16, 33, 56, 85],
    low: [7, 14, 22, 32.76], revRate: 1650, fallRate: 1430, shiftTime: .24, launch: .41,
  },
  rover: {
    idle: 650, redline: 3200, rated: 2970, speeds: [11, 19, 28, 41, 57.6], reverse: [10, 22.3],
    low: [5, 9, 15, 20, 25.9], revRate: 2350, fallRate: 1850, shiftTime: .25, launch: .40,
  },
  racer: {
    idle: 950, redline: 8500, rated: 8150, speeds: [21, 32, 45, 58, 72, 86.4], reverse: [28.8],
    low: [10, 16, 24, 32.4], revRate: 13800, fallRate: 9700, shiftTime: .105, launch: .54,
  },
  k700: {
    idle: 600, redline: 1900, rated: 1700, speeds: [5.2, 8.3, 11.3, 16.4, 21.9, 26.4, 31.7],
    low: [2.9, 4.3, 6.9, 10], reverse: [5.1, 9.1, 16.3, 19.8, 23.9, 28.7],
    reverseLow: [5.1, 6.2, 7.5, 9.1], revRate: 780, fallRate: 905, shiftTime: .27, launch: .41,
  },
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function workletUrl() {
  return new URL('./engine-worklet.js?v=armor2', import.meta.url);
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
  let mixBus, pulseGain, exhaustFilter, recording, voices, sampleError;
  let lastMixTime = -1;

  const drive = {
    rpm: BANKS.rover.idle,
    gear: 1,
    shift: 0,
    vehicle: 'rover',
    load: 0,
    throttle: 0,
    limiter: 0,
    airTime: 0,
  };

  function ensureContext() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Web Audio API unavailable');
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    mixBus = ctx.createDynamicsCompressor();
    mixBus.threshold.value = -11;
    mixBus.knee.value = 8;
    mixBus.ratio.value = 5;
    mixBus.attack.value = 0.006;
    mixBus.release.value = 0.18;
    mixBus.connect(master);
    // Keep the engine's cylinder pulses under the mechanical layers.
    pulseGain = ctx.createGain();
    pulseGain.gain.value = 0.36;
    exhaustFilter = ctx.createBiquadFilter();
    exhaustFilter.type = 'lowpass';
    exhaustFilter.frequency.value = 1700;
    exhaustFilter.Q.value = -2;
    exhaustFilter.connect(pulseGain).connect(mixBus);
    loadRecording().catch(err => { sampleError = String(err); });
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

  function selectRecording() {
    if (!recording) return;
    voices?.stop();
    voices = createRoadAudio(ctx, mixBus, recording, activeVehicle);
    voices.update({}, drive, BANKS[activeVehicle]);
  }

  async function loadRecording() {
    const url = new URL('./drive-loops.flac', import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error('Driving audio HTTP ' + response.status);
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (buffer.duration < 40.99) throw new Error('Incomplete driving audio');
    recording = buffer;
    selectRecording();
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
    node.connect(exhaustFilter);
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
    if (!Object.hasOwn(BANKS, id)) return;
    if (id === activeVehicle) return;
    activeVehicle = id;
    drive.vehicle = id;
    drive.rpm = BANKS[id].idle;
    drive.gear = 1;
    drive.shift = 0;
    drive.load = 0;
    drive.throttle = 0;
    drive.limiter = 0;
    drive.airTime = 0;
    lastMixTime = -1;
    selectRecording();
    if (node) {
      node.port.postMessage({ type: 'vehicle', id });
      const now = ctx.currentTime;
      node.parameters.get('rpm').setTargetAtTime(drive.rpm, now, 0.04);
      node.parameters.get('load').setTargetAtTime(0, now, 0.04);
      node.parameters.get('throttle').setTargetAtTime(0, now, 0.04);
    }
  }

  function updateDrivetrain(dt, state) {
    const profile = BANKS[activeVehicle];
    const throttle = state.braking ? 0 : clamp(state.throttle || 0, -1, 1);
    const reverse = throttle < 0 || (state.reverse && !throttle);
    const ratios = state.lowRange ? ((reverse && profile.reverseLow) || profile.low)
      : ((reverse && profile.reverse) || profile.speeds);
    const speed = Math.max(0, state.speed || 0);
    const wheel = Math.max(0, state.wheelSpeed || 0);
    const slip = state.airborne ? 0 : clamp((wheel - speed) / Math.max(3, wheel), 0, 1);
    const pivot = speed < 1 && wheel > 0.35 && (activeVehicle === 'amx' || activeVehicle === 'abrams');
    const throttleAbs = Math.max(Math.abs(throttle), pivot ? 0.35 : 0);
    const bog = state.surface === 'mud' || state.surface === 'water';
    const resistance = (bog ? .21 : 0) + clamp(state.grade || 0, -.14, .26) * 1.12;
    const load = clamp(throttleAbs * (0.73 + resistance + 0.17 * slip), 0, 1);
    // Shift off road speed. Spinning wheels raise engine revs without
    // cycling the transmission all the way to top gear in a bog.
    const kmh = speed * 3.6;
    drive.shift = Math.max(0, drive.shift - dt);
    drive.gear = Math.min(drive.gear, ratios.length);
    let shiftedUp = false;
    if (!drive.shift && drive.gear < ratios.length && kmh >= ratios[drive.gear - 1] * 0.97) {
      drive.gear++;
      drive.shift = profile.shiftTime;
      shiftedUp = true;
    } else if (!drive.shift && drive.gear > 1 && kmh < ratios[drive.gear - 2] * 0.73) {
      drive.gear--;
      drive.shift = profile.shiftTime * 0.7;
    }
    if (speed < 0.35) drive.gear = 1;

    const matched = kmh / ratios[drive.gear - 1] * profile.rated;
    const span = profile.redline - profile.idle;
    const launch = profile.idle + span * throttleAbs * (profile.launch + 0.28 * slip);
    let target = Math.max(launch, matched + load * span * (0.025 + slip * 0.12));
    if (drive.shift) target *= 1 - 0.085 * drive.shift / profile.shiftTime;
    // Losing contact for a frame on a crest shouldn't hammer the limiter.
    drive.airTime = state.airborne ? drive.airTime + dt : 0;
    const freeRev = drive.airTime > 0.2 && throttleAbs > 0.5;
    if (freeRev) target += (profile.idle + throttleAbs * span - target)
      * clamp((drive.airTime - 0.2) / 0.55, 0, 1);
    target = clamp(target, profile.idle, profile.redline * (freeRev ? 1 : .968));
    // Driveline inertia damps small speed changes over uneven ground.
    const blend = 1 - Math.exp(-dt / (activeVehicle === 'racer' ? .085 : .12));
    drive.rpm += clamp((target - drive.rpm) * blend, -profile.fallRate * dt, profile.revRate * dt);
    drive.limiter = freeRev && drive.rpm >= profile.redline * 0.992 ? 1 : 0;
    drive.load = load;
    drive.throttle = throttleAbs;
    return { load, throttleAbs, shiftedUp };
  }

  function applyEngine(mix, state) {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!mix.shiftedUp && now - lastMixTime < 1 / 180) return;
    lastMixTime = now;
    const race = activeVehicle === 'racer', turbine = activeVehicle === 'abrams';
    const pulse = voices ? (turbine ? 0.04 : race ? 0.29 : 0.14) : 0.47;
    pulseGain.gain.setTargetAtTime(pulse * (0.52 + mix.load * 0.55), now, 0.052);
    exhaustFilter.frequency.setTargetAtTime(race ? 950 + 2600 * mix.load : 360 + 410 * mix.load, now, 0.07);
    voices?.update(state, drive, BANKS[activeVehicle]);
    if (!node) return;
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
    applyEngine(mix, state);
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
      samplesReady: !!voices,
      sampleError,
      workletSource,
      synth: activeVehicle === 'abrams' ? 'turbine' : 'combustion-firing-order',
      banks: {
        abrams: { running: !!(unlocked && node && activeVehicle === 'abrams'), gain: activeVehicle === 'abrams' ? 1 : 0 },
        amx: { running: !!(unlocked && node && activeVehicle === 'amx'), gain: activeVehicle === 'amx' ? 1 : 0 },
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
