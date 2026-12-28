import {asset,expand} from './resources.mjs';
import {channel} from './music.mjs';
import {trickFrames} from './tricks.mjs';
let meta,io,flag,out;
const blocks=new Map(),music=new Map(),tricks=new Map(),waiters=new Map();
function memo(cache,limit,id,make){
 if(cache.has(id)){
  const value=cache.get(id);cache.delete(id);cache.set(id,value);return value;
 }
 const task=make().catch(e=>{if(cache.get(id)===task)cache.delete(id);throw e});
 cache.set(id,task);
 if(cache.size>limit){
  const cold=cache===blocks?retiredOpeningBlock():undefined;
  cache.delete(cold??cache.keys().next().value);
 }
 return task;
}
function block(id,verified){
 return memo(blocks,54,id,async()=>{
  if(!meta.parts[id])return {bytes:new Uint8Array(meta.stride),rows:[]};
  const b=await expand(verified??await packed(id));
  const v=new DataView(b),count=v.getUint32(0,true);
  const bytes=new Uint8Array(b,4+count*16),rows=[];
  for(let i=0;i<count;i++){
   const j=4+i*16,at=v.getInt32(j,true),stride=v.getUint16(j+6,true);
   rows.push({at,end:at+stride*2,stride,count:v.getUint16(j+4,true),gid:v.getUint32(j+8,true),offset:v.getUint32(j+12,true),ready:false});
  }
  return {bytes,rows};
 });
}
let serial=0;
function song(id,verified){
 return memo(music,16,id,async()=>{
  const row=meta.sound[id], [,,rate,samples]=row;
  const raw=verified??await asset(row);
  return new Promise((resolve,reject)=>{
    const token=++serial;
    waiters.set(token,{resolve,reject});
    postMessage({type:'music',id,token,raw,rate,samples});
  });
 });
}
function preview(id){
 return memo(tricks,2,id,async()=>trickFrames(await asset(meta.tricks[id])));
}
async function restore({bytes,rows},begin,end){
 const need=rows.filter(r=>!r.ready&&r.at<end&&r.end>begin);
 if(!need.length)return;
 const gathered=new Map();
 for(const {count,gid} of need)if(!gathered.has(gid))gathered.set(gid,count?song(gid):preview(gid));
 await Promise.all(gathered.values());
 for(const r of need){
  const {count,gid,offset,at,stride}=r;
  const decoder=await gathered.get(gid);
  let frame;
  if(count){
   frame=new Uint8Array(stride*2);
   channel(decoder[0],offset,count,frame,0);channel(decoder[1],offset,count,frame,stride);
  }else frame=await decoder(offset);
  bytes.set(frame.subarray(Math.max(-at,0),Math.min(frame.length,bytes.length-at)),Math.max(at,0));
  r.ready=true;
 }
}
async function read({data:{pos,n}}){
 try{
  const id=Math.floor(pos/meta.stride),at=pos-id*meta.stride;
  const page=await block(id);
  served.add(id);
  await restore(page,at,at+n);
  out.set(page.bytes.subarray(at,at+n));
  Atomics.store(flag,0,1);
  setTimeout(()=>ahead(id,page,at,n),0);
 }catch(e){
  postMessage({type:'problem',message:e.message});Atomics.store(flag,0,-1);
 }finally{Atomics.notify(flag,0)}
}
// US Xbox XISO page numbers. One spoken line can land anywhere in a
// two-megabyte page. Stage compressed bytes in Cache Storage, retaining
// only the most recent pages in RAM. Never make a speculative miss fatal.
const range=(first,last)=>Array.from({length:last-first+1},(_,i)=>first+i);
const packedPages=new Map(),queued=new Set(),requested=new Set();
const conserve=navigator.connection?.saveData||/^(slow-)?2g$/.test(navigator.connection?.effectiveType);
let running=0,menuReady=false,voicesStarted=false;
const background=p=>p.catch(()=>{});
// Only inflate frequently used pages from already verified stage results.
// Use 28 of the 30 MiB freed in boot.mjs, yielding an opening slot
// before displacing the shared rider resources used again at race load.
const served=new Set();
const opening=[584,588,361,17,586,629,630,631,581,494,493,489,486,485,490,491];
const early=new Set([494,493,489,486,485,490,491,633,1093,1094,1095,18,22,24,582,359,360,
  617,618,619,620,25,26,563,561]);
