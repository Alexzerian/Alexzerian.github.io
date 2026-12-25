// Stream the soundtrack. Only a small, shared noise buffer lives in memory.
function createMixer(context) {
  const mix=context.createGain();
  mix.gain.value=.72;
  mix.connect(context.destination);
  const music=context.createGain();
  music.gain.value=.35;
  music.connect(mix);
  let track;
  function soundtrack(on) {
    if(!on){track?.pause();return}
    if(!track) {
      const audio=new Audio('/snow/breakline.mp3');
      audio.loop=true;
      context.createMediaElementSource(audio).connect(music);
      track=audio;
    }
    track.play().catch(()=>{}); // Effects can still play if streaming fails.
  }

  const noise=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=2*Math.random()-1;
  const bed=context.createBufferSource();
  bed.buffer=noise;
  bed.loop=true;
  bed.start();
  function layer(type,q) {
    const filter=context.createBiquadFilter(),volume=context.createGain();
    filter.type=type;
    filter.Q.value=q;
    volume.gain.value=0;
    bed.connect(filter).connect(volume).connect(mix);
    return (hz,level,lag=.055)=>{
      const t=context.currentTime;
      filter.frequency.setTargetAtTime(hz,t,lag);
      volume.gain.setTargetAtTime(level,t,lag);
    };
  }
  const wind=layer('lowpass',-3),edge=layer('bandpass',.8);
  const steel=layer('bandpass',9),rush=layer('bandpass',1.3);

  // A short filtered spray or a pitched impact. Stop each source after its tail.
  function hit(from,to,level,duration,spray=false) {
    const t=context.currentTime,end=t+duration;
    const gain=context.createGain();
    let source,pitch;
    if(spray) {
      source=context.createBufferSource();
      source.buffer=noise;
      const band=context.createBiquadFilter();
      band.type='bandpass';
      pitch=band.frequency;
      source.connect(band).connect(gain);
    } else {
      source=context.createOscillator();
      pitch=source.frequency;
      source.connect(gain);
    }
    pitch.setValueAtTime(from,t);
    pitch.exponentialRampToValueAtTime(to,end);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(level,t+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    gain.connect(mix);
    source.start(t);
    source.stop(end);
  }

  let last;
  function update(s,controls) {
    const pace=Math.min(1,s.speed/44);
    const cut=controls.brake?1:Math.abs(s.turn)*.77;
    const contact=s.grounded?1-s.grind:0;
    wind(160+530*pace,(.06+.19*pace)*(1+.32*s.air),.14);
    edge(1000+1150*pace+1250*cut,contact*(.04+.09*pace+.16*cut),.03);
    steel(1270+1040*pace+31*Math.sin(s.time*87),s.grind*.36,.018);
    rush(560+1100*pace,s.boost?.17:0);

    // Trigger once per transition even when physics runs faster than rendering.
    if(last && s.time>last.time) {
      if(s.air>.42 && last.air<=.42)hit(2750,560,.26,.29,true);
      if(s.grind && !last.grind)hit(1960,1780,.075,.28);
      if(s.boost && !last.boost)hit(240,2600,.32,.46,true);
      if(s.land>last.land) {
        const bail=s.speed<last.speed*.75;
        hit(157,54,bail?.28:.19,bail?.46:.23);
        hit(2900,490,bail?.45:.31,bail?.77:.37,true);
      }
    }
    last={time:s.time,speed:s.speed,land:s.land,air:s.air,grind:s.grind,boost:s.boost};
  }
  return {soundtrack,update};
}

export function createSound() {
  let context,mixer,playing=false,level='all';
  function sync() {
    if(!playing || level==='off') {
      mixer?.soundtrack(false);
      context?.suspend().catch(()=>{});
      return;
    }
    // Create and unlock audio only inside a player gesture.
    try {
      if(!context)context=new (window.AudioContext||window.webkitAudioContext)();
      if(!mixer)mixer=createMixer(context);
      context.resume().catch(()=>{});
      mixer.soundtrack(level==='all');
    } catch {} // Keep racing in browsers without Web Audio.
  }
  return {
    start(){playing=true;sync()},
    pause(){playing=false;sync()},
    setLevel(mode){level=mode;sync()},
    update(s,controls){if(playing && level!=='off')mixer?.update(s,controls)}
  };
}
