// Independent of the emulation thread: WebCodecs delivers presentation
// frames asynchronously. Limit read-ahead to a handful of pictures.
let movies,previews,signal,output,active;
const reader = new FileReaderSync();
class Clip {
  constructor(type,id,frame) {
    this.type=type;this.id=id;
    const movie=type==='movie';
    this.raw=reader.readAsArrayBuffer((movie?movies:previews)[id]);
    const dv=new DataView(this.raw);
    this.width=dv.getUint16(12,true);this.height=dv.getUint16(14,true);
    this.items=[];this.frames=new Map();
    this.next=0;this.wanted=frame;
    for (let p=32;p<dv.byteLength;) {
      const length=dv.getUint32(p,true);
      p+=12;
      const key=movie?dv.getUint8(p+2)===10:(dv.getUint8(p)&4)===0;
      if(key && this.items.length<=frame)this.next=this.items.length;
      this.items.push({p,length,key});
      p+=length;
    }
    this.decoder=new VideoDecoder({
      error:e=>{this.error=e;this.wake?.()},
      output:f=>{
        if(f.timestamp<this.wanted)f.close();
        else this.frames.set(f.timestamp,f);
        this.wake?.();
      }
    });
    this.decoder.configure({codec:movie?'av01.0.05M.08':'vp09.00.10.08',
      codedWidth:this.width,codedHeight:this.height,hardwareAcceleration:'prefer-software',optimizeForLatency:true});
  }
  close(){
    if(this.decoder.state!=='closed')this.decoder.close();
    for(const f of this.frames.values())f.close();
    this.frames.clear();
  }
  async take(i){
    if(i>=this.items.length)throw Error('Invalid picture index');
    this.wanted=i;
    while(this.next<Math.min(this.items.length,i+10)){
      const {p,length,key}=this.items[this.next];
      this.decoder.decode(new EncodedVideoChunk({type:key?'key':'delta',timestamp:this.next++,
        data:new Uint8Array(this.raw,p,length)}));
      if(this.next===this.items.length)this.decoder.flush().catch(e=>{this.error=e;this.wake?.()});
    }
    while(!this.frames.has(i)){
      if(this.error)throw this.error;
      await new Promise(r=>this.wake=r);
      this.wake=null;
    }
    const pic=this.frames.get(i);
    this.frames.delete(i);
    this.wanted=i+1;
    try {
      const pixels=this.type==='movie'?output:(this.tmp??=new Uint8Array(this.width*this.height*4));
      if(pic.displayWidth!==this.width||pic.displayHeight!==this.height)throw Error('Unexpected frame size');
      await pic.copyTo(pixels,{format:'RGBA'});
      if(this.type==='preview')bc1(pixels,this.width,this.height,output);
    }finally{pic.close()}
  }
}

// The menu uploads 4x4 texture blocks directly. Choose the dominant
// diagonal of the tile and fit each pixel to its two RGB565 endpoints.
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
onmessage=async({data})=>{
  if(data.shared){
    ({movies,previews}=data);
    signal=new Int32Array(data.shared,0,1);
    output=new Uint8Array(data.shared,4);return;
  }
  const {type,id,frame}=data;
  try{
    if(active?.id!==id||active.type!==type||active.wanted!==frame){
      active?.close();active=new Clip(type,id,frame);
    }
    await active.take(frame);
    Atomics.store(signal,0,1);
  }catch(e){
    console.error('Video frame '+type+' '+id+' '+frame+': '+e.message);
    Atomics.store(signal,0,-1);
  }finally{Atomics.notify(signal,0)}
};
