import {TitleShortcut} from './title.js';
const title=new TitleShortcut();
import {loadEngine} from './engine.js';
import {indexDisc} from './disc.js';
// All game reads are local Blob slices. No upload endpoint, writable mount or ISO copy.
self.addEventListener('unhandledrejection',e=>postMessage({error:String(e.reason?.stack||e.reason)}));
import {PadQueue} from './pad.js';
const inputs=new PadQueue();
let rgbaBusy=false,audioEnabled=false,started=false,presenter=null,screenSize=[];
self.onmessage=async ({data})=>{
 if(data.screenSize){screenSize=data.screenSize;return}
 if(typeof data.audioEnabled==='boolean'){audioEnabled=data.audioEnabled;return}
 if(data.blur){inputs.reset();return}
 if(data.pad){inputs.feed(data.pad);return}
 if(data.ack){rgbaBusy=false;return}
 if(data.unlock){title.activate();return}
 if(started)return;
 started=true;
 let {disc,names,entry,ms,trace,replay,live,script,manual,asyncGs,vifTime,gsStats,noPpm,raster=1,custom=[]}=data;
 const stats={reads:0,diskReads:0,diskBytes:0,bytes:0,highest:0,files:0,frameCount:0,live:0,blocks:0,samples:0,peak:0,padPolls:0,gpuScanouts:0,gpuFrames:0};
 let instance,world,ssxMedia,finished=false;const shots=new Set();
 Object.assign(stats,{worldEnabled:false,worldDispatches:0,worldMs:0,worldBytes:0});
 const decoder=new FileReaderSync();
 // Reads proxied from CPU threads are synchronous. Reuse a bounded set of
 // raw blocks for repeated tiny sector reads. Small files need a single slice.
 const blocks=new Map(),stride=65536,limit=64;
 function transfer(path,file,dst,at,len,pos) {
   file.checkRange?.(pos,len);
   while(len>0) {
     const base=Math.floor(pos/stride)*stride,key=path+':'+base;
     let bytes=blocks.get(key);
     if(bytes) blocks.delete(key);
     else {
       const end=Math.min(file.size,base+stride);
       bytes=file.read ? file.read(base,end) : new Uint8Array(decoder.readAsArrayBuffer(file.slice(base,end)));
       if(bytes.length!==end-base)throw Error('Short read on local disc');
       if(blocks.size>=limit)blocks.delete(blocks.keys().next().value);
       stats.diskReads++;stats.diskBytes+=bytes.length;
     }
     blocks.set(key,bytes);
     const n=Math.min(len,bytes.length-(pos-base));
     if(n<=0)throw Error('Empty disc region');
     dst.set(bytes.subarray(pos-base,pos-base+n),at);
     at+=n;pos+=n;len-=n;
   }
 }
 function attach(FS,path,file){
  const node=FS.create(path,0o444);
  node.usedBytes=file.size;
  node.stream_ops={llseek:node.stream_ops.llseek,read(stream,dst,at,len,pos){
   if(!Number.isSafeInteger(pos)||pos<0||len<0)throw Error('Bad disc offset');
   if(pos>=file.size)return 0;
   const size=Math.min(file.size-pos,len);
   transfer(path,file,dst,at,size,pos); stats.reads++; stats.bytes+=size;
   if(path==='/GameFiles.iso') stats.highest=Math.max(stats.highest,pos+size);
   return size;
  }};
  stats.files++;
 }
 function setup(m){
  instance=m;
  const {FS,ENV}=m;
  Object.assign(ENV,{PS2X_BOOT_PROBE_MS:String(ms),PS2X_GS_THREADS:String(raster),PS2X_GS_ASYNC:asyncGs?'1':'0',PS2X_BOOT_ISO:'/GameFiles.iso'});
  if(ssxMedia)ENV.SSX_MEDIA_V2='1';
  if(trace)ENV.PS2X_BOOT_TRACE='1';
  if(vifTime)ENV.TRICKY_VIF_TIME='1';
  if(gsStats)ENV.PS2X_GS_STATS='1';
  if(noPpm)ENV.SSX_NO_PPM='1';
  if(script)ENV.TRICKY_PAD_SCRIPT=script;
  if((trace&&ms>=200000)||replay){
    ENV.SSX_CAPTURE_EVERY_MS='4100';
    ENV.TRICKY_RACE='1';
  }
  if(trace||replay)ENV.TRICKY_MENUS='1';
  if(live)ENV.SSX_WEB_LIVE='1';
  if(entry==='ps2EntryRunner')ENV.TRICKY_FIELD_PACING='1';
  if(presenter)ENV.SSX_GPU_SCANOUT='1';
  if(world&&presenter){
    ENV.SSX_WORLD='1';ENV.SSX_OUTPUT_WORKER='1';stats.worldEnabled=true;
    if(data.verifyWorld)ENV.SSX_WORLD_VERIFY='1';
  }
  if(manual){ENV.SSX_NO_PPM='1';ENV.SSX_WEB_SESSION='1'}
  if(custom.length){
    let remaining=128*1024*1024,count=0;
    FS.mkdir('/textures');
    for(const f of custom){
      if(!/\.stx$/i.test(f.name)||f.size<16||f.size>remaining||count>=256)continue;
      const h=new DataView(decoder.readAsArrayBuffer(f.slice(0,16)));
      const a=h.getUint32(4,true),b=h.getUint32(8,true),scale=h.getUint32(12,true);
      if(h.getUint32(0,true)!==0x31585453 ||!a||!b||a>1024||b>1024||(a&(a-1))||(b&(b-1))||
        ![1,2,4,8].includes(scale)||Math.max(a,b)*scale>4096||f.size!==16+4*a*b*(1+scale*scale))continue;
      attach(FS,'/textures/'+String(count++).padStart(3,'0')+'.stx',f);
      remaining-=f.size;
    }
    if(count){ENV.SSX_TEXTURE_PACK='/textures';postMessage({pack:count});}
  }
  FS.mkdir('/disc');FS.mkdir('/disc/mc0');FS.mkdir('/disc/mc1');
  const dirs=new Set(['/disc']);
  for(let i=0;i<names.length;i++){
   const path=names[i],file=disc[i];
   if(!file||path.includes('..')||!(path==='/GameFiles.iso'||path.startsWith('/disc/')))throw Error('Incorrect file order '+path);
   const parts=path.split('/').slice(1,-1);let dir='';
   for(const part of parts){dir+='/'+part;if(!dirs.has(dir)){FS.mkdir(dir);dirs.add(dir)}}
   attach(FS,path,file);
  }
 }
 function readFrames(){
  if(!instance||entry!=='ps2EntryRunner')return;
  for(const file of instance.FS.readdir('/')){
   if(!/^frame_\d+\.ppm$/.test(file)||shots.has(file))continue;
   const bytes=instance.FS.readFile('/'+file);
   const match=/^P6\n(\d+) (\d+)\n255\n/.exec(new TextDecoder().decode(bytes.slice(0,40)));
   if(!match||bytes.length!==match[0].length+Number(match[1])*Number(match[2])*3)continue;
   shots.add(file);stats.frameCount++;
   postMessage({file,bytes},[bytes.buffer]);
  }
 }
 // Wake the EE worker a little early using browser timers, then let the
 // guest's own monotonic clock decide when the next field is due. The
 // four words stay at the same offset if the shared wasm memory grows.
 let fieldClock;
 function closeFieldClock(){
  if(!fieldClock)return;
  const a=fieldClock;fieldClock=null;
  Atomics.store(a,3,0);Atomics.notify(a,0);
 }
 function ssxFieldClock(heap,offset){
  if(fieldClock||typeof Atomics.waitAsync!=='function')return;
  const a=fieldClock=new Int32Array(heap.buffer,offset,4);
  const serve=async()=>{
   let last=Atomics.load(a,0);
   Atomics.store(a,3,1);
   while(fieldClock===a){
    const next=Atomics.waitAsync(a,0,last);
    if(next.async)await next.value;
    if(fieldClock!==a)break;
    const id=Atomics.load(a,0);
    if(id===last)continue;
    last=id;
    if(Atomics.load(a,2)!==id)continue;
    const delay=Math.floor(Atomics.load(a,1)/1000);
    if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));
    if(fieldClock===a&&Atomics.compareExchange(a,2,id,-id)===id)Atomics.notify(a,2,1);
   }
  };
  serve().catch(()=>closeFieldClock());
 }
 function end(code){
  if(finished)return;finished=true;ssxMedia?.close();closeFieldClock();world?.close();readFrames();postMessage({code,stats});
 }
 function print(line){postMessage({line:String(line).slice(0,700)})}
 try{
  if(!crossOriginIsolated||!self.SharedArrayBuffer)throw Error('Browser isolation needed');
  if(entry!=='io_probe'){
    const source=data.course==='full' ? await (await import('./course.js')).loadCourse(title) : disc[0];
    ssxMedia=source.media;
    const local=await indexDisc(source,decoder);disc=local.files;names=local.names;
    print('Verified US executable. Compiling WebAssembly…');
  }
  const fallback=reason=>{
   world?.close(reason);world=null;
   presenter?.close();presenter=null;
   stats.gpuFailure=String(reason).slice(0,220);
   postMessage({display:'2D',reason:stats.gpuFailure});
  };
  if(data.screen){
    screenSize=data.size||[];
    try{
      const {createPresentation}=await import('./present.js');
      presenter=await createPresentation(data.screen,fallback);
      stats.adapter=presenter.info;
      postMessage({display:'WebGPU',adapter:presenter.info});
    }catch(e){fallback(e.message)}
  }
  if(presenter&&!data.noWorld&&!custom.length&&entry==='ps2EntryRunner'){
    const report=text=>print('[world] '+text);
    try{
      const {createWorld}=await import('./world.js');
      world=await createWorld(presenter.device,stats,report);
      if(world)report('WebGPU ready');
    }catch(e){
      stats.worldFailure=String(e.message||e).slice(0,220);
      report('CPU fallback: '+stats.worldFailure);
    }
  }
  const [{default:factory}, instantiateWasm] = await Promise.all([
    import('./ps2EntryRunner.js'), loadEngine()
  ]);
  const ssxPad=()=>{
   stats.padPolls++;
   return title.poll(inputs.poll());
  };
  function presented(upload,vs,raw){
    if(raw)stats.gpuScanouts++;else stats.gpuFrames++;
    stats.upload=upload;
    // WebGPU already submitted on this worker. UI telemetry never gates rendering.
    if(manual)postMessage({presented:true,upload,vs,raw});
  }
  const ssxScanout=(heap,offset,n,vs)=>{
   if(!presenter)return 0;
   try{
     presented(presenter.scan(heap,offset,n,...screenSize),vs,true);
     stats.live++;
     return 1;
   }catch(e){fallback(e.message);return 0}
  };
  const ssxFrame=(heap,offset,w,h,vs)=>{
   stats.live++;
   if(presenter){
     try{
       presented(presenter.draw(heap,offset,w,h,...screenSize),vs,false);
       return;
     }catch(e){fallback(e.message)}
   }
   // Only the software fallback sends a full buffer to the UI. Bound that queue.
   if(!manual||rgbaBusy)return;
   const rgba=new Uint8Array(w*h*4);
   rgba.set(heap.subarray(offset,offset+rgba.length));
   rgbaBusy=true;
   postMessage({rgba,w,h,vs},[rgba.buffer]);
  };
  const ssxAudio=(heap,offset,n,rate)=>{
   const block=heap.subarray(offset,offset+2*n);
   stats.blocks++;stats.samples+=n;
   if(trace||replay)for(const v of block)stats.peak=Math.max(stats.peak,Math.abs(v));
   if(!manual||!audioEnabled)return;
   const pcm=new Int16Array(block);postMessage({pcm,rate},[pcm.buffer]);
  };
  instance=await factory({instantiateWasm,ssxMedia,ssxFieldClock,ssxPad,ssxFrame,ssxScanout,ssxAudio,ssxWorld:world,noInitialRun:true,preRun:[setup],print,printErr:print,onExit:end,onAbort:why=>postMessage({error:'abort '+why})});
  postMessage({line:'Mounted '+stats.files+' read-only files'});
  if(!manual&&!noPpm&&entry==='ps2EntryRunner')setInterval(readFrames,250);
  const code=instance.callMain(entry==='io_probe'?[]:['/disc/SLUS_203.26']);
  if(entry!=='ps2EntryRunner')end(code);
 }catch(e){closeFieldClock();if(!finished)postMessage({error:String(e.stack||e)})}
};
