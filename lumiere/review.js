// A deliberate, silent way to inspect one performance in the real scene.
// Only loaded for the direct portrait review link.
export function portraitReview(refresh){
  const length=25.4;
  const pane=document.createElement('section');
  pane.id='portrait-review';
  pane.setAttribute('aria-label','Portrait player');
  pane.innerHTML=`
    <style>
      #portrait-review{position:fixed;inset:0;z-index:6;display:grid;place-items:center;pointer-events:none;
        font:500 15px/1.45 system-ui,sans-serif;color:#f5f6fa;text-align:center}
      #portrait-review [hidden]{display:none}
      #portrait-review button,#portrait-review input{pointer-events:auto;cursor:pointer;touch-action:manipulation}
      #portrait-review button{display:inline-flex;justify-content:center;align-items:center;gap:9px;border:1px solid #ffffff28;
        font:600 14px/1 system-ui,sans-serif;height:42px;color:inherit;padding:0 17px;border-radius:25px;background:#111322da}
      #portrait-review button:disabled{cursor:progress;opacity:.66}
      #portrait-review .pr-action{color:#121626;background:#f9f6f0;border-color:transparent}
      #portrait-review button:hover:not(:disabled){border-color:#c0a9f6;color:#ebdefd;background:#222238}
      #portrait-review :focus-visible{outline:3px solid #a1f1db;outline-offset:4px}
      #pr-intro{pointer-events:auto;position:absolute;inset:0;display:grid;justify-items:center;align-content:center;
        background:radial-gradient(ellipse at 51% 38%,#233041,transparent 49%),
                   radial-gradient(ellipse at 8% 92%,#1c1934,transparent 49%),#0b0d16;padding:16px}
      #pr-intro svg{width:clamp(94px,22vh,218px);max-height:25vh}
      #pr-intro small{color:#b9e6e2;font:600 11px system-ui,sans-serif;letter-spacing:.28em;margin:1.6vh 0 .66vh;text-indent:.28em}
      #pr-intro h1{font:400 clamp(35px,6.6vw,74px)/1.12 Georgia,serif;letter-spacing:-.055em;margin:0}
      #pr-intro p{color:#c2c6d6;margin:14px 0 clamp(20px,4vh,38px);font-size:clamp(14px,2.5vw,17px);text-wrap:balance}
      #portrait-review #pr-open{height:48px;min-width:142px}
      #pr-dock{position:absolute;inset:0;pointer-events:none}
      #portrait-review #pr-hide{position:absolute;top:max(14px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));backdrop-filter:blur(12px)}
      #pr-hide kbd{border:1px solid #fff4;border-radius:4px;padding:2px 4px;font-size:11px;font-family:inherit}
      #pr-bar{position:absolute;bottom:max(16px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);
        width:min(580px,calc(100vw - 28px));border-radius:32px;box-sizing:border-box;display:flex;align-items:center;
        gap:14px;padding:7px;box-shadow:0 3px 24px #09091b52;background:#0b0d19dc;border:1px solid #e3fff927;backdrop-filter:blur(14px)}
      #pr-time{font-variant-numeric:tabular-nums;font-size:13px;color:#eff9ff}
      #portrait-review #pr-scrub{appearance:none;flex:1;min-width:20px;margin:0;height:34px;
        background:linear-gradient(to right,#b1ead9 var(--pos,0%),#56576e var(--pos,0%)) center / 100% 4px no-repeat}
      #pr-scrub::-webkit-slider-thumb{appearance:none;border-radius:50%;width:15px;height:15px;background:#f9f6f0}
      #pr-scrub::-moz-range-thumb{border-radius:50%;width:15px;height:15px;background:#f9f6f0}
      #portrait-review #pr-play{min-width:82px}
      #portrait-review #pr-speed{min-width:56px;padding:0 10px}
      #portrait-review #pr-speed[aria-pressed=true]{background:#163535;color:#b1ead9}
      @media(max-width:480px){#pr-bar{gap:10px}#pr-hide kbd{display:none}#pr-time{font-size:12px}#portrait-review #pr-play{min-width:73px;padding:0 11px}}
      @media(max-height:390px){#pr-intro svg{max-height:18vh}#pr-intro p{margin:8px 0 16px}
        #pr-bar{bottom:7px;padding:4px}#portrait-review #pr-hide{top:8px}}
    </style>
    <div id="pr-intro">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <radialGradient id="pr-glass" cx=".36" cy=".28" r=".78">
            <stop stop-color="#375971"/><stop offset=".46" stop-color="#122135"/><stop offset=".73" stop-color="#080c1e"/><stop offset=".91" stop-color="#1e4a5a"/><stop offset="1" stop-color="#8ad7ca"/>
          </radialGradient>
          <radialGradient id="pr-lamp"><stop stop-color="#fff4dd"/><stop offset=".29" stop-color="#ffae5b" stop-opacity=".84"/><stop offset="1" stop-color="#ffae7f" stop-opacity="0"/></radialGradient>
          <filter id="pr-haze" x="-75%" y="-75%" width="250%" height="250%"><feGaussianBlur stdDeviation="6"/></filter>
        </defs>
        <circle cx="100" cy="100" r="88" fill="none" stroke="#9bc9db" opacity=".32"/>
        <path d="M93 13h14M100 3v20M182 100h15M13 100H3M100 181v16" stroke="#a0e3e4" opacity=".5"/>
        <circle cx="100" cy="100" r="75" fill="url(#pr-glass)" stroke="#b5e4db"/>
        <g filter="url(#pr-haze)">
          <circle cx="131" cy="121" r="17" fill="#ffae76"/><circle cx="144" cy="72" r="19" fill="#21888c"/>
          <circle cx="66" cy="114" r="13" fill="#9ce6e3"/><circle cx="43" cy="69" r="7" fill="#fcfffd"/>
          <path d="M34 119Q98 64 145 97" stroke="#fbdeba" stroke-width="6" opacity=".34" fill="none"/>
        </g>
        <circle cx="120" cy="127" r="26" fill="url(#pr-lamp)"/>
        <circle cx="147" cy="118" r="12" fill="url(#pr-lamp)"/>
        <ellipse cx="66" cy="52" rx="17" ry="4" fill="#ecfffc" transform="rotate(-33 66 52)"/>
        <path fill="none" stroke="#ddfffc" stroke-width="1.5" d="M34 124Q39 144 59 155M76 45Q82 42 91 42M164 81Q171 96 165 110"/>
        <circle cx="64" cy="110" r="3" fill="#f2ffea"/><circle cx="22" cy="52" r="2.5" fill="#99dce2"/>
      </svg>
      <small>LUMIÈRE</small>
      <h1>Human <i>portrait</i></h1>
      <p>Start with a still. Motion waits for you to press Play.</p>
      <button class="pr-action" id="pr-open" disabled>Loading…</button>
    </div>
    <div id="pr-dock" hidden>
      <button id="pr-hide" aria-keyshortcuts="Escape">Hide <kbd>Esc</kbd></button>
      <div id="pr-bar">
        <button class="pr-action" id="pr-play" aria-keyshortcuts="Space">Play</button>
        <input id="pr-scrub" aria-label="Time in performance" type="range" min="0" max="${length}" step="0.01" value="0">
        <span id="pr-time">0:00</span>
        <button id="pr-speed" aria-label="Half speed" aria-pressed="false">1×</button>
      </div>
    </div>`;
  document.body.append(pane);
  const el=name=>pane.querySelector('#pr-'+name);
  const intro=el('intro'),dock=el('dock'),open=el('open'),hide=el('hide'),play=el('play');
  const scrub=el('scrub'),stamp=el('time'),speed=el('speed');
  let time=0,running=false,rate=1;
  function update(){
    scrub.value=time;
    scrub.style.setProperty('--pos',(100*time/length)+'%');
    const seconds='0:'+String(Math.floor(time)).padStart(2,'0');
    if(stamp.textContent!==seconds)stamp.textContent=seconds;
  }
  function pause(){
    running=false;
    play.textContent=time>=length?'Replay':'Play';
  }
  function seek(t){
    time=Math.max(0,Math.min(length,t));
    pause();
    update();
    refresh(true);
  }
  function toggle(){
    if(dock.hidden)return;
    if(running){pause();return;}
    if(time>=length)seek(0);
    running=true;
    play.textContent='Pause';
    refresh(false);
  }
  function cover(){
    if(dock.hidden)return;
    pause();
    dock.hidden=true;
    intro.hidden=false;
    open.focus({preventScroll:true});
  }
  open.onclick=()=>{
    intro.hidden=true;
    dock.hidden=false;
    play.focus({preventScroll:true});
    refresh(false);
  };
  play.onclick=toggle;
  hide.onclick=cover;
  scrub.oninput=()=>seek(scrub.valueAsNumber);
  speed.onclick=()=>{
    rate=rate===1?.5:1;
    speed.textContent=rate===1?'1×':'½×';
    speed.setAttribute('aria-pressed',rate!==1);
  };
  addEventListener('keydown',event=>{
    if(dock.hidden||event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Escape')cover();
    else if(event.code==='Space'&&event.target.tagName!=='BUTTON'&&!event.repeat)toggle();
    else if(event.key==='ArrowRight'||event.key==='ArrowLeft')seek(time+(event.key==='ArrowRight'?1:-1)/60);
    else return;
    event.preventDefault();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cover()});
  addEventListener('pagehide',cover);
  return {
    get playing(){return running},
    get time(){return time},
    ready(){open.disabled=false;open.textContent='View still'},
    step(dt){
      if(!running)return 0;
      const delta=Math.min(dt*rate,length-time);
      time+=delta;
      if(time>=length)pause();
      update();
      return delta;
    }
  };
}
