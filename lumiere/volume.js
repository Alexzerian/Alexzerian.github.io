// Both the speaker shortcut and Settings expose the same two native sliders.
function channel(name, initial, restore) {
  const key = 'street.volume.' + name;
  const slider = document.getElementById(name + '-volume');
  const button = document.getElementById(name);
  const output = slider.nextElementSibling;
  const read = (suffix, fallback) => {
    try {
      const raw = localStorage.getItem(key + suffix);
      if (raw && /^\d{1,3}$/.test(raw) && +raw <= 100) return +raw;
    } catch {}
    return fallback;
  };
  slider.value = read('', initial);
  let previous = slider.valueAsNumber || read('.last', restore) || restore;
  function save() {
    // Remember the committed level, not the last 1% crossed on a drag to zero.
    if (slider.valueAsNumber) previous = slider.valueAsNumber;
    try {
      localStorage.setItem(key, slider.value);
      if (!slider.valueAsNumber) localStorage.setItem(key + '.last', String(previous));
    } catch {}
  }
  function sync(playing) {
    const pct = slider.value + '%';
    slider.style.setProperty('--level', pct);
    slider.setAttribute('aria-valuetext', pct);
    output.value = pct;
    const action = !slider.valueAsNumber ? 'Unmute ' : playing ? 'Mute ' : 'Play ';
    button.dataset.sound = !slider.valueAsNumber ? 'off' : playing ? 'on' : 'paused';
    button.setAttribute('aria-label', action + name);
    button.title = action + name + (name === 'rain' ? ' (M)' : '');
  }
  function bind(apply) {
    slider.addEventListener('input', apply);
    slider.addEventListener('change', save);
    // Some phones only grant playback at touchend, after the drag's input events.
    const retry = () => { if (button.dataset.sound === 'paused') apply(); };
    slider.addEventListener('touchend', retry, {passive:true});
    slider.addEventListener('click', retry);
    return () => {
      if (button.dataset.sound !== 'paused') slider.value = slider.valueAsNumber ? 0 : previous;
      apply();
      save();
    };
  }
  return { bind, sync, button, get level() { return slider.valueAsNumber / 100; } };
}

function makeRain(ctx) {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1;
      b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926; } }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
  const g = ctx.createGain(); g.gain.value = 0;
  src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(ctx.destination); src.start();
  const rumble = ctx.createBufferSource(); rumble.buffer = buf; rumble.loop = true; rumble.playbackRate.value = 0.5;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 220; const g2 = ctx.createGain(); g2.gain.value = 0.5;
  rumble.connect(lp2); lp2.connect(g2); g2.connect(g); rumble.start();
  return g;
}

// Cancel just the old ramp so a fast drag can turn around without clicks.
function fade(node, level) {
  const gain = node.gain, now = node.context.currentTime;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(gain.value, now);
  gain.linearRampToValueAtTime(level, now + .035);
}

export function setupVolume() {
  const song = document.getElementById('song');
  const speaker = document.getElementById('btn-music');
  const music = channel('music', 25, 25);
  const rain = channel('rain', 0, 45);
  let ctx, musicGain, rainGain, idleTimer;

  // Test before any playback, including when the saved level is 100%.
  // Devices with fixed media volume need a gain node after a user gesture.
  try { song.volume = .25; } catch {}
  const native = song.volume === .25;
  function context() {
    clearTimeout(idleTimer);
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      ctx.addEventListener('statechange', sync);
    }
    if (ctx.state !== 'running') ctx.resume().catch(sync);
    return ctx;
  }
  function suspendIfIdle() {
    // Wait for the rain fade. On fixed-volume devices the music shares this graph.
    if (!ctx) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!rain.level && (native || song.paused)) ctx.suspend().catch(() => {});
    }, 90);
  }
  function sync() {
    const running = ctx?.state === 'running';
    const hasMusic = !song.paused && !song.muted && (native || running);
    const hasRain = rain.level > 0 && rainGain && running;
    music.sync(hasMusic);
    rain.sync(hasRain);
    speaker.dataset.sound = hasMusic || hasRain ? 'on' : 'off';
  }
  function applyMusic() {
    if (native) song.volume = music.level;
    if (!music.level) {
      song.muted = true;
      song.pause();
      if (musicGain) {
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.value = 0;
        suspendIfIdle();
      }
    } else {
      if (!native) {
        const graph = context();
        if (!musicGain) {
          musicGain = graph.createGain();
          musicGain.gain.value = 0;
          graph.createMediaElementSource(song).connect(musicGain);
          musicGain.connect(graph.destination);
        }
        fade(musicGain, music.level);
      }
      song.muted = false;
      if (song.paused) song.play().catch(sync);
    }
    sync();
  }
  function applyRain() {
    if (rain.level) {
      const graph = context();
      rainGain ??= makeRain(graph);
    } else suspendIfIdle();
    if (rainGain) fade(rainGain, rain.level);
    sync();
  }
  music.button.addEventListener('click', music.bind(applyMusic));
  const toggleRain = rain.bind(applyRain);
  for (const type of ['play', 'pause', 'error']) song.addEventListener(type, sync);

  // Preserve click-to-start outside the UI. A saved zero always wins.
  function unlock(event) {
    if (event.target.closest?.('#chrome,#err') || event.key?.toLowerCase() === 'm') return;
    if (music.level && (song.paused || (!native && ctx?.state !== 'running'))) applyMusic();
    if (rain.level && (!rainGain || ctx?.state !== 'running')) applyRain();
  }
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(type, unlock, true);
  if (native || !music.level) applyMusic();
  else sync();
  return toggleRain;
}
