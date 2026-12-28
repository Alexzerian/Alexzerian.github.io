import {play} from './play.mjs';
const $=id=>document.getElementById(id);
const lobby=$('lobby'),course=$('course'),all=$('all'),hint=$('hint'),guide=$('guide');
let current=course;
function select(item){
 current=item;
 for(const node of [course,all])node.setAttribute('aria-current',String(node===current));
 hint.textContent=item===all?'All riders and courses unlocked':'Single player · 10 courses · 12 riders';
}
function notice(message){$('problem').textContent=message;$('problem').hidden=false}
function begin(item){
 if(guide.open||lobby.hidden||item.disabled)return;
 lobby.hidden=true;$('session').hidden=false;
 play(item===all).catch(e=>{console.error(e);$('msg').textContent=e.message});
}
for(const button of [course,all]){
 button.onclick=()=>begin(button);button.onfocus=button.onpointerenter=()=>select(button);
}
$('help').onclick=()=>guide.showModal();
document.addEventListener('keydown',e=>{
 if(lobby.hidden||guide.open||course.disabled||e.repeat)return;
 if(e.code==='ArrowUp'||e.code==='ArrowDown'){e.preventDefault();select(current===course?all:course);return}
 if((e.code==='Enter'||e.code==='Space')&&!e.target.matches('a,button:not(#course,#all)')){e.preventDefault();begin(current)}
});
let held=false;
function gamepad(){
 if(lobby.hidden)return;
 const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
 if(pad){
  const confirm=pad.buttons[0]?.pressed||pad.buttons[9]?.pressed;
  const move=pad.buttons[12]?.pressed||pad.buttons[13]?.pressed||Math.abs(pad.axes[1])>.55;
  if(!held&&!guide.open){
   if(confirm)begin(current);else if(move)select(current===course?all:course);
  }
  held=confirm||move;
 }
 requestAnimationFrame(gamepad);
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
  const attempted = url.searchParams.get('threads') === 'xbox';
  if (url.searchParams.has('threads')) {
    url.searchParams.delete('threads');
    history.replaceState(null, '', url);
  }
  const workerURL=new URL('./isolate.js?xbox=1',location.href).href;
  const oldWorker=navigator.serviceWorker.controller?.scriptURL;
  if (crossOriginIsolated && window.SharedArrayBuffer && (!oldWorker||oldWorker===workerURL)) {
    course.disabled=all.disabled=false;
    select(current);
    let restart;try{restart=sessionStorage.getItem('xt-restart');sessionStorage.removeItem('xt-restart')}catch{}
    if(restart)begin(restart==='all'?all:course);
    else gamepad();
    navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(()=>{});
    return;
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
  if (lobby.hidden) return;
  url.searchParams.set('threads','xbox');
  location.replace(url);
}
prepare().catch(e => {
  hint.textContent = 'Player unavailable';
  notice(e.message.startsWith('Open this') || e.message.startsWith('Enable site') ?
    e.message : 'Chrome needs permission to run a service worker. Allow site data and reload to use OpenTricky.');
});
