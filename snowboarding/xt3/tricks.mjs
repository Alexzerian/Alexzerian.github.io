// Decode short Xbox Trick Book videos in native display order and return
// them in the same BC1 texture layout used by the game.
function bc1(pix,w,h,out){
  let at=0;
  for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
    let min=1e9,max=-1e9,a=0,b=0;
    const base=4*(y*w+x);
    for(let j=0;j<16;j++){
      const p=base+4*((j>>2)*w+(j&3)),v=pix[p]*3+pix[p+1]*6+pix[p+2];
      if(v<min){min=v;a=p}
      if(v>max){max=v;b=p}
    }
    let c0=((pix[b]&248)<<8)|((pix[b+1]&252)<<3)|(pix[b+2]>>3);
    let c1=((pix[a]&248)<<8)|((pix[a+1]&252)<<3)|(pix[a+2]>>3);
    if(c0<c1){const c=c1;c1=c0;c0=c;const z=a;a=b;b=z}
    let mask=0;
    if(c0!==c1){
      const r=pix[b],g=pix[b+1],bl=pix[b+2];
      const dr=pix[a]-r,dg=pix[a+1]-g,db=pix[a+2]-bl;
      const d=dr*dr+dg*dg+db*db;
      for(let j=0;j<16;j++){
        const p=base+4*((j>>2)*w+(j&3));
        const t=6*((pix[p]-r)*dr+(pix[p+1]-g)*dg+(pix[p+2]-bl)*db);
        mask|=(t<d?0:t<3*d?2:t<5*d?3:1)<<(2*j);
      }
    }
    out[at++]=c0;out[at++]=c0>>>8;out[at++]=c1;out[at++]=c1>>>8;
    out[at++]=mask;out[at++]=mask>>>8;out[at++]=mask>>>16;out[at++]=mask>>>24;
  }
}

export function trickFrames(raw){
 const view=new DataView(raw),packets=[],frames=new Map();
 let start=0;
 for(let p=32;p<raw.byteLength;){
  const n=view.getUint32(p,true);p+=12;
  const key=(view.getUint8(p)&4)===0;
  if(key)start=packets.length;
  packets.push({data:new Uint8Array(raw,p,n),start,key});p+=n;
 }
 return async index=>{
  if(frames.has(index))return frames.get(index);
  const first=packets[index].start,queue=[];
  let error;
  const decoder=new VideoDecoder({output:f=>queue.push(f),error:e=>{error=e}});
  try{
   decoder.configure({codec:'vp09.00.10.08',codedWidth:128,codedHeight:128,hardwareAcceleration:'prefer-software',optimizeForLatency:true});
   for(let i=first;i<packets.length&&packets[i].start===first;i++){
    const {key,data}=packets[i];
    decoder.decode(new EncodedVideoChunk({type:key?'key':'delta',timestamp:i,data}));
   }
   await decoder.flush();
   if(error)throw error;
   const tmp=new Uint8Array(128*128*4);
   for(const pic of queue){
    const result=new Uint8Array(8192);
    await pic.copyTo(tmp,{format:'RGBA'});bc1(tmp,128,128,result);
    frames.set(pic.timestamp,result);
   }
   if(!frames.has(index))throw Error('Missing trick preview frame');
   return frames.get(index);
  }finally{if(decoder.state!=='closed')decoder.close();for(const f of queue)f.close()}
 }
}
