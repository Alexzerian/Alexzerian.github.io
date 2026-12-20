const LOOP_SECONDS = 4.5;
const AUDIO_ROOT = './assets/audio/';

const BANKS = {
  rover: {
    files: { idle: 'mec_idle.mp3', mid: 'mec_mid.mp3', high: 'mec_high.mp3' },
    idle: 700,
    redline: 2800,
    recorded: { idle: 700, mid: 1700, high: 2600 },
    cross: [[900, 1300], [1900, 2300]],
    rateMode: 'gentle',
    rateMin: 0.85,
    rateMax: 1.25,
    gears: [3.55, 2.18, 1.48, 1.08, 0.84],
    finalDrive: 10.4,
    wheelRadius: 0.55,
    upshiftRpm: 2420,
    downshiftRpm: 1180,
    revRate: 1450,
    fallRate: 1050,
    shiftTime: 0.26,
    launchSlip: 0.42,
    filterIdle: 680,
    filterOpen: 4300,
    gain: 0.72,
  },
  racer: {
    files: { idle: 'lfa_idle.mp3', mid: 'lfa_mid.mp3', high: 'lfa_high.mp3' },
    idle: 940,
    redline: 9000,
    recorded: { idle: 940, mid: 2800, high: 8450 },
    cross: [[1800, 2800], [5500, 6800]],
    rateMode: 'rpm',
    rateMin: 0.70,
    rateMax: 2.55,
    gears: [4.15, 2.72, 1.96, 1.48, 1.16, 0.93],
    finalDrive: 17.6,
    wheelRadius: 0.41,
    upshiftRpm: 8450,
    downshiftRpm: 3400,
    revRate: 13800,
    fallRate: 9200,
    shiftTime: 0.085,
    launchSlip: 0.78,
    filterIdle: 1600,
    filterOpen: 12500,
    gain: 0.64,
  },
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function equalPower(t) {
  const x = clamp(t, 0, 1);
  return [Math.cos(x * Math.PI * 0.5), Math.sin(x * Math.PI * 0.5)];
}

function chooseLoop(buffer) {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const n = data.length;
  const expected = Math.round(LOOP_SECONDS * sr);
  let baseStart = 0;
  let baseEnd = n;
  if (n > expected + Math.round(0.008 * sr)) {
    const pad = n - expected;
    baseStart = Math.min(pad, Math.round(0.026 * sr));
    baseEnd = Math.min(n, baseStart + expected);
  }

  const wrapJump = (start, end) => Math.abs(data[start] - data[end - 1]);
  const fullJump = wrapJump(baseStart, baseEnd);
  let meanStep = 0;
  const span = Math.max(1, baseEnd - baseStart - 1);
  for (let i = baseStart + 1; i < baseEnd; i++) meanStep += Math.abs(data[i] - data[i - 1]);
  meanStep /= span;

  let best = { start: baseStart, end: baseEnd, jump: fullJump, score: fullJump };
  if (fullJump > meanStep * 1.35) {
    const maxTrim = Math.round(0.04 * sr);
    const step = 16;
    for (let s = baseStart; s <= baseStart + maxTrim && s + sr < baseEnd; s += step) {
      for (let e = baseEnd; e >= baseEnd - maxTrim && e > s + Math.round(sr * 4.2); e -= step) {
        const jump = wrapJump(s, e);
        const slope = Math.abs((data[s + 1] - data[s]) - (data[e - 1] - data[e - 2]));
        const score = jump * 2.2 + slope;
        if (score < best.score) best = { start: s, end: e, jump, score };
      }
    }
  }

  return {
    loopStart: best.start / sr,
    loopEnd: best.end / sr,
    jump: best.jump,
    duration: buffer.duration,
  };
}

function layerWeights(rpm, cross) {
  const idleOut = smoothstep(cross[0][0], cross[0][1], rpm);
  const highIn = smoothstep(cross[1][0], cross[1][1], rpm);
  const idle = 1 - idleOut;
  const high = highIn;
  const mid = Math.max(0, 1 - idle - high);
  const sum = idle + mid + high || 1;
  return { idle: idle / sum, mid: mid / sum, high: high / sum };
}

function playbackRateFor(profile, layer, rpm) {
  const recorded = profile.recorded[layer];
  const raw = rpm / recorded;
  if (profile.rateMode === 'gentle') {
    const center = profile.recorded[layer];
    const gentle = 1 + clamp((rpm - center) / center, -0.18, 0.22);
    return clamp(gentle, profile.rateMin, profile.rateMax);
  }
  return clamp(raw, profile.rateMin, profile.rateMax);
}

export function createEngineAudio() {
  let ctx = null;
  let master = null;
  let unlocked = false;
  let muted = false;
  let loading = null;
  let loadError = null;
  let activeVehicle = 'rover';
  let switchFrom = null;
  let switchT = 1;
  const banks = {};
  const fetches = {};

  const drive = {
    rpm: BANKS.rover.idle,
    gear: 1,
    shift: 0,
    vehicle: 'rover',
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

  async function fetchBank(id) {
    const profile = BANKS[id];
    const decoded = {};
    const loops = {};
    await Promise.all(Object.entries(profile.files).map(async ([layer, file]) => {
      const url = AUDIO_ROOT + file;
      const res = await fetch(url);
      fetches[file] = { url, status: res.status, ok: res.ok };
      if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
      const raw = await res.arrayBuffer();
      const buffer = await ctx.decodeAudioData(raw.slice(0));
      decoded[layer] = buffer;
      loops[layer] = chooseLoop(buffer);
    }));
    return { decoded, loops };
  }

  function makeBank(id, decoded, loops) {
    const profile = BANKS[id];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = profile.filterIdle;
    filter.Q.value = 0.72;
    const bankGain = ctx.createGain();
    bankGain.gain.value = 0;
    filter.connect(bankGain);
    bankGain.connect(master);
    const layers = {};
    for (const layer of ['idle', 'mid', 'high']) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(filter);
      layers[layer] = { gain, source: null, buffer: decoded[layer], loop: loops[layer] };
    }
    return { id, profile, filter, bankGain, layers, running: false };
  }

  function startLayer(bank, layer) {
    const slot = bank.layers[layer];
    if (slot.source) {
      try { slot.source.stop(); } catch (_) { /* already stopped */ }
      try { slot.source.disconnect(); } catch (_) { /* ignore */ }
      slot.source = null;
    }
    const src = ctx.createBufferSource();
    src.buffer = slot.buffer;
    src.loop = true;
    src.loopStart = slot.loop.loopStart;
    src.loopEnd = slot.loop.loopEnd;
    src.playbackRate.value = 1;
    src.connect(slot.gain);
    src.start(0, slot.loop.loopStart);
    slot.source = src;
  }

  function startBank(bank) {
    if (!bank || bank.running) return;
    for (const layer of ['idle', 'mid', 'high']) startLayer(bank, layer);
    bank.running = true;
  }

  function stopBank(bank) {
    if (!bank) return;
    for (const layer of ['idle', 'mid', 'high']) {
      const slot = bank.layers[layer];
      if (!slot.source) continue;
      try { slot.source.stop(); } catch (_) { /* ignore */ }
      try { slot.source.disconnect(); } catch (_) { /* ignore */ }
      slot.source = null;
      slot.gain.gain.value = 0;
    }
    bank.bankGain.gain.value = 0;
    bank.running = false;
  }

  async function load() {
    if (banks.rover && banks.racer) return;
    if (loading) return loading;
    loading = (async () => {
      ensureContext();
      const [rover, racer] = await Promise.all([fetchBank('rover'), fetchBank('racer')]);
      banks.rover = makeBank('rover', rover.decoded, rover.loops);
      banks.racer = makeBank('racer', racer.decoded, racer.loops);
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
      unlocked = ctx.state === 'running';
      if (unlocked) {
        startBank(banks[activeVehicle]);
        applyBankMix(0);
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
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02);
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function setVehicle(id) {
    if (id !== 'rover' && id !== 'racer') return;
    if (id === activeVehicle) return;
    switchFrom = activeVehicle;
    activeVehicle = id;
    drive.vehicle = id;
    drive.rpm = BANKS[id].idle;
    drive.gear = 1;
    drive.shift = 0;
    switchT = 0;
    if (unlocked && banks[id]) startBank(banks[id]);
  }

  function applyBankMix(dt) {
    if (!banks.rover || !banks.racer) return;
    if (switchT < 1) switchT = Math.min(1, switchT + dt / 0.22);
    const fade = switchT;
    for (const id of ['rover', 'racer']) {
      const bank = banks[id];
      let target = 0;
      if (id === activeVehicle) target = fade;
      else if (id === switchFrom) target = 1 - fade;
      bank.bankGain.gain.setTargetAtTime(target, ctx.currentTime, 0.03);
    }
    if (switchT >= 1 && switchFrom && banks[switchFrom] && switchFrom !== activeVehicle) {
      stopBank(banks[switchFrom]);
      switchFrom = null;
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
    const surface = state.surface || 'dirt';
    const slip = clamp(state.slip || 0, 0, 1);
    const load = clamp(
      throttleAbs * 0.45
        + slip * 0.35
        + (surface === 'mud' ? 0.38 : 0)
        + (surface === 'snow' ? 0.22 : 0)
        + (surface === 'water' ? 0.28 : 0)
        + clamp(state.grade || 0, 0, 0.4),
      0,
      1,
    );

    if (drive.shift > 0) drive.shift = Math.max(0, drive.shift - dt);

    const matched = Math.max(profile.idle, gearRpm(profile, wheelSpeed, drive.gear, !!state.lowRange));
    const launch = throttleAbs * profile.launchSlip * (1 - clamp(speed / (activeVehicle === 'racer' ? 8 : 5), 0, 1));
    let target = lerp(profile.idle, matched, clamp(speed / 1.1 + wheelSpeed / 1.4, 0, 1));
    target = Math.max(target, profile.idle + (profile.redline - profile.idle) * launch);
    target += load * (activeVehicle === 'rover' ? 280 : 420) * throttleAbs;
    if (throttle < -0.05 && speed > 0.6) target = Math.max(profile.idle, matched * 0.92);
    if (drive.shift > 0) target *= activeVehicle === 'racer' ? 0.78 : 0.86;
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
    if (drive.shift <= 0 && throttleAbs > 0.2 && drive.gear < topGear && drive.rpm >= profile.upshiftRpm && speed > 1.4) {
      drive.gear += 1;
      drive.shift = profile.shiftTime;
      drive.rpm = Math.max(profile.idle, drive.rpm * (activeVehicle === 'racer' ? 0.72 : 0.78));
    } else if (drive.shift <= 0 && drive.gear > 1 && (drive.rpm <= profile.downshiftRpm || speed < 1.1 || (throttleAbs < 0.05 && speed < 2.4 && drive.rpm < profile.downshiftRpm * 1.15))) {
      drive.gear -= 1;
      drive.shift = profile.shiftTime * 0.7;
    }

    drive.rpm = clamp(drive.rpm, profile.idle * 0.96, profile.redline);
    return { load, throttleAbs };
  }

  function applyEngine(dt, mix) {
    const bank = banks[activeVehicle];
    if (!bank || !bank.running) return;
    const profile = bank.profile;
    const weights = layerWeights(drive.rpm, profile.cross);
    const now = ctx.currentTime;
    for (const layer of ['idle', 'mid', 'high']) {
      const slot = bank.layers[layer];
      const g = weights[layer] * profile.gain * (0.78 + mix.throttleAbs * 0.28 + mix.load * 0.08);
      slot.gain.gain.setTargetAtTime(g, now, 0.035);
      if (slot.source) {
        const rate = playbackRateFor(profile, layer, drive.rpm);
        slot.source.playbackRate.setTargetAtTime(rate, now, 0.04);
      }
    }
    const open = profile.filterIdle + (profile.filterOpen - profile.filterIdle) * clamp(mix.throttleAbs * 0.72 + mix.load * 0.28 + (drive.rpm - profile.idle) / (profile.redline - profile.idle) * 0.35, 0, 1);
    bank.filter.frequency.setTargetAtTime(open, now, 0.05);
    applyBankMix(dt);
  }

  function update(dt, state = {}) {
    if (!unlocked || !ctx || ctx.state !== 'running') return;
    const mix = updateDrivetrain(Math.max(0.001, dt), state);
    applyEngine(dt, mix);
  }

  function layerMixState(bank) {
    const layers = {};
    for (const layer of ['idle', 'mid', 'high']) {
      const slot = bank && bank.layers[layer];
      layers[layer] = {
        gain: slot ? slot.gain.gain.value : 0,
        playbackRate: slot && slot.source ? slot.source.playbackRate.value : 0,
      };
    }
    return layers;
  }

  function getState() {
    const loops = {};
    for (const id of Object.keys(banks)) {
      loops[id] = {};
      for (const layer of ['idle', 'mid', 'high']) {
        const loop = banks[id].layers[layer].loop;
        loops[id][layer] = {
          loopStart: loop.loopStart,
          loopEnd: loop.loopEnd,
          jump: loop.jump,
          duration: loop.duration,
          playing: !!banks[id].layers[layer].source,
        };
      }
    }
    const layers = layerMixState(banks[activeVehicle]);
    return {
      unlocked,
      muted,
      contextState: ctx ? ctx.state : 'none',
      vehicle: activeVehicle,
      rpm: drive.rpm,
      gear: drive.gear,
      shift: drive.shift,
      playbackRate: {
        idle: layers.idle.playbackRate,
        mid: layers.mid.playbackRate,
        high: layers.high.playbackRate,
      },
      gains: {
        idle: layers.idle.gain,
        mid: layers.mid.gain,
        high: layers.high.gain,
      },
      layers,
      loadError,
      fetches: { ...fetches },
      banks: {
        rover: banks.rover ? { running: banks.rover.running, gain: banks.rover.bankGain.gain.value } : null,
        racer: banks.racer ? { running: banks.racer.running, gain: banks.racer.bankGain.gain.value } : null,
      },
      loops,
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
