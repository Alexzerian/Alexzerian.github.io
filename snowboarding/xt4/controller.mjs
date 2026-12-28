import {gamepads,padBits as masks} from './gamepad.mjs';
const bits={ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,Enter:16,Backspace:32,KeyQ:256,KeyE:512,Space:4096,KeyX:4096,KeyC:8192,KeyZ:16384,KeyV:32768,ShiftLeft:0,ShiftRight:0,KeyA:0,KeyD:0,KeyW:0,KeyS:0};
const xbox=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS','↑','↓','←','→'];
const ps=['✕','○','□','△','L1','R1','L2','R2','Create / Share','Options','L3','R3','↑','↓','←','→'];
const $=id=>document.getElementById(id);
// Clear gameplay while retaining the displayed controller's icon style.
const neutral=new Int32Array(7);

export function controls(start){
 const touch=$('touch'),guide=$('guide'),read=gamepads();
 const keys=new Set(),pointers=new Map(),latch=new Map();
 const values=new Int32Array(8),holds=new Float64Array(16);
 let timer,state,movie,pad=null,active=false,blocked=0,focused=true,frame=0;
 let denied=false,guideValue='';
 function wake(){
   clearTimeout(timer);
   touch.classList.remove('sleep');
   if(!pointers.size)timer=setTimeout(()=>touch.classList.add('sleep'),4000);
 }
 function legend(usePad){
   active=!!(usePad&&pad);
   $('keys').hidden=active;
   $('psKeys').hidden=!active||pad.style!==2;
   $('xboxKeys').hidden=!active||pad.style!==1;
   $('padName').hidden=!pad;
   $('padLabel').textContent=pad?.name||'';
   $('padCheck').textContent=pad?pad.name+' connected':denied?'Gamepad access unavailable':'Press a button to connect';
 }
 function testPad(){
   let text='';
   if(pad){
     const names=pad.style===2?ps:xbox,v=pad.values,labels=[];
     for(let i=0;i<masks.length;i++){
       if(i===6||i===7){
         if(v[i-1])labels.push(names[i]+' '+Math.round(v[i-1]*100/255)+'%');
       }else if(v[0]&masks[i])labels.push(names[i]);
     }
     if(v[1]||v[2])labels.push('Left stick');
     if(v[3]||v[4])labels.push('Right stick');
     text=labels.join(' + ')||'Ready';
   }
   if(guideValue!==text){$('padTest').textContent=text;guideValue=text}
 }
 function write(v){
   if(!state)return;
   for(let i=0;i<v.length;i++)if(Atomics.load(state,i)!==v[i])Atomics.store(state,i,v[i]);
 }
 const key=k=>keys.has(k)?1:0;
 function update(){
   if(!state)return;
   if(!focused||document.hidden||guide.open){write(neutral);return}
   const v=pad?.values||neutral,now=performance.now();
   let mask=v[0]&~blocked,lt=v[5],rt=v[6];
   for(let i=0;i<holds.length;i++)if(holds[i]>now)mask|=1<<i;
   for(const k of keys)mask|=bits[k];
   if(key('ShiftLeft'))lt=255;
   if(key('ShiftRight'))rt=255;
   for(const [k,until] of latch){
     if(now>=until){latch.delete(k);continue}
     if(k==='ShiftLeft')lt=255;
     else if(k==='ShiftRight')rt=255;
     else mask|=bits[k];
   }
   values[0]=mask;
   values[1]=(key('KeyD')-key('KeyA'))*32767||v[1];
   values[2]=(key('KeyW')-key('KeyS'))*32767||v[2];
   values[3]=v[3];values[4]=v[4];values[5]=lt;values[6]=rt;
   values[7]=active?v[7]:2;
   write(values);
   movie(mask);
 }
 function clear(){
   keys.clear();latch.clear();holds.fill(0);
   for(const b of pointers.values())b.classList.remove('down');
   pointers.clear();blocked=pad?.last||0;
   write(neutral);
 }
 function poll(){
   frame=requestAnimationFrame(poll);
   if(!focused||document.hidden)return;
   let list;
   try{list=navigator.getGamepads?.()||[]}catch{denied=true;list=[]}
   const next=read(list);
   if(next!==pad){
     pad=next;blocked=0;holds.fill(0);
     legend(!!pad);
     if(!pad)wake();
   }else if(pad?.intent&&!active)legend(true);
   if(pad?.intent&&!pointers.size)touch.classList.add('sleep');
   const mask=pad?.last||0;
   blocked&=mask;
   if(guide.open){
     testPad();blocked=mask;
     if(pad?.edges&0x2020)guide.close();
     return;
   }
   // Allow the same pad to launch and play. Do not forward the launch
   // press to the first menu or the movie skip handler.
   if(!state){
     blocked=mask;
     if(pad?.edges&0x1010)start(true);
     return;
   }
   // At high display refresh rates an entire tap can fit between two game
   // ticks. Hold only the digital edges briefly. Sticks and triggers stay live.
   const edge=(pad?.edges||0)&~blocked;
   if(edge){
     const until=performance.now()+34;
     for(let i=0;i<16;i++)if(edge&(1<<i))holds[i]=until;
   }
   update();
 }
 const release=e=>{
   const button=pointers.get(e.pointerId);
   if(!button)return;
   pointers.delete(e.pointerId);
   const k=button.dataset.key;
   if(![...pointers.values()].includes(button)){
     button.classList.remove('down');
     const until=Number(button.dataset.until);
     if(until>performance.now()&&e.type==='pointerup')latch.set(k,until);
     else latch.delete(k);
   }
   wake();update();
 };
 window.addEventListener('pointerdown',wake,true);
 touch.addEventListener('pointerdown',e=>{
   const button=e.target.closest('button');
   if(!button)return;
   if(active)legend(false);
   e.preventDefault();button.setPointerCapture(e.pointerId);pointers.set(e.pointerId,button);
   button.dataset.until=String(performance.now()+95);
   latch.set(button.dataset.key,Infinity);
   button.classList.add('down');wake();update();
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])touch.addEventListener(type,release);
 touch.oncontextmenu=e=>e.preventDefault();
 window.addEventListener('keydown',e=>{
  if(!state||guide.open||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,button,select,a')||!Object.hasOwn(bits,e.code))return;
  if(active&&!e.repeat)legend(false);
  e.preventDefault();keys.add(e.code);update();
 });
 window.addEventListener('keyup',e=>{keys.delete(e.code);update()});
 window.addEventListener('blur',()=>{focused=false;clear()});
 window.addEventListener('focus',()=>{focused=true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 window.addEventListener('pagehide',clear);
 $('help').addEventListener('click',clear);
 guide.addEventListener('close',()=>{if(state)$('game').focus()});
 wake();frame=requestAnimationFrame(poll);
 return {
   attach(io,checkMovie){state=io;movie=checkMovie;Atomics.store(io,7,2);update()},
   stop(){cancelAnimationFrame(frame);clear();state=null}
 };
}
