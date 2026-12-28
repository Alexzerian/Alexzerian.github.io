const bits={ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,Enter:16,Backspace:32,KeyQ:256,KeyE:512,Space:4096,KeyX:4096,KeyC:8192,KeyZ:16384,KeyV:32768};
const padBits=[4096,8192,16384,32768,256,512,0,0,32,16,64,128,1,2,4,8];
export function controls(state,checkMovie){
 const touch=document.getElementById('touch');
 let timer;
 const keys=new Set(),pointers=new Map(),latch=new Map();
 function wake(){
   clearTimeout(timer);
   touch.classList.remove('sleep');
   if(!pointers.size)timer=setTimeout(()=>touch.classList.add('sleep'),4000);
 }
 function update(){
   const p=Array.from(navigator.getGamepads?.()||[]).find(Boolean),b=p?.buttons||[],a=p?.axes||[];
   let mask=0;
   for(let k=0;k<16;k++)if(b[k]?.pressed)mask|=padBits[k];
   const pressed=new Set(keys);
   for(const button of pointers.values())pressed.add(button.dataset.key);
   const now=performance.now();
   for(const [code,until] of latch)if(until>now)pressed.add(code);else latch.delete(code);
   for(const k of pressed)mask|=bits[k]||0;
   const axis=k=>Math.round(Math.max(-1,Math.min(1,a[k]||0))*32767);
   const key=k=>pressed.has(k)?1:0;
   const values=[mask,(key("KeyD")-key("KeyA"))*32767||axis(0),(key("KeyW")-key("KeyS"))*32767||-axis(1),axis(2),-axis(3),255*(key("ShiftLeft")||b[6]?.value||0),255*(key("ShiftRight")||b[7]?.value||0),1];
   for(let i=0;i<8;i++)Atomics.store(state,i,values[i]);
   checkMovie(mask);
 }
 const release=e=>{
   const button=pointers.get(e.pointerId);
   if(!button)return;
   pointers.delete(e.pointerId);button.classList.remove('down');wake();update();
 };
 window.addEventListener('pointerdown',wake,true);
 touch.addEventListener('pointerdown',e=>{
   const button=e.target.closest('button');
   if(!button)return;
   e.preventDefault();button.setPointerCapture(e.pointerId);pointers.set(e.pointerId,button);
   // A screen tap may start and finish between two Xbox input polls.
   latch.set(button.dataset.key,performance.now()+95);
   button.classList.add('down');wake();update();
 });
 for(const type of ['pointerup','pointercancel','lostpointercapture'])touch.addEventListener(type,release);
 touch.oncontextmenu=e=>e.preventDefault();
 window.addEventListener("keydown",e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,button'))return;
  if(bits[e.code])e.preventDefault();keys.add(e.code);update();
 });
 window.addEventListener("keyup",e=>{keys.delete(e.code);update()});
 window.addEventListener("blur",()=>{keys.clear();latch.clear();for(const b of pointers.values())b.classList.remove('down');pointers.clear();wake();update()});
 wake();
 function poll(){update();requestAnimationFrame(poll)}poll();
}
