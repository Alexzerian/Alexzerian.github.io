import createTricky from './tricky.mjs';
import {expand} from './resources.mjs';
const log = x => postMessage(String(x));
const fail = e=>postMessage({type:'problem',message:String(e?.message||e)});
self.addEventListener('error',e=>fail(e.error||e.message));
self.addEventListener('unhandledrejection',e=>fail(e.reason));
function mount({FS,WORKERFS},length,io,shared){
 const flag=new Int32Array(shared,0,1),buf=new Uint8Array(shared,4);
 const pages=new Map(),stride=buf.length;
 function readPage(id){
  if(pages.has(id))return pages.get(id);
  const pos=id*stride,n=Math.min(stride,length-pos);
  Atomics.store(flag,0,0);
  io.postMessage({pos,n});
  const wait=Atomics.wait(flag,0,0,100000);
  if(wait==='timed-out'||Atomics.load(flag,0)!==1)throw Error('Could not load a course file. Check your connection and restart.');
  const bytes=buf.slice(0,n);
  pages.set(id,bytes);
  if(pages.size>400)pages.delete(pages.keys().next().value);
  return bytes;
 }
 WORKERFS.stream_ops.read=(_,dest,offset,n,pos)=>{
  n=Math.min(n,Math.max(0,length-pos));
  for(let i=0;i<n;){
   const id=Math.floor((pos+i)/stride),start=(pos+i)%stride;
   const page=readPage(id),count=Math.min(n-i,page.length-start);
   dest.set(page.subarray(start,start+count),offset+i);
   i+=count;
  }
  return n;
 };
 FS.mkdir('/iso');
 FS.mount(WORKERFS,{blobs:[{name:'game.iso',data:{size:length}}]},'/iso');
}
self.onmessage=async({data:{view,io,shared,length,debug,unlock,hd}})=>{
 try{
  self.screen={width:view.width,height:view.height};
  self.devicePixelRatio=1;
  self.innerWidth=view.width;self.innerHeight=view.height;
  const r=await fetch(new URL('./tricky.wasm.gz',import.meta.url));
  if(!r.ok)throw Error('Could not download OpenTricky');
  const compressed=await r.arrayBuffer();
  const wasmBinary=new Uint8Array(new Uint8Array(compressed)[0]===31?await expand(compressed):compressed);
  if(new DataView(wasmBinary.buffer).getUint32(0)!==0x0061736d)throw Error('The game engine download is incomplete');
  const compiled=await WebAssembly.compile(wasmBinary);
  const output=x=>{if(debug)log(x)};
  const ot=await createTricky({canvas:view,instantiateWasm(imports,receive){receive(new WebAssembly.Instance(compiled,imports),compiled)},preRun:[m=>Object.assign(m.ENV,{XBOX_RENDER:hd?"1920x1080":"1280x720",XBOX_WIDESCREEN:"1",XBOX_WIDE_MENUS:"16:9",XBOX_INPUT_HOST:"1",XBOX_FIX_AUDIOMIX:"0",XBOX_FPS_LOG:debug?"1":"0",XBOX_ANISO:"8",XBOX_MSAA:hd?"4":"2",XBOX_DRAW_DISTANCE:"far",XBOX_TERRAIN_SEAMS:"1",XBOX_UNLOCK_ALL:unlock?"1":"0"})], print:output, printErr:output, onAbort:e=>fail('Game stopped. '+e),onExit:v=>fail('Game closed ('+v+')'),thisProgram:'/tricky'});
  mount(ot,length,io,shared);
  postMessage({type:'io',buffer:ot.HEAPU8.buffer,offset:ot._web_io()});
  ot.callMain(['/iso/game.iso','--direct']);
 }catch(e){fail(e);log('caught '+(e.stack||e))}
};
