import * as T from 'three';

import {irisField} from './iris.js';

const fields=[];
export const irisReady=new Promise(resolve=>{
  // Work while the car, skin and city light are loading. A page that blocks
  // workers can build exactly the same fields on demand.
  let worker,timeout;
  function finish(){
    clearTimeout(timeout);
    worker?.terminate();
    resolve();
  }
  try {
    worker=new Worker(new URL('./iris.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>{
      fields.push(...data);
      finish();
    };
    worker.onerror=e=>{e.preventDefault();finish()};
    timeout=setTimeout(finish,4500);
  } catch { finish(); }
});

export function stroma(green,right){
  const slot=(green?2:0)+(right?1:0);
  const {texels,width,height}=fields[slot]??irisField(green,right);
  const t=new T.DataTexture(texels,width,height);
  t.wrapS=T.RepeatWrapping;
  t.generateMipmaps=true;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;
  t.needsUpdate=true;
  return t;
}


// A sparse network in the conjunctiva, independent of the iris. The branches
// taper towards the centre. One channel is enough for both characters.
let capillaries;
export function vessels(){
  if(capillaries)return capillaries;
  const width=1024,height=512,scale=width/32;
  const density=new Uint8Array(width*height);
  let seed=147;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function mark(x,y,r,alpha){
    x=x*scale+width*.5;y=y*scale+height*.5;
    const size=Math.ceil(r*1.95);
    for(let j=Math.max(0,Math.floor(y)-size);j<=y+size&&j<height;j++){
      for(let i=Math.max(0,Math.floor(x)-size);i<=x+size&&i<width;i++){
        const q=((x-i)**2+(y-j)**2)/(r*r);
        const k=i+width*j;
        density[k]=Math.max(density[k],Math.round(255*alpha*(.79*Math.exp(-q)+.21*Math.exp(-q*.23))));
      }
    }
  }
  function vein(x,y,targetX,targetY,r,alpha,branch){
    const steps=Math.ceil(Math.hypot(x-targetX,y-targetY)*scale*1.47);
    let dir=0,phase=rand()*6.28;
    for(let i=0;i<steps;i++){
      const t=i/steps;
      if(i%5===0)dir=dir*.54+(rand()-.5)*.96;
      const theta=Math.atan2(targetY-y,targetX-x)+dir+.27*Math.sin(63*t+phase);
      x+=Math.cos(theta)*.023;
      y+=Math.sin(theta)*.023;
      mark(x,y,Math.max(.48,r*(1-t*.62)),alpha*(1-t**3));
      if(branch&&i%21===0&&i>12&&t<.76&&rand()<.39){
        const angle=theta+(.47+.47*rand())*(rand()<.5?1:-1),length=(.85+2.9*rand())*(1-.5*t);
        vein(x,y,x+length*Math.cos(angle),y+length*Math.sin(angle),.67*r,alpha*.66,false);
      }
    }
  }
  for(const side of [-1,1]){
    for(let j=0;j<13;j++){
      const y=-6+j+rand();
      vein(side*(12.6+rand()*1.8),y,side*(3.1+6.7*rand()),y*.7+4*rand()-2,
        .91+rand()**2*1.48,.34+rand()*.58,true);
    }
    for(let j=0;j<7;j++){
      const x=-11+j*3.5;
      vein(x,side*7.35,x*.61+rand()*2.3,side*(.92+3.82*rand()),1+rand(),.33+rand()*.4,true);
    }
  }
  capillaries=new T.DataTexture(density,width,height,T.RedFormat);
  capillaries.minFilter=T.LinearMipmapLinearFilter;
  capillaries.magFilter=T.LinearFilter;
  capillaries.generateMipmaps=capillaries.needsUpdate=true;
  return capillaries;
}
