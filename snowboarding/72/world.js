// The game worker owns the WebGPU device. The GS pthread sends one complete
// world pass and waits on a four-byte signal in shared Wasm memory. Keep the
// readback mapped here until the caller explicitly accepts the result.
export async function createWorld(device,stats,report){
 const source=await fetch(new URL('./world.wgsl',import.meta.url));
 if(!source.ok)throw Error('World shader unavailable');
 const code=await source.text();
 if(!code)return null;
 const acceptsCompact=code.includes('// SSX compact materials v1');
 // A driver that cannot compile this shader can still present CPU frames.
 // Keep errors local rather than triggering the display's device-loss path.
 device.pushErrorScope('validation');
 let pipeline;
 try{
  pipeline=await device.createComputePipelineAsync({
   label:'GS world raster',layout:'auto',
   compute:{module:device.createShaderModule({code}),entryPoint:'main'}
  });
 }finally{
  const failure=await device.popErrorScope();
  if(failure)throw Error(failure.message);
 }
 const limit=Math.min(device.limits.maxStorageBufferBindingSize,device.limits.maxBufferSize);
 let input,output,readback,bindings,inBytes=0,outBytes=0,job=null,closed=false;
 // Reuse a small pool of mappable upload buffers. The two CPU ranges
 // (all primitives/tiles and the original color+depth) are fully copied
 // before the proxy returns. Only the GPU owns a buffer while it is in
 // transit. Remap it for the next pass without blocking result readback.
 let mapped=null,waiting=0,disabled=false;
 function batch(encoder,src,targets){
  const bytes=src.byteLength+targets.byteLength;
  const allocation=Math.ceil(bytes/65536)*65536;
  if(disabled||allocation>device.limits.maxBufferSize||
     typeof GPUBufferUsage==='undefined'||typeof GPUMapMode==='undefined'||
     !GPUBufferUsage.MAP_WRITE||!GPUMapMode.WRITE||typeof encoder.copyBufferToBuffer!=='function')return null;
  let buffer=mapped;
  mapped=null;
  if(buffer&&buffer.size<bytes){buffer.destroy();buffer=null}
  if(!buffer){
   if(waiting>=2)return null;
   buffer=device.createBuffer({label:'GS upload',size:allocation,
     usage:GPUBufferUsage.MAP_WRITE|GPUBufferUsage.COPY_SRC,mappedAtCreation:true});
  }
  try{
   const words=new Uint32Array(buffer.getMappedRange(0,bytes));
   words.set(src);words.set(targets,src.length);
   buffer.unmap();
   encoder.copyBufferToBuffer(buffer,0,input,0,src.byteLength);
   encoder.copyBufferToBuffer(buffer,src.byteLength,output,0,targets.byteLength);
   return buffer;
  }catch(e){buffer.destroy();throw e}
 }
 function recycle(buffer){
  // This only controls reuse. Readback is the fence for the actual pass.
  ++waiting;
  buffer.mapAsync(GPUMapMode.WRITE).then(()=>{
   --waiting;
   if(closed||disabled||mapped)buffer.destroy();
   else mapped=buffer;
  },()=>{--waiting;disabled=true;buffer.destroy()});
 }
 let staging;
 function notify(item,state){
  // A timed-out GS thread disables the path. Never overwrite that decision.
  if(Atomics.compareExchange(item.signal,0,1,state)===1)Atomics.notify(item.signal,0);
 }
 function close(reason){
  if(closed)return;
  closed=true;
  if(job){notify(job,-1);job=null}
  mapped?.destroy();mapped=null;
  input?.destroy();output?.destroy();readback?.destroy();
  if(reason){
   stats.worldFailure=String(reason.message||reason).slice(0,220);
   report('CPU fallback: '+stats.worldFailure);
  }
 }
 function reserve(old,n,usage,label){
  if(old&&old.size>=n)return old;
  old?.destroy();
  return device.createBuffer({label,usage,size:Math.min(limit,Math.ceil(n/65536)*65536)});
 }
 function prepare(a,b){
  if(bindings&&a===inBytes&&b===outBytes)return;
  const {STORAGE,COPY_DST,COPY_SRC,MAP_READ}=GPUBufferUsage;
  input=reserve(input,a,STORAGE|COPY_DST,'World input');
  output=reserve(output,b,STORAGE|COPY_DST|COPY_SRC,'World result');
  readback=reserve(readback,b,MAP_READ|COPY_DST,'World readback');
  // Keep the shader's arrayLength exact even when reusing larger allocations.
  bindings=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:input,size:a}},
   {binding:1,resource:{buffer:output,size:b}}
  ]});
  inBytes=a;outBytes=b;
 }
 function upload(buffer,words){
  if(!staging){
   try{device.queue.writeBuffer(buffer,0,words);return}
   catch(e){if(!(e instanceof TypeError))throw e}
  }
  if(!staging||staging.length<words.length)staging=new Uint32Array(words.length);
  staging.set(words);
  device.queue.writeBuffer(buffer,0,staging,0,words.length);
 }
 function start(heap,src,count,dst,size,gate){
  if(closed||job)return false;
  try{
   const a=count*4,b=size*4;
   if(count<3585||count>16*1024*1024||size!==512*448*2||a>limit||b>limit||
      src+count>heap.length||dst+size>heap.length)
    throw Error('Invalid GS world buffer range');
   // A mixed installation must replay on the CPU, never misread packed offsets.
   if((heap[src]&0x40000000)&&!acceptsCompact)throw Error('World shader needs compact materials v1');
   const current=job={signal:new Int32Array(heap.buffer,gate*4,1),start:performance.now(),mapped:false};
   // A failed pass must never substitute zeroes for a CPU-rendered frame.
   device.pushErrorScope('validation');
   device.pushErrorScope('out-of-memory');
   device.pushErrorScope('internal');
   let temp;
   try{
    prepare(a,b);
    const encoder=device.createCommandEncoder();
    const srcWords=heap.subarray(src,src+count),initial=heap.subarray(dst,dst+size);
    temp=batch(encoder,srcWords,initial);
    if(!temp){upload(input,srcWords);upload(output,initial)}
    const pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);pass.setBindGroup(0,bindings);
    pass.dispatchWorkgroups(64,56);pass.end();
    encoder.copyBufferToBuffer(output,0,readback,0,b);
    device.queue.submit([encoder.finish()]);
    if(temp)recycle(temp);
   }catch(e){
    temp?.destroy();
    for(let i=0;i<3;i++)device.popErrorScope().catch(()=>{});
    throw e;
   }
   Promise.all([device.popErrorScope(),device.popErrorScope(),device.popErrorScope(),
                readback.mapAsync(GPUMapMode.READ,0,b)]).then(results=>{
    if(job!==current)return;
    const failure=results.find(Boolean);
    if(failure)throw failure;
    current.mapped=true;
    notify(current,2);
   }).catch(close);
   return true;
  }catch(e){close(e);return false}
 }
 function commit(heap,dst,size){
  if(closed||!job?.mapped||size*4!==outBytes||dst+size>heap.length)return false;
  try{
   const words=new Uint32Array(readback.getMappedRange(0,outBytes));
   heap.set(words,dst);
  }catch(e){close(e);return false}
  if(++stats.worldDispatches===1)report('First world pass completed');
  stats.worldMs+=performance.now()-job.start;
  stats.worldBytes+=inBytes+2*outBytes;
  job=null;
  // Once copied this pass succeeded. A cleanup failure disables future passes.
  try{readback.unmap()}catch(e){close(e)}
  return true;
 }
 device.lost.then(info=>close('Device lost: '+info.reason));
 return {start,commit,close,cancel:()=>close('GS world readback timed out')};
}
