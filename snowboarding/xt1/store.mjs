import {asset,expand} from './resources.mjs';
import {channel} from './music.mjs';
import {trickFrames} from './tricks.mjs';
let meta,io,flag,out;
const blocks=new Map(),music=new Map(),tricks=new Map(),waiters=new Map();
function memo(cache,limit,id,make){
 if(cache.has(id)){
  const value=cache.get(id);cache.delete(id);cache.set(id,value);return value;
 }
 const task=make().catch(e=>{cache.delete(id);throw e});
 cache.set(id,task);
 if(cache.size>limit)cache.delete(cache.keys().next().value);
 return task;
}
function block(id){
 return memo(blocks,40,id,async()=>{
  if(!meta.parts[id])return {bytes:new Uint8Array(meta.stride),rows:[]};
  const b=await expand(await asset(meta.parts[id]));
  const v=new DataView(b),count=v.getUint32(0,true);
  const bytes=new Uint8Array(b,4+count*16),rows=[];
  for(let i=0;i<count;i++){
   const j=4+i*16,at=v.getInt32(j,true),stride=v.getUint16(j+6,true);
   rows.push({at,end:at+stride*2,stride,count:v.getUint16(j+4,true),gid:v.getUint32(j+8,true),offset:v.getUint32(j+12,true),ready:false});
  }
  return {bytes,rows};
 });
}
function song(id){
 return memo(music,6,id,async()=>{
  const row=meta.sound[id], [,,rate,samples]=row;
  const raw=await asset(row);
  return new Promise((resolve,reject)=>{
    waiters.set(id,{resolve,reject});
    postMessage({type:'music',id,raw,rate,samples});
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
  await restore(page,at,at+n);
  out.set(page.bytes.subarray(at,at+n));
  Atomics.store(flag,0,1);
 }catch(e){
  postMessage({type:'problem',message:e.message});Atomics.store(flag,0,-1);
 }finally{Atomics.notify(flag,0)}
}
// The static frontend reads these pages even when the intro is skipped.
// Parallelize those reads. Leave race models, rider voices and music lazy.
async function warm(){
 const ids=[0,1,583,584,585,588,16,361,17,3,5,154,2,586,600,629,630,631,4,19,20,580,581,14,13,12,9,8,6,7,10,11,15];
 const total=ids.reduce((sum,id)=>sum+meta.parts[id][1],0);
 let count=0;
 async function next(){
  while(ids.length){
   const id=ids.shift();
   await block(id);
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
  const job=waiters.get(data.id);if(!job)return;
  waiters.delete(data.id);
  if(data.error)job.reject(Error(data.error));else job.resolve(data.channels);
 }
};
