// Region boundaries in seconds, mono 24 kHz. See SOUND-CREDITS.md.
// AudioBufferSourceNode resamples each loop natively as revs and road speed change.
const REGIONS = {
  tractor: [0, 3], truck: [3, 7], combine: [7, 11], bus: [11, 14],
  idle: [14, 18], rev: [18, 22], fan: [22, 26], jet: [26, 30],
  steel: [30, 32], grit: [32, 37], wet: [37, 41],
};

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

function loop(ctx, buffer, out, name, pan, cutoff, offset = 0) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const [start, end] = REGIONS[name];
  source.loopStart = start;
  source.loopEnd = end;
  const level = ctx.createGain();
  level.gain.value = 0;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = cutoff;
  tone.Q.value = -2;
  const panner = ctx.createStereoPanner();
  panner.pan.value = pan;
  source.connect(tone).connect(level).connect(panner).connect(out);
  source.start(ctx.currentTime, start + offset * (end - start));
  let lastGain = -1, lastRate = -1;
  return {
    mix(volume, rate, lag = 0.045) {
      const now = ctx.currentTime;
      // Don't enqueue redundant automation at physics frequency.
      if (Math.abs(volume - lastGain) > 0.001 || (!volume && lastGain)) {
        level.gain.setTargetAtTime(volume, now, lag);
        lastGain = volume;
      }
      if (Math.abs(rate - lastRate) > 0.0015) {
        if (lastRate < 0) source.playbackRate.setValueAtTime(rate, now);
        else source.playbackRate.setTargetAtTime(rate, now, lag);
        lastRate = rate;
      }
    },
    stop() {
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
      source.stop(ctx.currentTime + 0.12);
    },
  };
}

export function createRoadAudio(ctx, out, buffer, id) {
  const voices = [];
  function voice(...args) {
    const part = loop(ctx, buffer, out, ...args);
    voices.push(part);
    return part;
  }
  // Keep the exhaust, mechanical detail and contact sounds spatially separate.
  const road = voice('grit', -0.36, 2650);
  const spray = voice('wet', 0.4, 4300);
  const air = voice('jet', 0.05, 820, 0.31);
  let motor;
  if (id === 'abrams') {
    const compressor = voice('fan', -0.16, 4200);
    const exhaust = voice('jet', 0.23, 2800);
    const left = voice('steel', -0.68, 3950);
    const right = voice('steel', 0.68, 3600, 0.43);
    motor = (rpm, revs, load, speed, state) => {
      // The turbine keeps spooling through a shift. Track motion follows each
      // side independently, including a pivot with no forward motion.
      const spool = 0.62 * revs + 0.38 * load;
      compressor.mix(0.37 + 0.30 * spool, 0.78 + 0.77 * spool, 0.34);
      exhaust.mix(0.092 + 0.36 * spool, 0.68 + 0.35 * spool, 0.22);
      const l = state.leftTrack ?? speed, r = state.rightTrack ?? speed;
      left.mix(0.27 * clamp(l / 1.2) + 0.07 * clamp(l / 12), 0.64 + 0.049 * l);
      right.mix(0.27 * clamp(r / 1.2) + 0.07 * clamp(r / 12), 0.62 + 0.052 * r);
    };
  } else if (id === 'k700') {
    const chug = voice('tractor', -0.12, 2140);
    const exhaust = voice('truck', 0.13, 3100);
    const valves = voice('combine', -0.23, 3350);
    motor = (rpm, revs, load) => {
      chug.mix(0.53 * (1 - 0.54 * revs) + 0.14 * load, clamp(rpm / 748, 0.72, 1.76));
      exhaust.mix(0.23 + 0.42 * load + 0.12 * revs, clamp(rpm / 900, 0.66, 1.84));
      valves.mix(0.055 + 0.28 * load + 0.09 * revs, clamp(rpm / 1010, 0.65, 1.68));
    };
  } else if (id === 'racer') {
    const idle = voice('idle', -0.17, 1950);
    const growl = voice('rev', 0.14, 4450);
    motor = (rpm, revs, load) => {
      idle.mix(0.47 * (1 - clamp(revs * 2.6)) + 0.065, clamp(rpm / 1100, 0.7, 1.95), 0.022);
      growl.mix(0.14 + 0.46 * load + 0.25 * revs, clamp(rpm / 3050, 0.57, 2.75), 0.022);
    };
  } else {
    const scout = id === 'amx';
    const diesel = voice(scout ? 'combine' : 'truck', -0.23, scout ? 2100 : 2950);
    const pull = voice('bus', 0.14, scout ? 3200 : 2250);
    const intake = voice(scout ? 'truck' : 'combine', 0.26, 3200);
    motor = (rpm, revs, load) => {
      diesel.mix((scout ? 0.38 : 0.5) * (1 - 0.65 * revs), clamp(rpm / (scout ? 1320 : 1180), 0.57, 1.89));
      pull.mix(0.1 + 0.31 * revs + 0.31 * load, clamp(rpm / (scout ? 1740 : 2030), 0.52, 1.75));
      intake.mix((scout ? 0.32 : 0.08) + 0.26 * load, clamp(rpm / (scout ? 1160 : 1620), 0.64, 1.83));
    };
  }

  return {
    update(state, drive, profile) {
      const speed = state.airborne ? 0 : Math.max(0, state.speed || 0);
      const roll = clamp(Math.sqrt(speed / 13));
      const churn = state.airborne ? 0 : clamp((state.wheelSpeed || 0) / 9);
      const water = state.surface === 'water', mud = state.surface === 'mud';
      const loose = state.surface !== 'asphalt' && state.surface !== 'road';
      const revs = clamp((drive.rpm - profile.idle) / (profile.redline - profile.idle));
      const load = drive.load * (1 - (id === 'racer' ? 0.57 : 0.29) * drive.shift / profile.shiftTime);
      motor(drive.rpm, revs, load, speed, state);
      const rumble = loose ? (mud || water ? 0.13 : 0.24) : 0.036;
      road.mix(roll * rumble, 0.56 + 0.056 * speed);
      spray.mix((water ? 0.31 : mud ? 0.195 : state.surface === 'light-mud' ? 0.09 : 0)
        * Math.max(roll, churn), 0.57 + 0.052 * speed, 0.085);
      air.mix(0.205 * clamp(speed / 23) ** 1.5, 0.69 + 0.027 * speed, 0.14);
    },
    stop() { for (const part of voices) part.stop(); },
  };
}
