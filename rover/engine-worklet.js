'use strict';

const TWO_PI = Math.PI * 2;
const FOUR_PI = Math.PI * 4;
const DEG = Math.PI / 180;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-9, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function flush(v) {
  return v < 1e-20 && v > -1e-20 ? 0 : v;
}

function fastTanh(x) {
  if (x > 3) return 1;
  if (x < -3) return -1;
  const x2 = x * x;
  return x * (27 + x2) / (27 + 9 * x2);
}

function onePole(hz, sr) {
  return 1 - Math.exp(-TWO_PI * hz / sr);
}

function makeBandpass(freq, q, sr) {
  const w0 = TWO_PI * clamp(freq, 20, sr * 0.45) / sr;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.15, q));
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b1: 0,
    b2: -alpha / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makeHighpass(freq, q, sr) {
  const w0 = TWO_PI * clamp(freq, 10, sr * 0.45) / sr;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.15, q));
  const a0 = 1 + alpha;
  const b0 = (1 + cos) * 0.5;
  return {
    b0: b0 / a0,
    b1: -(1 + cos) / a0,
    b2: b0 / a0,
    a1: (-2 * cos) / a0,
    a2: (1 - alpha) / a0,
  };
}

class Biquad {
  constructor() {
    this.b0 = 1;
    this.b1 = 0;
    this.b2 = 0;
    this.a1 = 0;
    this.a2 = 0;
    this.z1 = 0;
    this.z2 = 0;
  }

  set(c) {
    this.b0 = c.b0;
    this.b1 = c.b1;
    this.b2 = c.b2;
    this.a1 = c.a1;
    this.a2 = c.a2;
  }

  reset() {
    this.z1 = 0;
    this.z2 = 0;
  }

  process(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = flush(this.b1 * x - this.a1 * y + this.z2);
    this.z2 = flush(this.b2 * x - this.a2 * y);
    return y;
  }
}

class Comb {
  constructor(maxLen) {
    this.buf = new Float32Array(maxLen);
    this.mask = maxLen - 1;
    this.i = 0;
    this.lp = 0;
  }

  reset() {
    this.buf.fill(0);
    this.i = 0;
    this.lp = 0;
  }

  process(x, delay, fb, damp) {
    const len = this.buf.length;
    let d = delay | 0;
    if (d < 1) d = 1;
    if (d >= len) d = len - 1;
    let r = this.i - d;
    if (r < 0) r += len;
    const y = this.buf[r];
    this.lp = flush(this.lp + damp * (y - this.lp));
    let out = x + fb * this.lp;
    if (out > 3.2) out = 3.2;
    else if (out < -3.2) out = -3.2;
    this.buf[this.i] = out;
    this.i = (this.i + 1) & this.mask;
    return out;
  }
}

class Delay {
  constructor(maxLen) {
    this.buf = new Float32Array(maxLen);
    this.mask = maxLen - 1;
    this.i = 0;
  }

  reset() {
    this.buf.fill(0);
    this.i = 0;
  }

  process(x, delay) {
    const len = this.buf.length;
    let d = delay | 0;
    if (d < 1) d = 1;
    if (d >= len) d = len - 1;
    this.buf[this.i] = x;
    let r = this.i - d;
    if (r < 0) r += len;
    const y = this.buf[r];
    this.i = (this.i + 1) & this.mask;
    return y;
  }
}

