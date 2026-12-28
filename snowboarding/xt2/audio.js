class Mixer extends AudioWorkletProcessor {
 constructor({processorOptions:{buffer,offset}}){
  super();this.state=new Int32Array(buffer,offset,36);this.audio=new Int16Array(buffer,offset+144,16384);
  this.hits=0;this.peak=0;this.missing=0;this.playing=false;this.level=0;this.min=8192;
  this.tail=new Float32Array(4);
 }
 // The Xbox voice cursor advances in blocks of 32. On a late mixer
 // tick it can splice two unrelated samples together. Repair only an
 // isolated step at that exact boundary, leaving normal attacks intact.
 smooth(out,ch,first,n){
  for(let i=first;i+12<n;i+=32){
   const before=i?out[i-1]:this.tail[ch],jump=Math.abs(out[i]-before);
   if(jump<0.085)continue;
   const prev=i>1?out[i-2]:this.tail[ch+2];
   if(jump<4*Math.max(Math.abs(before-prev),Math.abs(out[i+1]-out[i])))continue;
   const step=out[i]-before;
   for(let j=0;j<12;j++){
    const t=j/12;
    out[i+j]-=step*(1-t)*(1-t)*(1+2*t);
   }
  }
  this.tail[ch]=out[n-1];this.tail[ch+2]=out[n-2];
 }
 process(inputs,outputs) {
  const [left,right]=outputs[0],state=this.state;
  let rd=Atomics.load(state,35)>>>0;
  const count=(Atomics.load(state,34)-rd)>>>0;
  if(count>=3200)this.playing=true;
  if(!this.playing)return true;
  this.min=Math.min(this.min,count);
  const n=Math.min(left.length,count),first=(-rd)&31;
  for(let i=0;i<n;i++,rd++){
    const p=(rd&8191)*2;
    // Ramp only on initial playback and the last 1.3 ms before silence.
    this.level=Math.min(64,this.level+1,count-i-1);
    left[i]=this.audio[p]*this.level/2097152;right[i]=this.audio[p+1]*this.level/2097152;
  }
  if(n>1){
   this.smooth(left,0,first,n);this.smooth(right,1,first,n);
  }
  for(let i=0;i<n;i++){
    this.peak=Math.max(this.peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  Atomics.store(state,35,rd);
  Atomics.notify(state,35,1);
  if(n<left.length){this.missing++;this.playing=false;this.level=0;this.tail.fill(0);}
  if(++this.hits%1500==0){this.port.postMessage({peak:this.peak,gaps:this.missing,min:this.min});this.peak=this.missing=0;this.min=8192;}
  return true;
 }
}
registerProcessor('xbox-mixer',Mixer);
