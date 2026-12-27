import {decodeGroup} from './audio.js';
const $=s=>document.querySelector(s);
// A run owns the worker, input listeners, audio and canvas. Restart keeps
// only the selected File in this page's memory. Leaving releases it.
export function play(disc, exit) {
const lifetime=new AbortController(),{signal}=lifetime;
const listen=(target,name,fn,capture=false)=>target.addEventListener(name,fn,{capture,signal});
let canvas=$('#game'),context,resize,transferred=false;
const displaySize=()=>{
 const box=canvas.getBoundingClientRect();
 return [Math.max(1,Math.round(box.width*devicePixelRatio)),Math.max(1,Math.round(box.height*devicePixelRatio))];
};
function useSoftware(){
 if(transferred){
   resize?.disconnect();
   // A canvas transferred to a worker cannot acquire a main-thread 2D context.
   const next=canvas.cloneNode(false);canvas.replaceWith(next);canvas=next;transferred=false;
 }
 context=canvas.getContext('2d',{alpha:false});
 canvas.dataset.display='2D';
 canvas.dataset.world='CPU';
 delete canvas.dataset.upload;
 delete canvas.dataset.source;
 $('#status').title='Canvas 2D display';
}
const worker=new Worker(new URL('./launch.js',import.meta.url),{type:'module'}),held=new Set(),touch=new Map();
const shortcut=$('#unlock');
shortcut.hidden=true;
listen(shortcut,'click',()=>{
 worker.postMessage({unlock:true});
 canvas.focus({preventScroll:true});
});
const mode=$('#displayMode');
try{if(sessionStorage.getItem('ssxDisplay')==='cpu')mode.value='cpu'}catch{}
const selected=mode.value;
$('#edition').textContent=disc?'US PS2 disc':'10 courses';
$('#restart').textContent='Restart';
$('#status').textContent='Loading';
$('#status').title='';
canvas.focus({preventScroll:true});
mode.onchange=()=>{
 try{sessionStorage.setItem('ssxDisplay',mode.value)}
 catch{mode.value=selected;return}
 $('#restart').textContent=selected===mode.value?'Restart':'Apply & restart';
 mode.blur();
};
const mask={Enter:8,Backspace:1,ArrowUp:16,ArrowRight:32,ArrowDown:64,ArrowLeft:128,KeyV:4096,KeyC:8192,KeyX:16384,Space:16384,KeyZ:32768,KeyQ:1024,KeyE:2048,ShiftLeft:256,ShiftRight:512,KeyW:16,KeyA:128,KeyD:32,KeyS:64,KeyR:2,KeyF:4};
const standard=[16384,8192,32768,4096,1024,2048,256,512,1,8,2,4,16,64,128,32];
let last='',ended=false,lastVs=0,lastTime=0,hasPad=false,starting=false,gotFrame=false;
let ac,volume,next=0,audioEnabled=false,muted=false;
const sound=$('#sound'),gain=$('#gain');
let lastLevel=gain.value;
function updateAudio(){
 const wanted=!muted&&Number(gain.value)>0;
 const enabled=wanted&&ac?.state==='running'&&!document.hidden&&!ended;
 sound.textContent=!wanted||ended?'Sound off':ac?.state==='running'?'Sound on':'Enable sound';
 sound.setAttribute('aria-pressed',String(enabled));
 if(volume)volume.gain.setTargetAtTime(enabled?Number(gain.value)/100:0,ac.currentTime,.01);
 if(ended||enabled===audioEnabled)return;
 next=0;
 audioEnabled=enabled;
 worker.postMessage({audioEnabled:!!audioEnabled});
}
function enableAudio(){
 if(ended||muted||!starting||!Number(gain.value))return;
 try{
   if(!ac){
     ac=new AudioContext({latencyHint:'interactive'});
     ac.onstatechange=updateAudio;
     volume=ac.createGain();volume.gain.value=0;volume.connect(ac.destination);
   }
   // USB controllers don't necessarily deliver a browser activation event.
   // Start immediately in the launcher and never delay boot waiting for audio.
   if(ac.state!=='running')ac.resume().then(updateAudio,updateAudio);
 }catch(e){console.warn('Audio unavailable',e.message)}
 updateAudio();
}
for(const event of ['keydown','pointerdown','pointerup'])listen(window,event,e=>{
 if(e.target!==sound&&ac?.state!=='running')enableAudio();
},true);
listen(document,'visibilitychange',updateAudio);
const msg=text=>{$('#msg').hidden=!text;$('#msg').textContent=text};
function dispose(){
 if(ended)return;
 ended=true;
 lifetime.abort();
 clearTimeout(sleepTimer);
 resize?.disconnect();
 worker.terminate();
 if(ac){ac.onstatechange=null;ac.close()}
 for(const b of padButtons){
   b.classList.remove('down');
   b.onpointerdown=b.onpointermove=b.onlostpointercapture=b.onpointercancel=b.onpointerup=null;
 }
 mode.onchange=sound.onclick=gain.oninput=$('#back').onclick=$('#restart').onclick=$('#full').onclick=null;
 const clean=canvas.cloneNode(false);
 for(const k of Object.keys(clean.dataset))delete clean.dataset[k];
 canvas.replaceWith(clean);
}
function stop(text){
 if(ended)return;
 dispose();
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 exit(text);
}
function send(){
 if(!starting||ended)return;
 const gp=document.hasFocus()&&Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard');
 let pressed=0;
 for(const k of held)pressed|=mask[k];
 for(const k of touch.values())pressed|=mask[k];
 hasPad=!!gp;
 if(gp)for(let i=0;i<standard.length;i++)if(gp.buttons[i]?.pressed)pressed|=standard[i];
 const axes=[0,1,2,3].map(i=>Math.max(0,Math.min(255,Math.round(127.5*(1+(gp?.axes?.[i]||0))))));
 const pad=[(~pressed)&255,(~pressed>>>8)&255,...axes];
 if(last!==pad.join()){last=pad.join();worker.postMessage({pad})}
}
function poll(){if(ended)return;send();requestAnimationFrame(poll)}
for(const ev of ['keydown','keyup'])listen(window,ev,e=>{
 if(!mask[e.code]||ev==='keydown'&&((e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))||e.metaKey||e.altKey||e.ctrlKey||e.target===mode||e.target.type==='range'&&e.code.startsWith('Arrow')))return;
 e.preventDefault();if(ev==='keydown')held.add(e.code);else held.delete(e.code);send();
});
const deck=$('#touch'),padButtons=Array.from(deck.querySelectorAll('[data-key]'));
let sleepTimer;
function wake(){
 clearTimeout(sleepTimer);deck.classList.remove('sleep');
 if(!touch.size)sleepTimer=setTimeout(()=>{if(!touch.size)deck.classList.add('sleep')},4200);
}
function updateTouch(){
 const down=new Set(touch.values());
 for(const b of padButtons)b.classList.toggle('down',down.has(b.dataset.key));
 wake();send();
}
listen(window,'pointerdown',wake,true);
listen(window,'blur',()=>{
 held.clear();touch.clear();last='';worker.postMessage({blur:true});
 for(const b of padButtons)b.classList.remove('down');
 wake();
});
listen(window,'focus',wake);listen(document,'fullscreenchange',wake);
for(const b of padButtons){
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch.set(e.pointerId,b.dataset.key);updateTouch()};
 b.onpointermove=e=>{
  if(!touch.has(e.pointerId))return;
  const t=document.elementFromPoint(e.clientX,e.clientY);
  if(t?.dataset?.key&&t.closest('.group')===b.closest('.group')&&touch.get(e.pointerId)!==t.dataset.key){
   touch.set(e.pointerId,t.dataset.key);updateTouch();
  }
 };
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{if(touch.delete(e.pointerId))updateTouch()};
}
wake();
$('#full').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else $('main').requestFullscreen()};
$('#back').onclick=()=>stop('');
$('#restart').onclick=()=>{
 dispose();
 play(disc,exit);
};
sound.onclick=()=>{
 if(ended)return;
 muted=audioEnabled;
 if(muted){updateAudio();return}
 if(!Number(gain.value))gain.value=lastLevel;
 enableAudio();
};
gain.oninput=()=>{
 if(!Number(gain.value)){updateAudio();return}
 lastLevel=gain.value;muted=false;enableAudio();
};
function scheduleAudio(pcm,hz){
 if(!audioEnabled||ac?.state!=='running'||document.hidden)return;
 const t=ac.currentTime;
 if(next>t+0.40)return;
 // A genuine restart gets the full initial buffer. If one running block arrives late,
 // leave a short cushion without pushing every later sound back a full buffer.
 if(next<t+.001)next=t+(next===0||t-next>.100 ? .120 : .016);
 const n=pcm.length/2,buffer=ac.createBuffer(2,n,hz);
 for(let c=0;c<2;c++){const channel=buffer.getChannelData(c);for(let i=0;i<n;i++)channel[i]=pcm[i*2+c]/32768}
 const voice=ac.createBufferSource();voice.buffer=buffer;voice.connect(volume);voice.start(next);next+=n/hz;
}
worker.onerror=e=>stop(e.message||'Worker stopped. Please restart.');
worker.onmessage=({data:m})=>{
 if(ended)return;
 if(m.shortcut){
   shortcut.hidden=m.shortcut==='hide'||m.shortcut==='done';
   shortcut.disabled=m.shortcut==='busy';
   shortcut.textContent=shortcut.disabled?'Entering code…':'Unlock all';
   if(m.shortcut==='done')canvas.focus({preventScroll:true});
   return;
 }
 if(m.decodeOpus){decodeGroup(m);return}
 if(m.courseProgress!==undefined){
   msg('Loading game… '+m.courseProgress+'%');
 }else if(m.progress!==undefined){
   msg(m.progress===100?'Preparing the game…':'Loading player… '+(m.progress?m.progress+'%':''));
 }else if(m.display){
   if(m.display==='WebGPU'){
     const a=m.adapter;
     const name=a.description||[a.vendor?.toUpperCase(),a.architecture].filter(Boolean).join(' ');
     canvas.dataset.display=m.display;
     $('#status').title='WebGPU display · '+(name||'hardware adapter');
     console.info('[display]', $('#status').title);
   }else{
     useSoftware();
     console.info('[display] Canvas 2D · '+m.reason);
   }
 }else if(m.rgba||m.presented){
   if(m.rgba){
     const {w,h,rgba}=m;
     if(!context)useSoftware();
     if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
     const pixels=new Uint8ClampedArray(rgba.buffer);
     for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
     context.putImageData(new ImageData(pixels,w,h),0,0);
   }else if(canvas.dataset.upload!==m.upload||canvas.dataset.source!==(m.raw?'GS':'RGBA')){
     canvas.dataset.upload=m.upload;
     canvas.dataset.source=m.raw?'GS':'RGBA';
     console.info('[display] '+m.upload+' upload · '+canvas.dataset.source);
   }
   if(m.rgba)worker.postMessage({ack:true});
   canvas.dataset.vs=String(m.vs);
   if(!gotFrame){gotFrame=true;msg('');wake()}
   const now=performance.now();
   // The display may repeat or skip a refresh. Measure game time from guest ticks.
   if(!lastTime||m.vs<lastVs){lastTime=now;lastVs=m.vs}
   if(now-lastTime>=2000){
     const speed=Math.round((m.vs-lastVs)*100000/(60*(now-lastTime)));
     $('#status').textContent=(hasPad?'Controller':matchMedia('(pointer:coarse)').matches?'Touch':'Keyboard')+' · '+speed+'% speed · '+(canvas.dataset.world==='GPU'?'WebGPU world':canvas.dataset.display);
     lastVs=m.vs;lastTime=now;
   }
 }else if(m.pack){$('header small').textContent='SSX Tricky   ·   '+m.pack+' custom textures'}
 else if(m.pcm){scheduleAudio(m.pcm,m.rate);canvas.dataset.audio='1'}
 else if(m.error)stop(String(m.error).split('\n')[0].replace(/^Error: /,''));
 else if(m.code!==undefined)stop(m.code?'The game stopped ('+m.code+').':'Session ended.');
 else if(m.line){
  if(m.line==='[world] First world pass completed'&&canvas.dataset.display==='WebGPU'){
   canvas.dataset.world='GPU';
   console.info(m.line);
  }
  if(m.line.startsWith('[world] CPU fallback')||m.line.includes('[world] device unavailable')){
   canvas.dataset.world='CPU';
   console.info(m.line);
  }
  if(!gotFrame&&m.line.startsWith('Verified'))msg(disc?'Disc verified. Preparing the game…':'Game data verified. Preparing the game…');
  if(!gotFrame&&m.line.startsWith('Mounted'))msg('Starting SSX Tricky…');
  if(m.line.startsWith('[probe]')||m.line.includes('missing function')) console.info(m.line);
 }
};
function begin(){
 starting=true;
 msg(disc?'Checking disc…':'Loading game…');
 enableAudio();
 let screen;
 if(selected==='gpu'&&navigator.gpu&&canvas.transferControlToOffscreen){
   try{screen=canvas.transferControlToOffscreen();transferred=true}
   catch(e){console.info('[display] '+e.message)}
 }
 if(!screen)useSoftware();
 worker.postMessage({disc:disc?[disc]:[],course:disc?'':'full',entry:'ps2EntryRunner',ms:600000,live:true,manual:true,asyncGs:true,raster:navigator.hardwareConcurrency>=8?5:3,screen,size:displaySize()},screen?[screen]:[]);
 if(screen){
   resize=new ResizeObserver(()=>worker.postMessage({screenSize:displaySize()}));
   resize.observe(canvas);
 }
 requestAnimationFrame(poll);
}
listen(window,'pagehide',()=>stop(''));
begin();
}
