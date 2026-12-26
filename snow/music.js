import {score} from './disc/cues.js?v=9';

const base='/snow/disc/';

// Decoded speech is considerably larger than the transfer. Share in-flight
// requests and evict inactive banks by decoded byte size, including on mobile.
export function soundLibrary(context){
  const decoded=new Map(),pending=new Map(),maps=new Map(),retry=new Map();
  const transfers=new Map();
  let compressed=0;
  const budget=(matchMedia('(pointer:coarse)').matches?44:68)*1024*1024;
  let bytes=0,disposed=false,offline;
  function ref(key){
    const hit=decoded.get(key);
    if(hit){decoded.delete(key);decoded.set(key,hit)}
    return hit;
  }
  function read(key,priority='low'){
    const lookup=key.endsWith('.json');
    const saved=lookup?maps.get(key):ref(key);
    if(saved)return Promise.resolve(saved);
    if(pending.has(key))return pending.get(key);
    if(disposed||Date.now()<retry.get(key))return Promise.resolve();
    const job=(async()=>{
      let encoded=transfers.get(key);
      if(encoded)transfers.delete(key);
      else{
        const response=await fetch(base+key+(lookup?'':'.mp3'),{priority});
        if(!response.ok)throw Error('Audio unavailable');
        if(lookup){
          const data=await response.json();
          if(!disposed)maps.set(key,data);
          return data;
        }
        encoded=await response.arrayBuffer();
        compressed+=encoded.byteLength;
      }
      if(disposed)return;
      // Revisiting a room can evict its PCM, especially on phones. A small
      // compressed cache lets us decode again without another download.
      transfers.set(key,encoded);
      while(compressed>6*1024*1024){
        const [old,bytes]=transfers.entries().next().value;
        compressed-=bytes.byteLength;transfers.delete(old);
      }
      const decoder=context()||(offline??=new OfflineAudioContext(2,1,44100));
      const bank=await decoder.decodeAudioData(encoded.slice(0));
      if(disposed)return;
      decoded.set(key,bank);
      bytes+=bank.length*bank.numberOfChannels*4;
      while(bytes>budget&&decoded.size>1){
        const [id,clip]=decoded.entries().next().value;
        decoded.delete(id);
        bytes-=clip.length*clip.numberOfChannels*4;
      }
      return bank;
    })().catch(()=>{retry.set(key,Date.now()+4000)}).finally(()=>pending.delete(key));
    pending.set(key,job);
    return job;
  }
  function use(key,fn,priority='high'){
    const hit=key.endsWith('.json')?maps.get(key):ref(key);
    if(hit)fn(hit);
    else read(key,priority).then(data=>{if(data&&!disposed)fn(data)});
  }
  function dispose(){
    disposed=true;transfers.clear();decoded.clear();maps.clear();pending.clear();retry.clear();offline=null;
  }
  return {read,use,ref,index:key=>maps.get(key),dispose};
}

// One clock for the grid, music and gameplay. Every section can be joined in
// progress, even if the user unmutes late or a network request takes a while.
export function musicDeck(ctx,library,out){
  const block=18,pad=.12,cross=.035;
  const playing=new Map();
  let section='',stamp=0,first=0,serial=0,nextCheck=-1;
  function stop(){
    ++serial;section='';nextCheck=-1;
    for(const {src,volume} of playing.values()){
      if(!src)continue;
      volume.gain.cancelScheduledValues(ctx.currentTime);
      volume.gain.setTargetAtTime(0,ctx.currentTime,.012);
      src.stop(ctx.currentTime+.067);
    }
    playing.clear();
  }
  function queue(id,name,at,offset,length,level,{blend=false}={}){
    if(playing.has(id))return;
    const token=serial;
    playing.set(id,{});
    function schedule(buffer){
      if(token!==serial)return;
      const t=ctx.currentTime,late=Math.max(0,t-at);
      if(!buffer||late>=length){playing.delete(id);return}
      const src=ctx.createBufferSource(),volume=ctx.createGain(),gain=volume.gain;
      src.buffer=buffer;src.connect(volume).connect(out);
      playing.set(id,{src,volume});
      src.onended=()=>{
        if(playing.get(id)?.src===src)playing.delete(id);
        src.disconnect();volume.disconnect();
      };
      const start=Math.max(at,t);
      gain.setValueAtTime(0,start);
      gain.linearRampToValueAtTime(level,start+Math.min(blend?cross:.01,(length-late)*.45));
      gain.setValueAtTime(level,Math.max(start+(length-late)*.5,at+length-(blend?cross:.009)));
      gain.linearRampToValueAtTime(0,at+length);
      src.start(start,offset+late,length-late);
    }
    // A room change can link GPU programs before promises run. Schedule
    // decoded clips on the audio clock before handing that frame to WebGL.
    const cached=library.ref(name);
    if(cached)schedule(cached);
    else library.read(name,'high').then(schedule);
  }
  function update(){
    const t=ctx.currentTime;
    if(!section||t<nextCheck)return;
    nextCheck=t+.25;
    let elapsed=t-stamp;
    if(section==='race'){
      let song=first,begin=stamp;
      while(elapsed>=score['run'+song]){
        const duration=score['run'+song];
        elapsed-=duration;begin+=duration;song=(song+1)%3;
      }
      // Fetch only one stretch ahead. The overlap contains identical samples
      // from the same continuous recording on either side of each boundary.
      const part=Math.floor(elapsed/block);
      for(let n=part;n<=part+1;n++){
        const remain=score['run'+song]-n*block;
        const next=remain<=0;
        const i=next?(song+1)%3:song,j=next?0:n;
        const at=begin+(next?score['run'+song]:n*block);
        // The last chunk can be much shorter than a block. Use its
        // actual end, or the next track will not load until after the cut.
        if(at-t>8)break;
        const span=next?block:Math.min(remain,block);
        queue('part'+at,'s'+i+'/'+j,at,pad,span+(remain>block||next?cross:0),.64,{blend:true});
      }
    }else if(section==='grid'){
      // For a longer exchange use its pickup from the same arrangement.
      // A skipped shot joins the countdown at its original position.
      const a=first*2;
      if(elapsed<0)queue('pickup','bridge'+first,stamp-score.grid0,0,score.grid0,.7);
      for(let i=0;i<2;i++){
        const at=stamp+i*score.grid0;
        if(t<at+score.grid0)queue('grid'+i,'grid'+(a+i),at,0,score.grid0,.7);
      }
    }else if(section==='mode'||section==='menu'||section==='event'){
      // Each loop is four equal parts. Preserve the entry offset when
      // moving between rooms, and crossfade across the wrap too.
      const span=score[section]/4,part=Math.floor(elapsed/span);
      for(let n=part;n<=part+1;n++){
        const at=stamp+n*span;
        if(at-t>3.4)break;
        queue('room'+n,section+'/'+(n%4),at,pad,span+cross,.69,{blend:true});
      }
    }else if(section==='opening'&&elapsed<score.opening){
      queue('title',section,stamp,0,score.opening,.69);
    }
  }
  function start(place,when,index){
    stop();section=place;stamp=when;first=index;update();
  }
  return {stop,start,update};
}