// Shared character pages are needed a second time on race entry. Evict
// a consumed opening page once, then revert to normal reuse order.
function retiredOpeningBlock(){
 const i=opening.findIndex(k=>served.has(k)&&blocks.has(k));
 if(i>=0)return opening.splice(i,1)[0];
}
async function unpackAhead(id,raw){
 if(conserve||!early.has(id)||blocks.has(id)||served.has(id))return;
 if(blocks.size>=54){
  const cold=retiredOpeningBlock();
  if(cold===undefined)return;
  blocks.delete(cold);
 }
 // Share the pending expansion with any real read. Audio restoration
 // stays demand-driven and follows the original segment order.
 await block(id,raw);
}
function packed(id,priority='auto'){
 return memo(packedPages,12,id,()=>asset(meta.parts[id],priority));
}
function stage(ids){
 for(const id of ids)if(meta.parts[id]&&!requested.has(id)&&!blocks.has(id)){
   queued.add(id);requested.add(id);
 }
 pump();
}
function pump(){
 while(running<3&&queued.size){
  const id=queued.values().next().value;
  queued.delete(id);
  if(blocks.has(id))continue;
  running++;
  packed(id,'low').then(raw=>unpackAhead(id,raw)).catch(()=>requested.delete(id)).finally(()=>{running--;pump()});
 }
}
function prefetchMenu(){
 menuReady=true;
 // Title, modes, character select, venue previews and their soundtrack.
 for(const id of [241,242,243])background(block(id));
 for(const gid of [320,321,322])background(song(gid));
 if(!conserve)stage([494,493,489,486,485,490,491,487,488,492,484,633,1093,1094,1095,18,21,22,23,24,582,359,360]);
}
function stageRace(){
 if(voicesStarted||conserve)return;
 voicesStarted=true;
 background(song(0));
 // Garibaldi leads the course carousel. Load common commentary and rider
 // dialogue during selection rather than making a disc read wait mid-trick.
 stage([617,618,619,620,25,26,563,533,534,561,200,209,226,316,
  506,522,523,524,525,510,514,521,484,...range(504,520),
  ...range(434,483),...range(495,503),...range(526,538)]);
}
const courses=[
 [743,744,607,611],[744,745,611,615],[996,997,603,607],[1093,1095,617,620],
 [1118,1119,620,623],[1119,1120,615,617],[1120,1121,623,626],[1121,1122,600,603],
 [1178,1179,626,628],[1289,1290,623,626],[1345,1346,631,633]
];
// Disc page ranges for the course model archives and the corresponding
// music banks from MUSICMAP.INF. Shared boundary pages are ambiguous.
const banks=[
 [601,602,[209,154,249]], [604,606,[289,326,189]], [608,610,[218,316,200]],
 [612,614,[263,179,226]], [616,616,[299,154,326]], [618,619,[200,226,316,209]],
 [621,622,[279,299,351]], [624,625,[162,310,179]], [627,627,[279,351]],
 [628,628,[244]], [632,632,[344]]
];
let entry;
// The adaptive soundtrack jumps between beats, including backwards.
// These are the last segment IDs of each MUSIC.BIG bank. Adjacent songs
// can overlap a segment. Cache just the active bank in compressed form.
const bankEnds=[29,91,129,167,206,239,267,320,332,347,400,459,495,529,571,593,632,699,727,752];
const bankPages=[154,162,179,189,199,209,218,226,241,244,249,263,279,289,299,310,316,326,344,351,358];
const stagedBanks=new Set();
let cue=-1;
async function stageSong(gid,pageId){
 if(conserve)return;
 let i=bankEnds.findIndex(end=>gid<=end);
 // Two banks can share a boundary segment. Use the actual course's
 // first page to disambiguate a seek to the start of a new track.
 if(i>=0&&gid===bankEnds[i]&&pageId===bankPages[i+1]&&
    entry?.includes(pageId)&&!entry.includes(bankPages[i])&&i+1<bankEnds.length)i++;
 if(i<0||stagedBanks.has(i))return;
 stagedBanks.add(i);
 // A seek needs both the beat and its disc layout. Even a 12 KB
 // layout costs a whole network round trip on an uncached page.
 stage(range(bankPages[i],bankPages[i+1]));
 try{
  const first=i===0?0:bankEnds[i-1],last=bankEnds[i];
  // Start at the end for the first shortcut/transition. Nearby beats
  // are already covered by the live decoder's forward lookahead.
  for(let n=last;n>=first;n--)if(!music.has(n)){
   const raw=await asset(meta.sound[n],'low');
   // A jump can move from the opening bars straight to an end cue.
   // Decode these already fetched segments serially, using the same
   // 16-entry cache. Keep title/menu banks out of the race prefetch.
   if(entry&&i!==0&&i!==8&&n>=last-7)await song(n,raw);
  }
 }catch{stagedBanks.delete(i)}
}
async function prepareTracks(pages){
 // Decode the first few seconds of each candidate while the course loads.
 // Feed the decoder one segment at a time to avoid competing with gameplay.
 const initial=await Promise.all(pages.map(p=>block(p)));
 const ids=initial.map(({rows},i)=>{
  // A page can start with the tail of the previous track. Begin at
  // the shared segment, even if its successor is on the next page.
  const next=bankPages.findIndex(page=>page>pages[i]);
  const first=Math.max(rows[0]?.gid??0,bankEnds[next-2]??0);
  return range(first,first+2);
 });
 for(let i=0;i<3;i++)for(const list of ids){
  if(entry!==pages)return;
  const id=list[i];
  if(meta.sound[id])await song(id);
 }
}
function ahead(id,page,at,n){
 if(!menuReady)return;
 // 493 and 494 play on the title screen alone. Only start the larger
 // voice download after the user proceeds into the game menus.
 if(id>=484&&id<=492)stageRace();
 if(!conserve&&id>=601&&id<=632){
  const match=banks.find(([a,b])=>id>=a&&id<=b);
  if(match&&entry!==match[2]){
   entry=match[2];background(prepareTracks(entry));
  }
 }
 if(!conserve&&id>=633&&id<1347){
  for(const [a,b,first,last] of courses)if(id>=a&&id<=b){
   stage([...range(a,b),...range(first,last)]);
   if(music.has(0))background(song(0));
  }
 }
 if(!page.rows.length||!page.rows[0].count)return;
 const current=page.rows.filter(row=>row.at<at+n&&row.end>at);
 if(!current.length)return;
 const gid=current.at(-1).gid;
 background(stageSong(gid,id));
 // Keep the decoded jump window in the LRU while advancing through the
 // main section. Reorder existing entries without starting new decodes.
 if(!conserve&&entry){
  const end=bankEnds.find(n=>gid<=n);
  if(gid<end-7)for(let k=end-7;k<=end;k++)if(music.has(k))background(song(k));
 }
 // After a jump to a shortcut cue, the music often returns a few beats
 // beyond where it left off. Keep the return window hot as well.
 if(!conserve&&entry&&cue>0&&gid-cue>8){
  const end=bankEnds.find(n=>cue<=n);
  if(gid<=end)for(const k of range(cue+2,cue+5))background(song(k));
 }
 cue=gid;
 // Stream segments are consecutive except at track switches. Get four
 // ahead so a network round trip and Opus decode happen off the read path.
 for(const k of range(gid+1,gid+(conserve?1:4)))if(meta.sound[k])background(song(k));
 if(gid>0&&current[0].gid===gid&&!music.has(gid-1))background(song(gid-1));
 if(meta.parts[id+1]&&at+n>=meta.stride/2&&!blocks.has(id+1))background(block(id+1));
 if(at+n<meta.stride)background(restore(page,at+n,at+2*n));
}
// The static frontend reads these pages even when the intro is skipped.
// Keep title reads ahead of background work.
async function warm(){
 const ids=[0,1,583,584,585,588,16,361,17,3,5,154,2,586,600,629,630,631,4,19,20,580,581,14,13,12,9,8,6,7,10,241,11,15];
 const total=ids.reduce((sum,id)=>sum+meta.parts[id][1],0);
 let count=0;
 async function next(){
  while(ids.length){
   const id=ids.shift();
   const ready=block(id);
   if(id===15)prefetchMenu();
   await ready;
   count+=meta.parts[id][1];
   postMessage({type:'progress',count,total});
  }
 }
 await Promise.all([next(),next(),next(),next()]);
}
self.onmessage=({data})=>{
 if(data.type==='start'){
  ({meta,io}=data);
  out=new Uint8Array(data.shared,4);flag=new Int32Array(data.shared,0,1);
  io.onmessage=read;
  warm().catch(e=>console.warn('Prefetch stopped',e.message));
 }else if(data.type==='decoded'){
  const job=waiters.get(data.token);if(!job)return;
  waiters.delete(data.token);
  if(data.error)job.reject(Error(data.error));else job.resolve(data.channels);
 }
};
