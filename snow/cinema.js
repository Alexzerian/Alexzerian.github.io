// The movie can start (and be skipped) while the 3D engine is still loading.
import {pageSound} from './audio.js?v=11';
import {connectController} from './controller.js?v=10';

const byId=id=>document.getElementById(id);
const screen=byId('premiere'),film=byId('film'),play=byId('viewFilm'),speaker=byId('filmSound');
const sound=pageSound(),sliders=[...document.querySelectorAll('.volume input')];
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
const connection=navigator.connection;
let clip='',serial=0,resume=false,fade,wait,stalled=false,forcedMute=false;

function showVolume(){
  const value=Math.round(sound.volume*100);
  for(const input of sliders){
    input.value=value;
    input.style.setProperty('--volume',value+'%');
    input.setAttribute('aria-valuetext',value+' percent');
    input.nextElementSibling.textContent=value+'%';
  }
  try{film.volume=sound.volume}catch{}
  speaker.classList.toggle('muted',film.muted||!value);
  speaker.setAttribute('aria-label',film.muted||!value?'Turn on intro sound':'Mute intro');
  speaker.lastElementChild.textContent=film.muted||!value?'Sound on':'Mute';
}
export function adjustVolume(value){
  sound.setVolume(value);
  if(!screen.hidden&&sound.volume>0&&film.muted)unmute();
  showVolume();
  if(!screen.hidden)showBar();
}
for(const input of sliders){
  input.oninput=()=>adjustVolume(input.valueAsNumber/100);
  input.onchange=()=>{if(input.matches(':focus:not(:focus-visible)'))input.blur()};
}
function showBar(){
  screen.classList.remove('clear');
  clearTimeout(fade);
  if(!film.paused&&!film.muted&&sound.volume)fade=setTimeout(()=>screen.classList.add('clear'),2800);
}
function finish(){
  if(screen.hidden)return;
  serial++;
  clearTimeout(fade);clearTimeout(wait);
  resume=false;stalled=false;
  const focus=screen.contains(document.activeElement);
  screen.hidden=true;
  film.pause();
  // Cancel any speculative byte ranges, especially on mobile connections.
  film.removeAttribute('src');
  film.load();
  if(focus)byId('play').focus({preventScroll:true});
}
function pauseForPlay(){
  play.hidden=false;
  showBar();
}
function start(){
  const ticket=++serial;
  play.hidden=true;
  film.play().catch(async error=>{
    if(ticket!==serial||screen.hidden||document.hidden||error.name==='AbortError')return;
    if(!film.muted&&error.name==='NotAllowedError'){
      // On a first visit a browser can require a gesture for audible playback.
      film.muted=true;showVolume();showBar();
      try{await film.play();return}catch{}
    }
    if(ticket===serial)pauseForPlay();
  });
}
function unmute(){
  forcedMute=false;
  if(!sound.volume)sound.setVolume(.5);
  film.muted=false;
  if(!play.hidden)start();
  showVolume();showBar();
}
function toggle(){
  if(film.muted||!sound.volume)unmute();
  else{forcedMute=true;film.muted=true;showVolume();showBar()}
}
function open(automatic){
  sound.reset();
  screen.hidden=false;
  screen.classList.remove('clear');
  speaker.disabled=false;
  resume=false;
  const phone=matchMedia('(max-width: 800px), (pointer:coarse)').matches||connection?.saveData||
    /(^|-)2g|3g/.test(connection?.effectiveType);
  clip=phone?'phone':'film';
  forcedMute=sound.level!=='all';
  film.muted=forcedMute||sound.volume===0;
  showVolume();
  film.src='/snow/intro/'+clip+'.mp4?v=11';
  if(automatic&&(reduced||connection?.saveData||document.hidden)){
    resume=document.hidden&&!reduced&&!connection?.saveData;
    pauseForPlay();
  }else start();
}
function retry(){
  if(screen.hidden)return;
  clearTimeout(wait);
  if(clip==='phone'){finish();return}
  clip='phone';
  const pos=film.currentTime;
  film.src='/snow/intro/phone.mp4?v=11';
  if(pos>0)film.currentTime=pos;
  start();
}
function buffer(){
  if(stalled||screen.hidden||!play.hidden||film.paused)return;
  stalled=true;
  wait=setTimeout(()=>{
    stalled=false;
    if(!document.hidden&&!film.paused&&film.readyState<3)retry();
  },10000);
}
film.onerror=retry;
film.onended=finish;
film.onwaiting=buffer;
film.onplaying=()=>{
  clearTimeout(wait);
  stalled=false;play.hidden=true;
  showBar();
};
film.onpause=()=>{
  if(!screen.hidden&&!document.hidden&&!film.ended&&!resume&&film.currentSrc)pauseForPlay();
};
film.onclick=()=>{
  if(film.paused)start();
  else if(film.muted&&!forcedMute&&sound.volume)unmute();
  else if(screen.classList.contains('clear'))showBar();
  else film.pause();
};
play.onclick=start;
speaker.onclick=toggle;
byId('filmSkip').onclick=finish;
byId('replayFilm').onclick=()=>open(false);
screen.onpointermove=showBar;
screen.onfocusin=showBar;
document.addEventListener('visibilitychange',()=>{
  if(screen.hidden)return;
  if(document.hidden){
    resume=!film.paused;film.pause();
    clearTimeout(wait);stalled=false;
  }else if(resume){resume=false;start()}
});
addEventListener('keydown',event=>{
  if(screen.hidden||event.ctrlKey||event.metaKey||event.altKey)return;
  const key=event.code;
  if(event.target.matches('input[type="range"]')&&key.startsWith('Arrow'))return;
  if(event.target.matches('button:focus-visible')&&['Space','Enter','NumpadEnter'].includes(key))return;
  const skip=['Escape','Enter','Space','NumpadEnter'].includes(key);
  if(!skip&&key!=='KeyM'&&key!=='KeyP')return;
  event.preventDefault();event.stopImmediatePropagation();
  if(event.repeat)return;
  if(skip)finish();
  else if(key==='KeyM')toggle();
  else if(film.paused)start();
  else film.pause();
},true);

// Keep the same edge detector when loading finishes. A held Cross must
// never skip the movie and also choose Start Game in the next frame.
let route;
const controller=connectController(action=>{
  if(screen.hidden){route?.(action);return}
  if(action==='help')toggle();
  if(action==='left'||action==='right')adjustVolume(sound.volume+(action==='left'?-.05:.05));
  if(action==='accept'&&!play.hidden)start();
  else if(action==='accept'||action==='start'||action==='back')finish();
});
function early(){
  if(route)return;
  if(!screen.hidden)controller();
  requestAnimationFrame(early);
}
export function gameController(handle){
  route=handle;
  return controller;
}
open(true);
early();
