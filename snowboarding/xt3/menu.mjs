import {play} from './play.mjs';
const $=id=>document.getElementById(id);
const course=$('course'), guide=$('guide'), msg=$('msg');
$('help').onclick=()=>guide.showModal();
$('full').onclick=async()=>{
 try{
   if(document.fullscreenElement)await document.exitFullscreen();
   else await document.querySelector('main').requestFullscreen();
   $('game').focus();
 }catch{$('status').textContent='Fullscreen unavailable'}
};
function failed(error){
 console.error(error);
 msg.hidden=false;msg.className='error';
 msg.textContent=error.message||'Chrome could not start the game. Reload to try again.';
 $('status').textContent='Paused';
}
function launch(){
 // Autoplay needs a running audio context. Reuse it for both movies
 // and the game, and leave a single gesture available for first visits.
 const audio=new AudioContext({sampleRate:48000});
 let started=false,padDown=false;
 function start(){
  if(started||guide.open)return;
  // Some browsers accept a controller for gameplay but still require
  // a tap/key for audio. Don't start a silent engine behind the button.
  if(audio.state!=='running'){audio.resume().then(check,failed);return}
  started=true;
  audio.onstatechange=null;
  course.onclick=null;
  course.hidden=true;course.disabled=true;
  msg.textContent='Starting…';msg.hidden=false;
  window.removeEventListener('keydown',key);
  play(audio).catch(failed);
 }
 function key(e){
   if(guide.open||e.repeat||e.target.matches('a,button:not(#course),select,input'))return;
   if(e.code==='Enter'||e.code==='Space'){e.preventDefault();start()}
 }
 function pad(){
   if(started)return;
   const p=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
   const down=!!(p?.buttons[0]?.pressed||p?.buttons[9]?.pressed);
   if(down&&!padDown)start();
   padDown=down;
   if(!started)requestAnimationFrame(pad);
 }
 function check(){if(audio.state==='running')start()}
 course.onclick=start;
 window.addEventListener('keydown',key);
 audio.onstatechange=check;
 guide.onclose=check;
 check();
 setTimeout(()=>{
   if(started)return;
   msg.hidden=true;
   course.hidden=false;course.disabled=false;
   $('status').textContent='Single player';
   pad();
 },120);
}
// A new service worker cannot isolate an already loaded document. Navigate
// once after activation. Keep a guard on this history entry even if storage
// is disabled so a blocked worker never causes a reload loop.
async function prepare() {
  if (!isSecureContext || !('serviceWorker' in navigator) ||
      !window.DecompressionStream || !window.WebAssembly?.compileStreaming) {
    throw Error('Open this page in Chrome over HTTPS to use OpenTricky.');
  }
  const url = new URL(location.href);
  // Use a distinct return URL so Chrome cannot reuse the PS2 isolation redirect.
  const attempted = url.searchParams.get('threads') === 'xbox3';
  if (url.searchParams.has('threads')) {
    url.searchParams.delete('threads');
    history.replaceState(null, '', url);
  }
  const workerURL=new URL('./isolate.js?xbox=3',location.href).href;
  const oldWorker=navigator.serviceWorker.controller?.scriptURL;
  if (crossOriginIsolated && window.SharedArrayBuffer && (!oldWorker||oldWorker===workerURL)) {
    navigator.serviceWorker.getRegistration().then(reg=>reg?.update()).catch(()=>{});
    return launch();
  }
  if (attempted) {
    throw Error('Enable site data for Snowboarding and reload Chrome to use OpenTricky.');
  }
  await navigator.serviceWorker.register(workerURL, {updateViaCache: 'none'});
  await navigator.serviceWorker.ready;
  if(navigator.serviceWorker.controller?.scriptURL!==workerURL){
    await new Promise(resolve=>{
      const id=setTimeout(resolve,3000);
      navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(id);resolve()},{once:true});
    });
  }

  url.searchParams.set('threads','xbox3');
  location.replace(url);
}
prepare().catch(failed);
