class Mixer extends AudioWorkletProcessor {
 constructor({processorOptions:{buffer,offset}}){
  super();this.state=new Int32Array(buffer,offset,36);this.audio=new Int16Array(buffer,offset+144,16384);
  this.hits=0;this.peak=0;this.missing=0;this.playing=false;
 }
 process(inputs,outputs) {
  const [left,right]=outputs[0],state=this.state;
  let rd=Atomics.load(state,35)>>>0;
  const count=(Atomics.load(state,34)-rd)>>>0;
  if(count>=1024)this.playing=true;
  if(!this.playing)return true;
  const n=Math.min(left.length,count);
  for(let i=0;i<n;i++,rd++){
    const p=(rd&8191)*2;
    left[i]=this.audio[p]/32768;right[i]=this.audio[p+1]/32768;
    this.peak=Math.max(this.peak,Math.abs(left[i]),Math.abs(right[i]));
  }
  Atomics.store(state,35,rd);
  if(n<left.length){this.missing++;this.playing=false;}
  if(++this.hits%1500==0){this.port.postMessage({peak:this.peak,gaps:this.missing});this.peak=this.missing=0;}
  return true;
 }
}
registerProcessor('xbox-mixer',Mixer);