const PROFILES = {
  rover: {
    id: 'rover',
    cylinders: 6,
    idle: 650,
    redline: 3200,
    fireDeg: [0, 120, 240, 360, 480, 600],
    banks: [0, 1, 0, 1, 0, 1],
    bankDelayMs: 0.22,
    jitterDeg: 1.15,
    ampJitter: 0.07,
    attackMs: 0.72,
    decayIdleMs: 9.2,
    decayHighMs: 4.0,
    pulseGain: 1.18,
    noiseGain: 0.11,
    barkGain: 0.28,
    knockGain: 0.70,
    knockFreq: 1980,
    diesel: 1,
    turbo: 1,
    crackleRpm: 1750,
    pipes: [
      { ms: 5.6, fb: 0.58, damp: 0.22 },
      { ms: 8.3, fb: 0.51, damp: 0.30 },
      { ms: 12.8, fb: 0.40, damp: 0.38 },
    ],
    formants: [
      { f: 62, q: 3.6, gLoad: 1.28, gCoast: 1.10 },
      { f: 118, q: 4.1, gLoad: 1.12, gCoast: 1.00 },
      { f: 214, q: 3.8, gLoad: 0.78, gCoast: 0.70 },
      { f: 386, q: 3.2, gLoad: 0.44, gCoast: 0.38 },
      { f: 740, q: 2.6, gLoad: 0.20, gCoast: 0.12 },
      { f: 1280, q: 2.2, gLoad: 0.08, gCoast: 0.04 },
    ],
    intake: { f: 310, q: 1.35, g: 0.24 },
    body: { f: 88, q: 1.8, g: 0.52 },
    presence: { f: 1680, q: 1.5, g: 0.06 },
    coastLp: 1650,
    loadLp: 3800,
    outLp: 6200,
    noiseLp: 2800,
    satDrive: 1.62,
    master: 1.02,
    stereo: 0.18,
  },
  racer: {
    id: 'racer',
    cylinders: 10,
    idle: 950,
    redline: 8500,
    // Audi R8 5.2 FSI V10: firing order 1-6-5-10-2-7-3-8-4-9, odd-fire 54°/90°.
    fireDeg: [0, 54, 144, 198, 288, 342, 432, 486, 576, 630],
    banks: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
    bankDelayMs: 0.46,
    jitterDeg: 0.48,
    ampJitter: 0.038,
    attackMs: 0.36,
    decayIdleMs: 6.1,
    decayHighMs: 1.72,
    pulseGain: 1.12,
    noiseGain: 0.055,
    barkGain: 0.22,
    knockGain: 0.03,
    knockFreq: 2480,
    diesel: 0,
    turbo: 0,
    crackleRpm: 3200,
    pipes: [
      { ms: 3.15, fb: 0.54, damp: 0.16 },
      { ms: 4.70, fb: 0.49, damp: 0.20 },
      { ms: 6.85, fb: 0.42, damp: 0.26 },
    ],
    formants: [
      { f: 92, q: 3.8, gLoad: 1.18, gCoast: 0.96 },
      { f: 168, q: 3.6, gLoad: 1.08, gCoast: 0.90 },
      { f: 274, q: 3.5, gLoad: 0.92, gCoast: 0.74 },
      { f: 486, q: 3.4, gLoad: 0.78, gCoast: 0.58 },
      { f: 820, q: 3.2, gLoad: 0.70, gCoast: 0.42 },
      { f: 1380, q: 2.8, gLoad: 0.62, gCoast: 0.28 },
      { f: 2480, q: 2.5, gLoad: 0.40, gCoast: 0.12 },
      { f: 3920, q: 2.1, gLoad: 0.22, gCoast: 0.06 },
    ],
    intake: { f: 1120, q: 1.35, g: 0.46 },
    body: { f: 128, q: 1.9, g: 0.58 },
    presence: { f: 3180, q: 1.42, g: 0.28 },
    coastLp: 2400,
    loadLp: 7800,
    outLp: 9800,
    noiseLp: 4600,
    satDrive: 1.52,
    master: 0.70,
    stereo: 0.38,
  },
  k700: {
    id: 'k700',
    cylinders: 8,
    idle: 600,
    redline: 1900,
    // YaMZ-238NB 14.9L V8: firing order 1-5-4-2-6-3-7-8, even-fire 90°.
    fireDeg: [0, 90, 180, 270, 360, 450, 540, 630],
    banks: [0, 1, 0, 0, 1, 0, 1, 1],
    bankDelayMs: 0.28,
    jitterDeg: 1.35,
    ampJitter: 0.08,
    attackMs: 0.88,
    decayIdleMs: 11.4,
    decayHighMs: 5.2,
    pulseGain: 1.28,
    noiseGain: 0.13,
    barkGain: 0.32,
    knockGain: 0.82,
    knockFreq: 1680,
    diesel: 1,
    turbo: 1,
    crackleRpm: 1280,
    pipes: [
      { ms: 6.8, fb: 0.62, damp: 0.20 },
      { ms: 9.6, fb: 0.54, damp: 0.28 },
      { ms: 14.4, fb: 0.42, damp: 0.36 },
    ],
    formants: [
      { f: 48, q: 3.8, gLoad: 1.38, gCoast: 1.18 },
      { f: 92, q: 4.2, gLoad: 1.22, gCoast: 1.08 },
      { f: 168, q: 3.9, gLoad: 0.86, gCoast: 0.74 },
      { f: 292, q: 3.3, gLoad: 0.48, gCoast: 0.40 },
      { f: 540, q: 2.7, gLoad: 0.22, gCoast: 0.14 },
      { f: 980, q: 2.3, gLoad: 0.09, gCoast: 0.04 },
    ],
    intake: { f: 240, q: 1.28, g: 0.28 },
    body: { f: 64, q: 1.9, g: 0.62 },
    presence: { f: 1420, q: 1.45, g: 0.05 },
    coastLp: 1280,
    loadLp: 3100,
    outLp: 5200,
    noiseLp: 2400,
    satDrive: 1.74,
    master: 1.08,
    stereo: 0.16,
  },
};

