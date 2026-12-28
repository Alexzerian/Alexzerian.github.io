// Standard Gamepad positions -> XInput bits. LT/RT use separate analog bytes.
export const padBits=[4096,8192,16384,32768,256,512,0,0,32,16,64,128,1,2,4,8];
const hat=[1,9,8,10,2,6,4,5];
const clamp=v=>Math.max(-1,Math.min(1,Number.isFinite(v)?v:0));
const down=b=>b?.pressed||b?.value>=0.5;

function profile(id,mapping,axes,buttons){
 const sony=/dualsense|dualshock|playstation|054c\b|^wireless controller(?:\s*\(|$)/i.test(id);
 const xbox=/xbox|xinput|x-box|045e\b/i.test(id);
 const dualSense=/dualsense|0ce6|0df2/i.test(id);
 const name=/0df2|dualsense edge/i.test(id)?'DualSense Edge':dualSense?'DualSense':
  /05c4|09cc|0ba0|dualshock\s*4/i.test(id)?'DualShock 4':sony?'PlayStation':xbox?'Xbox':'Gamepad';
 // Some Sony USB drivers expose the HID order instead of Standard Gamepad.
 // Never remap an already normalized browser layout.
 const rawSony=sony&&mapping!=='standard'&&axes>=6&&buttons>=12&&buttons<16;
 // The default layout and all unnamed pads use PlayStation prompts.
 return {name,sony,rawSony,style:xbox?1:2,known:sony||xbox||mapping==='standard'};
}
function stick(out,i,x,y){
 x=clamp(x);y=clamp(y);
 const r=Math.sqrt(x*x+y*y);
 // Preserve direction and reach full tilt without a jump at the boundary.
 const s=r<=0.12?0:32767*Math.min(1,(r-0.12)/0.88)/r;
 out[i]=Math.round(x*s);out[i+1]=Math.round(-y*s);
}
function trigger(b,axis){
 const v=axis==null?(b?.value??0):(clamp(axis)+1)*0.5;
 if(v<=0.02)return b?.pressed?255:0;
 return Math.round(255*Math.min(1,v));
}
function sample(pad,p){
 const b=pad.buttons,a=pad.axes,raw=p.rawSony,out=p.values;
 let mask=0;
 for(let i=0;i<(raw?12:16);i++){
  const index=raw&&i<3?(i+1)%3:i;
  if(down(b[index]))mask|=padBits[i];
 }
 if(raw&&Number.isFinite(a[9])&&Math.abs(a[9])<=1){
  const direction=(a[9]+1)*3.5;
  if(Math.abs(direction-Math.round(direction))<0.1)mask|=hat[Math.round(direction)];
 }
 if(p.sony&&down(b[raw?13:17]))mask|=32; // Touchpad click also works as Back.
 out[0]=mask;
 stick(out,1,a[0],a[1]);
 stick(out,3,a[2],a[raw?5:3]);
 out[5]=trigger(b[6],raw?a[3]:null);
 out[6]=trigger(b[7],raw?a[4]:null);
 out[7]=p.style;
 const hard=out[5]>50||out[6]>50;
 const tilt=Math.max(Math.abs(out[1]),Math.abs(out[2]),Math.abs(out[3]),Math.abs(out[4]))>8500;
 p.edges=mask&~p.last;
 p.intent=p.edges?3:hard&&!p.hard?2:tilt&&!p.tilt?1:0;
 p.last=mask;p.hard=hard;p.tilt=tilt;
}

// One local player. Other USB peripherals can occupy slot zero. Let an
// intentional input take over, without allowing an idle pad to steal it back.
export function gamepads(){
 const slots=[];
 let active=null;
 return function read(pads){
  let choice=null,first=null,current=null;
  for(let i=0;i<Math.max(pads.length,slots.length);i++){
   const pad=pads[i];
   if(!pad||pad.connected===false||!pad.buttons?.length||!pad.axes){slots[i]=null;continue}
   let p=slots[i];
   if(!p||p.id!==pad.id||p.mapping!==pad.mapping){
    p=slots[i]={id:pad.id,mapping:pad.mapping,values:new Int32Array(8),last:0,
     ...profile(pad.id,pad.mapping,pad.axes.length,pad.buttons.length)};
   }
   sample(pad,p);
   if(p===active)current=p;
   if(p.known&&(!first||(!first.sony&&p.sony)))first=p;
   // Unknown HID devices can report a permanently tilted axis or trigger.
   if(!p.known&&!p.edges)continue;
   if(p.intent&&(!choice||p.intent>choice.intent||
      (p.intent===choice.intent&&(p===active||(!choice.sony&&p.sony)))))choice=p;
  }
  active=choice||current||first;
  return active;
 };
}
