let cache;
const pending=new Map();
async function verify(ab,[hash,size]){
 if(ab.byteLength!==size)return false;
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',ab));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')===hash;
}
const dataRoot=new URL('../xt1/data/',import.meta.url);
async function loadAsset(row,priority){
 const url=new URL(row[0].slice(0,24)+'.bin',dataRoot).href;
 const store=await (cache??=caches.open('opentricky-xbox-v1').catch(()=>null));
 const saved=await store?.match(url).catch(()=>null);
 if(saved){
   const ab=await saved.arrayBuffer();
   if(await verify(ab,row))return ab;
   await store.delete(url).catch(()=>{});
 }
 for(let i=0;i<3;i++){
   try{
    const response=await fetch(url,{priority,cache:i?'reload':'default',signal:AbortSignal.timeout(30000)});
    if(!response.ok)throw Error('Missing game data ('+response.status+')');
    const ab=await response.arrayBuffer();
    if(!await verify(ab,row))throw Error('Incomplete game download');
    store?.put(url,new Response(ab.slice(0))).catch(()=>{});
    return ab;
   }catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,300*(i+1)))}
 }
}
export function asset(row,priority='auto'){
 if(!row)return Promise.reject(Error('Missing package entry'));
 const key=row[0];
 if(!pending.has(key))pending.set(key,loadAsset(row,priority).finally(()=>pending.delete(key)));
 return pending.get(key);
}
export async function expand(raw){
 return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export async function manifest(){
 const r=await fetch(new URL('index.json',dataRoot));
 if(!r.ok)throw Error('The game index is unavailable');
 const meta=await r.json();
 if(meta.format!==1||meta.length!==3012493312||Object.keys(meta.movies).length!==32)throw Error('Unexpected game index');
 return meta;
}