PROFILES.amx = {
  ...PROFILES.k700, id: 'amx', idle: 675, redline: 2780,
  cylinders: 6, fireDeg: [0, 120, 240, 360, 480, 600], banks: [0,1,0,1,0,1],
  knockFreq: 2090, pulseGain: 1.07, decayHighMs: 4.3,
};
PROFILES.abrams = {
  ...PROFILES.k700, id: 'abrams', idle: 870, redline: 3100,
  pulseGain: 0, knockGain: 0, turbo: 0,
};

class CombustionEngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sr = sampleRate;
    this.invSr = 1 / sampleRate;
    this.rng = 0xA341316C;
    this.vehicle = 'rover';
    this.turbinePhase = 0;
    this.pendingVehicle = null;
    this.profile = PROFILES.rover;
    this.theta = 0;
    this.prevTheta = 0;
    this.rpm = this.profile.idle;
    this.load = 0;
    this.throttle = 0;
    this.prevThrottle = 0;
    this.boost = 0;
    this.outFade = 0;
    this.switchFade = 1;
    this.switchDir = 0;
    this.sparkCut = 0;
    this.shiftPop = 0;
    this.shiftPopLp = 0;
    this.crackle = 0;
    this.flutter = 0;
    this.limiterPhase = 0;
    this.limiterOn = 0;
    this.dcX = 0;
    this.dcY = 0;
    this.dcXR = 0;
    this.dcYR = 0;
    this.coastLpL = 0;
    this.coastLpR = 0;
    this.outLpL = 0;
    this.outLpR = 0;
    this.noiseLp = 0;
    this.barkLp = 0;
    this.knockEnv = 0;
    this.knockPhase = 0;
    this.whistlePhase = 0;
    this.whistleLp = 0;
    this.whistleTune = 0;
    this.whistleHz = 2400;
    this.coeffAge = 0;
    this.decayMul = 0.99;
    this.knockDecay = 0.99;
    this.noiseA = 0.2;
    this.outA = 0.4;
    this.coastA = 0.2;
    this.cachedRpm = -1;
    this.cachedLoad = -1;
    this.mechLp = 0;
    this.intakeNoiseLp = 0;
    this.fireCount = this.profile.cylinders;
    this.env = new Float32Array(10);
    this.peak = new Float32Array(10);
    this.attackLeft = new Float32Array(10);
    this.ampScale = new Float32Array(10);
    this.jitter = new Float32Array(10);
    this.fireRad = new Float32Array(10);
    this.formL = [];
    this.formR = [];
    this.pipeL = [];
    this.pipeR = [];
    this.intakeL = new Biquad();
    this.intakeR = new Biquad();
    this.bodyL = new Biquad();
    this.bodyR = new Biquad();
    this.presL = new Biquad();
    this.presR = new Biquad();
    this.knockBp = new Biquad();
    this.whistleBp = new Biquad();
    this.hpL = new Biquad();
    this.hpR = new Biquad();
    this.bankDelay = new Delay(2048);
    this.bankDelayL = new Delay(2048);
    this.xPipeDelay = new Delay(2048);
    this.order25L = new Biquad();
    this.order25R = new Biquad();
    this.order5L = new Biquad();
    this.order5R = new Biquad();
    this.order10L = new Biquad();
    this.order10R = new Biquad();
    this.orderHz = 0;
    this.maxComb = 4096;
    for (let i = 0; i < 8; i++) {
      this.formL.push(new Biquad());
      this.formR.push(new Biquad());
    }
    for (let i = 0; i < 3; i++) {
      this.pipeL.push(new Comb(this.maxComb));
      this.pipeR.push(new Comb(this.maxComb));
    }
    this.formGainLoad = new Float32Array(8);
    this.formGainCoast = new Float32Array(8);
    this.pipeDelay = new Int32Array(3);
    this.pipeFb = new Float32Array(3);
    this.pipeDamp = new Float32Array(3);
    this.applyProfile(this.profile, true);
    this.port.onmessage = (ev) => this.onMessage(ev.data);
  }

  rand() {
    let x = this.rng | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x | 0;
    return (x >>> 0) / 4294967296;
  }

  white() {
    return this.rand() * 2 - 1;
  }

  onMessage(data) {
    if (!data || typeof data !== 'object') return;
    if (data.type === 'vehicle' && Object.hasOwn(PROFILES, data.id)) {
      if (data.id !== this.vehicle) {
        this.pendingVehicle = data.id;
        this.switchDir = -1;
      } else if (this.pendingVehicle) {
        // The player switched back before the previous engine faded out.
        this.pendingVehicle = null;
        this.switchDir = 1;
      }
    } else if (data.type === 'shift') {
      this.sparkCut = this.profile.diesel ? 0.036 : 0.024;
      this.shiftPop = (this.profile.diesel ? 0.18 : 0.32) * (data.load ?? 1);
    } else if (data.type === 'reset') {
      this.resetDsp();
    }
  }

  resetDsp() {
    this.env.fill(0);
    this.peak.fill(0);
    this.attackLeft.fill(0);
    for (let i = 0; i < this.formL.length; i++) {
      this.formL[i].reset();
      this.formR[i].reset();
    }
    for (let i = 0; i < this.pipeL.length; i++) {
      this.pipeL[i].reset();
      this.pipeR[i].reset();
    }
    this.intakeL.reset();
    this.intakeR.reset();
    this.bodyL.reset();
    this.bodyR.reset();
    this.presL.reset();
    this.presR.reset();
    this.knockBp.reset();
    this.whistleBp.reset();
    this.hpL.reset();
    this.hpR.reset();
    this.bankDelay.reset();
    this.bankDelayL.reset();
    this.xPipeDelay.reset();
    this.order25L.reset();
    this.order25R.reset();
    this.order5L.reset();
    this.order5R.reset();
    this.order10L.reset();
    this.order10R.reset();
    this.dcX = this.dcY = this.dcXR = this.dcYR = 0;
    this.coastLpL = this.coastLpR = 0;
    this.outLpL = this.outLpR = 0;
    this.noiseLp = 0;
    this.barkLp = 0;
    this.knockEnv = 0;
    this.boost = 0;
  }

  applyProfile(profile, instant) {
    this.profile = profile;
    this.vehicle = profile.id;
    this.fireCount = profile.cylinders;
    for (let i = 0; i < 10; i++) {
      this.fireRad[i] = i < profile.cylinders ? profile.fireDeg[i] * DEG : 0;
      this.ampScale[i] = 1;
      this.jitter[i] = 0;
    }
    const sr = this.sr;
    const nForm = profile.formants.length;
    for (let i = 0; i < 8; i++) {
      if (i < nForm) {
        const f = profile.formants[i];
        const c = makeBandpass(f.f, f.q, sr);
        this.formL[i].set(c);
        this.formR[i].set(c);
        this.formGainLoad[i] = f.gLoad;
        this.formGainCoast[i] = f.gCoast;
      } else {
        this.formGainLoad[i] = 0;
        this.formGainCoast[i] = 0;
      }
    }
    for (let i = 0; i < 3; i++) {
      const p = profile.pipes[i];
      this.pipeDelay[i] = Math.max(2, Math.round(p.ms * 0.001 * sr));
      this.pipeFb[i] = p.fb;
      this.pipeDamp[i] = p.damp;
    }
    this.intakeL.set(makeBandpass(profile.intake.f, profile.intake.q, sr));
    this.intakeR.set(makeBandpass(profile.intake.f * 1.04, profile.intake.q, sr));
    this.bodyL.set(makeBandpass(profile.body.f, profile.body.q, sr));
    this.bodyR.set(makeBandpass(profile.body.f * 0.97, profile.body.q, sr));
    this.presL.set(makeBandpass(profile.presence.f, profile.presence.q, sr));
    this.presR.set(makeBandpass(profile.presence.f * 1.03, profile.presence.q, sr));
    this.knockBp.set(makeBandpass(profile.knockFreq, 4.4, sr));
    this.whistleBp.set(makeBandpass(2400, 7.5, sr));
    this.hpL.set(makeHighpass(profile.diesel ? 28 : 42, 0.707, sr));
    this.hpR.set(makeHighpass(profile.diesel ? 28 : 42, 0.707, sr));
    this.bankDelaySamps = Math.max(1, Math.round(profile.bankDelayMs * 0.001 * sr));
    this.xPipeSamps = Math.max(1, Math.round((profile.diesel ? 0.18 : 0.62) * 0.001 * sr));
    this.orderHz = 0;
    this.attackSamps = Math.max(2, Math.round(profile.attackMs * 0.001 * sr));
    this.cachedRpm = -1;
    this.coeffAge = 0;
    if (instant) this.resetDsp();
    this.refreshCycle();
  }

  refreshCycle() {
    const p = this.profile;
    const rpmNorm = clamp((this.rpm - p.idle) / Math.max(1, p.redline - p.idle), 0, 1);
    const jitterAmt = p.jitterDeg * (1.15 - 0.55 * rpmNorm) * DEG;
    const ampJ = p.ampJitter * (1.2 - 0.5 * rpmNorm);
    for (let i = 0; i < this.fireCount; i++) {
      this.jitter[i] = (this.rand() * 2 - 1) * jitterAmt;
      this.ampScale[i] = 1 + (this.rand() * 2 - 1) * ampJ;
    }
  }

  crossed(prev, curr, angle) {
    if (curr >= prev) return angle > prev && angle <= curr;
    return angle > prev || angle <= curr;
  }

  fireCylinder(index, load, rpmNorm) {
    const p = this.profile;
    const amp = p.pulseGain * this.ampScale[index] * (0.70 + 0.30 * load) * (0.94 + 0.06 * rpmNorm);
    this.peak[index] = amp;
    this.env[index] = 0;
    this.attackLeft[index] = this.attackSamps;
    if (p.diesel) {
      this.knockEnv = Math.min(1.4, this.knockEnv + p.knockGain * (1.05 - 0.72 * rpmNorm) * (0.55 + 0.45 * load) * this.ampScale[index]);
    } else if (this.rand() > 0.82) {
      this.knockEnv = Math.min(0.35, this.knockEnv + 0.04 * load);
    }
  }

  process(_inputs, outputs, parameters) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const left = output[0];
    const right = output[1] || output[0];
    const n = left.length;
    const rpmP = parameters.rpm;
    const loadP = parameters.load;
    const thrP = parameters.throttle;
    const rpmA = rpmP.length > 1;
    const loadA = loadP.length > 1;
    const thrA = thrP.length > 1;
    const sr = this.sr;
    const invSr = this.invSr;
    const fadeStep = 1 / Math.max(1, 0.045 * sr);
    const switchStep = 1 / Math.max(1, 0.07 * sr);
    const rpmSmooth = 1 - Math.exp(-invSr / 0.010);
    const loadSmooth = 1 - Math.exp(-invSr / 0.018);
    const thrSmooth = 1 - Math.exp(-invSr / 0.014);

    if (this.outFade < 1) this.outFade = Math.min(1, this.outFade + n / Math.max(1, 0.08 * sr));

    for (let i = 0; i < n; i++) {
      const rpmT = rpmA ? rpmP[i] : rpmP[0];
      const loadT = loadA ? loadP[i] : loadP[0];
      const thrT = thrA ? thrP[i] : thrP[0];
      this.rpm += (rpmT - this.rpm) * rpmSmooth;
      this.load += (clamp(loadT, 0, 1) - this.load) * loadSmooth;
      this.throttle += (clamp(thrT, 0, 1) - this.throttle) * thrSmooth;

      if (this.switchDir < 0) {
        this.switchFade -= switchStep;
        if (this.switchFade <= 0) {
          this.switchFade = 0;
          if (this.pendingVehicle) {
            this.applyProfile(PROFILES[this.pendingVehicle], true);
            this.rpm = this.profile.idle;
            this.pendingVehicle = null;
          }
          this.switchDir = 1;
        }
      } else if (this.switchDir > 0) {
        this.switchFade += switchStep;
        if (this.switchFade >= 1) {
          this.switchFade = 1;
          this.switchDir = 0;
        }
      }

      const p = this.profile;
      const rpm = clamp(this.rpm, p.idle * 0.9, p.redline * 1.02);
      const rpmNorm = clamp((rpm - p.idle) / Math.max(1, p.redline - p.idle), 0, 1);
      const load = this.load;
      const throttle = this.throttle;
      const onLoad = smoothstep(0.05, 0.32, Math.max(load, throttle * 0.85));
      const coast = 1 - onLoad;

      if (this.prevThrottle > 0.38 && throttle < 0.14 && rpm > p.crackleRpm) {
        this.crackle = p.diesel ? 0.55 : 0.85;
        if (p.turbo) this.flutter = 0.32;
      }
      this.prevThrottle = throttle;

      if (this.sparkCut > 0) this.sparkCut -= invSr;
      if (this.shiftPop > 0) this.shiftPop = Math.max(0, this.shiftPop - invSr / 0.07);
      if (this.crackle > 0) this.crackle = Math.max(0, this.crackle - invSr);
      if (this.flutter > 0) this.flutter = Math.max(0, this.flutter - invSr);

      const atLimiter = rpm > p.redline * 0.992 && throttle > 0.42;
      if (atLimiter) {
        this.limiterOn = 1;
        this.limiterPhase += invSr;
        const period = p.diesel ? 0.055 : 0.042;
        if (this.limiterPhase >= period) this.limiterPhase -= period;
        if (this.limiterPhase < (p.diesel ? 0.016 : 0.013)) this.sparkCut = Math.max(this.sparkCut, 0.008);
      } else {
        this.limiterOn = 0;
        this.limiterPhase = 0;
      }

      const ign = this.sparkCut > 0 ? 0.12 : 1;

      this.prevTheta = this.theta;
      this.theta += (rpm / 60) * TWO_PI * invSr;
      if (this.theta >= FOUR_PI) {
        this.theta -= FOUR_PI;
        this.refreshCycle();
      }

      if (this.coeffAge <= 0 || Math.abs(rpm - this.cachedRpm) > 25 || Math.abs(onLoad - this.cachedLoad) > 0.04) {
        const decayMs = lerp(p.decayIdleMs, p.decayHighMs, rpmNorm);
        this.decayMul = Math.exp(-invSr / Math.max(0.0004, decayMs * 0.001));
        this.knockDecay = Math.exp(-invSr / (p.diesel ? 0.0048 : 0.0022));
        this.noiseA = onePole(p.noiseLp, sr);
        this.outA = onePole(p.outLp, sr);
        this.coastA = onePole(lerp(p.coastLp, p.loadLp, onLoad), sr);
        this.cachedRpm = rpm;
        this.cachedLoad = onLoad;
        this.coeffAge = 16;
      } else {
        this.coeffAge -= 1;
      }
      const decayMul = this.decayMul;
      const attackInc = 1 / this.attackSamps;

      let pulseL = 0;
      let pulseR = 0;
      let bark = 0;
      for (let c = 0; c < this.fireCount; c++) {
        let ang = this.fireRad[c] + this.jitter[c];
        if (ang < 0) ang += FOUR_PI;
        if (ang >= FOUR_PI) ang -= FOUR_PI;
        if (this.crossed(this.prevTheta, this.theta, ang) && ign > 0.5) {
          this.fireCylinder(c, Math.max(load, throttle * 0.7) * ign, rpmNorm);
        }
        if (this.attackLeft[c] > 0) {
          this.env[c] += this.peak[c] * attackInc;
          this.attackLeft[c] -= 1;
          if (this.attackLeft[c] <= 0 && this.env[c] > this.peak[c]) this.env[c] = this.peak[c];
        } else {
          this.env[c] *= decayMul;
        }
        const e = this.env[c] * ign;
        bark += e;
        if (p.banks[c] === 0) pulseL += e;
        else pulseR += e;
      }

      const delayedR = this.bankDelay.process(pulseR, this.bankDelaySamps);
      const delayedL = this.bankDelayL.process(pulseL, Math.max(1, this.bankDelaySamps - 1));
      if (p.diesel) {
        pulseR = delayedR;
      } else {
        const crossR = this.xPipeDelay.process(delayedR, this.xPipeSamps);
        pulseL = delayedL * 0.84 + crossR * 0.24;
        pulseR = delayedR * 0.84 + delayedL * 0.22;
      }

      const noise = this.white();
      this.noiseLp += this.noiseA * (noise - this.noiseLp);
      const combustionNoise = this.noiseLp * bark * p.noiseGain * (0.40 + 0.60 * onLoad);
      this.barkLp += 0.12 * (bark - this.barkLp);
      const blow = bark - this.barkLp;
      const barkSig = blow * p.barkGain * (0.30 + 0.70 * onLoad);

      this.knockEnv *= this.knockDecay;
      let knock = 0;
      if (this.knockEnv > 0.0008) {
        this.knockPhase += TWO_PI * p.knockFreq * invSr;
        if (this.knockPhase > TWO_PI) this.knockPhase -= TWO_PI;
        const knockNoise = this.knockBp.process(noise);
        knock = (knockNoise * 0.82 + Math.sin(this.knockPhase) * 0.18) * this.knockEnv;
      }

      let crackleSig = 0;
      if (this.crackle > 0) {
        const dens = p.diesel ? 0.012 : 0.018;
        if (this.rand() < dens * (0.4 + rpmNorm)) {
          this.shiftPop = Math.max(this.shiftPop, 0.35 + 0.4 * this.rand());
        }
        crackleSig = this.noiseLp * this.crackle * (p.diesel ? 0.10 : 0.07) * rpmNorm;
      }

      this.shiftPopLp += 0.18 * (this.noiseLp * this.shiftPop - this.shiftPopLp);
      const pop = this.shiftPopLp * (p.diesel ? 0.55 : 0.85) + this.shiftPop * (pulseL + pulseR) * 0.35;

      let srcL = pulseL * (0.72 + 0.16 * onLoad) + combustionNoise + barkSig + knock + pop + crackleSig;
      let srcR = pulseR * (0.72 + 0.16 * onLoad) + combustionNoise * 0.92 + barkSig + knock * 0.9 + pop * 0.94 + crackleSig;

      if (p.turbo) {
        const boostT = clamp(load * (0.25 + 0.75 * rpmNorm) + throttle * 0.2 * rpmNorm, 0, 1);
        const spool = boostT > this.boost ? 0.00085 : 0.0024;
        this.boost += (boostT - this.boost) * spool;
        const whistleF = 1750 + this.boost * 2650;
        this.whistleTune += 1;
        if (this.whistleTune >= 32 || Math.abs(whistleF - this.whistleHz) > 40) {
          this.whistleTune = 0;
          this.whistleHz = whistleF;
          this.whistleBp.set(makeBandpass(whistleF, 6.2, sr));
        }
        this.whistlePhase += TWO_PI * whistleF * invSr;
        if (this.whistlePhase > TWO_PI) this.whistlePhase -= TWO_PI;
        this.whistleLp += 0.08 * (this.white() - this.whistleLp);
        const flutter = this.flutter > 0 ? (0.55 + 0.45 * Math.sin(TWO_PI * 19 * (1 - this.flutter / 0.32))) * this.flutter / 0.32 : 0;
        const whistle = this.whistleBp.process(Math.sin(this.whistlePhase) * 0.28 + this.whistleLp * 0.72) * this.boost * 0.16 * (1 + flutter * 1.5);
        srcL += whistle;
        srcR += whistle * 0.92;
      }

      this.mechLp += 0.03 * (this.white() - this.mechLp);
      const mech = this.mechLp * (p.diesel ? 0.010 : 0.004) * (0.7 + 0.3 * rpmNorm);
      srcL += mech;
      srcR += mech;

      if (!p.diesel) {
        const fund = rpm / 60;
        if (Math.abs(fund - this.orderHz) > 0.8) {
          this.orderHz = fund;
          this.order25L.set(makeBandpass(Math.max(40, fund * 2.5), 4.6, sr));
          this.order25R.set(makeBandpass(Math.max(40, fund * 2.5 * 1.01), 4.6, sr));
          this.order5L.set(makeBandpass(Math.max(50, fund * 5), 5.1, sr));
          this.order5R.set(makeBandpass(Math.max(50, fund * 5 * 0.99), 5.1, sr));
          this.order10L.set(makeBandpass(Math.max(80, fund * 10), 4.4, sr));
          this.order10R.set(makeBandpass(Math.max(80, fund * 10 * 1.012), 4.4, sr));
        }
        const growl = smoothstep(1100, 1700, rpm) * (1 - smoothstep(3900, 5300, rpm));
        const howl = smoothstep(5300, 6400, rpm);
        const g25 = 0.18 + 0.62 * growl;
        const g5 = 0.16 + 0.54 * growl + 0.16 * howl;
        const g10 = 0.08 + 0.78 * howl;
        srcL += this.order25L.process(srcL) * g25 + this.order5L.process(srcL) * g5 + this.order10L.process(srcL) * g10;
        srcR += this.order25R.process(srcR) * g25 + this.order5R.process(srcR) * g5 + this.order10R.process(srcR) * g10;
      }

      let pipeL = 0;
      let pipeR = 0;
      const coastFb = 1 + 0.10 * coast;
      for (let k = 0; k < 3; k++) {
        const fb = clamp(this.pipeFb[k] * coastFb, 0, 0.78);
        pipeL += this.pipeL[k].process(srcL, this.pipeDelay[k], fb, this.pipeDamp[k]);
        pipeR += this.pipeR[k].process(srcR, this.pipeDelay[k] + (k === 1 ? 2 : 0), fb, this.pipeDamp[k]);
      }
      pipeL *= 0.34;
      pipeR *= 0.34;

      let formL = 0;
      let formR = 0;
      const nForm = p.formants.length;
      for (let f = 0; f < nForm; f++) {
        const g = lerp(this.formGainCoast[f], this.formGainLoad[f], onLoad);
        formL += this.formL[f].process(srcL + pipeL * 0.35) * g;
        formR += this.formR[f].process(srcR + pipeR * 0.35) * g;
      }

      this.intakeNoiseLp += 0.08 * (this.noiseLp - this.intakeNoiseLp);
      const intakeEx = (srcL + srcR) * 0.5 + this.intakeNoiseLp * bark * 0.10;
      const intakeAmt = p.intake.g * (0.12 + 0.88 * onLoad) * (0.45 + 0.55 * throttle);
      const intakeL = this.intakeL.process(intakeEx) * intakeAmt;
      const intakeR = this.intakeR.process(intakeEx) * intakeAmt;
      const bodyL = this.bodyL.process(srcL) * p.body.g * (0.7 + 0.3 * coast);
      const bodyR = this.bodyR.process(srcR) * p.body.g * (0.7 + 0.3 * coast);
      const presAmt = p.presence.g * (0.25 + 0.75 * onLoad) * (0.4 + 0.6 * rpmNorm);
      const presL = this.presL.process(srcL) * presAmt;
      const presR = this.presR.process(srcR) * presAmt;

      let mixL = pipeL * 0.62 + formL * 0.78 + intakeL + bodyL + presL + srcL * 0.10;
      let mixR = pipeR * 0.62 + formR * 0.78 + intakeR + bodyR + presR + srcR * 0.10;

      if (p.id === 'abrams') {
        // Airflow and two coupled compressor tones replace the piston pulses.
        this.turbinePhase += TWO_PI * (74 + rpmNorm * 124) * invSr;
        if (this.turbinePhase > TWO_PI) this.turbinePhase -= TWO_PI;
        const a = this.turbinePhase;
        const fan = (.088 * Math.sin(a) + .026 * Math.sin(6 * a)
          + .018 * Math.sin(13 * a)) * (.57 + .43 * rpmNorm);
        const rush = (.61 * this.noiseLp + .16 * this.white()) * (.26 + .48 * onLoad);
        mixL = fan + rush;
        mixR = fan * .96 + rush * 1.03;
      }
      const drive = lerp(1.05, p.satDrive, onLoad);
      mixL = fastTanh(mixL * drive);
      mixR = fastTanh(mixR * drive);

      this.coastLpL += this.coastA * (mixL - this.coastLpL);
      this.coastLpR += this.coastA * (mixR - this.coastLpR);
      mixL = lerp(this.coastLpL, mixL, 0.42 + 0.58 * onLoad);
      mixR = lerp(this.coastLpR, mixR, 0.42 + 0.58 * onLoad);

      this.outLpL += this.outA * (mixL - this.outLpL);
      this.outLpR += this.outA * (mixR - this.outLpR);
      mixL = this.outLpL;
      mixR = this.outLpR;

      mixL = this.hpL.process(mixL);
      mixR = this.hpR.process(mixR);

      const dcR = 0.995;
      const yL = mixL - this.dcX + dcR * this.dcY;
      this.dcX = mixL;
      this.dcY = flush(yL);
      const yR = mixR - this.dcXR + dcR * this.dcYR;
      this.dcXR = mixR;
      this.dcYR = flush(yR);

      const mid = (yL + yR) * 0.5;
      const side = (yL - yR) * 0.5 * p.stereo;
      let outL = (mid + side) * p.master;
      let outR = (mid - side) * p.master;

      const gain = this.outFade * this.switchFade * (0.80 + 0.20 * onLoad);
      outL *= gain;
      outR *= gain;

      const ceil = 0.89;
      if (outL > ceil) outL = ceil + (1 - ceil) * fastTanh(outL - ceil);
      else if (outL < -ceil) outL = -ceil + (1 - ceil) * fastTanh(outL + ceil);
      if (outR > ceil) outR = ceil + (1 - ceil) * fastTanh(outR - ceil);
      else if (outR < -ceil) outR = -ceil + (1 - ceil) * fastTanh(outR + ceil);

      left[i] = outL;
      if (right !== left) right[i] = outR;
    }
    return true;
  }
}

CombustionEngineProcessor.parameterDescriptors = [
  { name: 'rpm', defaultValue: 650, minValue: 0, maxValue: 12000, automationRate: 'a-rate' },
  { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
  { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
];

registerProcessor('combustion-engine', CombustionEngineProcessor);
