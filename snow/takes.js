// One frame clock governs body, board and the associated speech cue.
// The original controls store three-byte floats and overlap each pair of
// curves by one frame. Reading those endpoints twice makes long takes drift.
export function motionBank(buffer){
  const data=new DataView(buffer);
  const magic=data.getUint32(0),channels=magic===0x46414345?89:66;
  if(magic!==0x46414345&&magic!==0x504f5345)throw Error('Motion data missing');
  const n=data.getUint32(4,true),stride=4+4*channels,base=8+stride*n;
  if(base>=buffer.byteLength)throw Error('Incomplete motion table');
  const f=new Float32Array(1),bits=new Uint32Array(f.buffer);
  function shortFloat(p){
    bits[0]=data.getUint32(p-1,true)&0xffffff00;
    return f[0];
  }
  function curve(p,out,column,start=0,limit=out.length/channels){
    const tag=data.getUint16(p,true),kind=tag&15,count=tag>>>4;
    p+=2;
    if(kind===5){
      for(let i=0;i<count;i++){
        const length=data.getUint16(p,true)>>>4;
        p=curve(p,out,column,start,Math.min(limit,start+length));
        start+=length-1;
      }
    }else if(kind<=4){
      // Flat and linear tracks can be shared between takes of different lengths.
      const coeff=[];
      for(let k=0;k<=kind;k++,p+=3)coeff.push(shortFloat(p));
      for(let i=start;i<limit;i++){
        let v=coeff[0];
        for(let k=1;k<=kind;k++)v=v*(i-start)+coeff[k];
        out[i*channels+column]=v;
      }
    }else if(kind===6||kind===7){
      const low=shortFloat(p),scale=shortFloat(p+3);
      p+=6;
      for(let i=start;i<limit;i++){
        const j=Math.min(count-1,i-start);
        out[i*channels+column]=low+scale*(kind===6?data.getUint8(p+j):data.getUint16(p+j*2,true));
      }
      p+=count*(kind===6?1:2);
    }else throw Error('Unknown motion curve');
    return p;
  }
  return Array.from({length:n},(_,i)=>{
    const header=8+stride*i,frames=data.getUint16(header,true),cue=data.getUint16(header+2,true);
    let values;
    function decode(){
      if(!values){
        values=new Float32Array(frames*channels);
        for(let k=0;k<channels;k++)curve(base+data.getUint32(header+4+4*k,true),values,k);
      }
      return values;
    }
    return {frames,channels,cue:cue===65535?null:cue/30,duration:(frames-1)/30,decode};
  });
}
let booth;
export async function loadBooth(){
  const r=await fetch('/snow/booth.bin?v=d14af8c6cb');
  if(!r.ok)throw Error('Selection room motions unavailable');
  booth=motionBank(await r.arrayBuffer());
  if(booth.length!==72)throw Error('Incomplete rider motions');
}
export const boothTake=(i,part)=>booth?.[i*6+part];

export function sampleMotion(clip,time,loop,out){
  const {channels}=clip,end=clip.frames-1,frame=Math.max(0,loop&&end?(time*30)%end:Math.min(end,time*30));
  const first=Math.floor(frame),a=first*channels,b=Math.min(end,first+1)*channels;
  const k=frame-first,v=clip.decode();
  for(let i=0;i<Math.min(out.length,channels);i++)out[i]=v[a+i]+k*(v[b+i]-v[a+i]);
  return out;
}
