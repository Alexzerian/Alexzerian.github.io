import {asset,manifest} from './resources.mjs';
const $=id=>document.getElementById(id);
const debug=new URLSearchParams(location.search).has('debug');
const log=(...args)=>{if(debug)console.log(...args)};
const contexts=new Map();
// Only requested with ?stats. Count frames the canvas worker actually
// presents, even if the display runs at 90/120 Hz. No network reporting.
function showStats(io,active){
 const label=document.createElement('span');
 label.id='stats';label.hidden=true;
 document.querySelector('main').append(label);
 let drops=0,previous=0,at=0;
 function reset(){at=0;label.hidden=true}
 document.addEventListener('visibilitychange',reset);
 setInterval(()=>{
  if(document.hidden||!active())return reset();
  const frames=Atomics.load(io,33),now=performance.now();
  if(at&&frames){
   label.textContent=(((frames-previous)>>>0)*1000/(now-at)).toFixed(1)+' FPS · Audio gaps '+drops;
   label.hidden=false;
  }
  at=now;previous=frames;
 },1500);
 return data=>{drops+=data.gaps||0};
}
async function decode(store,{id,token,raw,rate,samples}){
 try{
   if(!contexts.has(rate))contexts.set(rate,new OfflineAudioContext(1,1,rate));
   const pcm=await contexts.get(rate).decodeAudioData(raw);
   if(pcm.numberOfChannels!==2||Math.abs(pcm.length-samples)>4)throw Error('Unexpected music format');
   const channels=[0,1].map(c=>{
    const f=pcm.getChannelData(c),data=new Int16Array(samples);
    for(let i=0;i<Math.min(f.length,samples);i++)data[i]=Math.min(32767,Math.max(-32768,Math.round(f[i]*32768)));
    return data;
   });
   log('Music decoded '+id+' '+samples);
   store.postMessage({type:'decoded',token,channels},channels.map(a=>a.buffer));
 }catch(e){store.postMessage({type:'decoded',token,error:e.message})}
}
export async function play(audio,input){
 const canvas=$('game'),film=$('film'),msg=$('msg'),status=$('status');
 let dead=false,started=false;
 function fail(error){
  if(dead)return;dead=true;
   input.stop();
  const message=error?.message||String(error);
  console.error('Game error '+message);status.textContent='Paused';
  msg.textContent=message+' · Restart to try again.';msg.className='error';msg.hidden=false;
  film.pause();film.hidden=true;
 }
 $('restart').onclick=()=>location.reload();
 $('restart').disabled=false;
 $('gain').disabled=$('sound').disabled=false;
 const display=$('quality');
 let hd=!matchMedia('(pointer:coarse)').matches;
 try{hd=(localStorage.getItem('xt-quality')??(hd?'1080':'720'))==='1080'}catch{}
 display.value=hd?'1080':'720';
 display.onchange=()=>{
   try{localStorage.setItem('xt-quality',display.value)}catch{}
   $('restart').textContent=display.value===(hd?'1080':'720')?'Restart':'Apply & restart';
   canvas.focus();
 };
 canvas.width=hd?1920:1280;canvas.height=hd?1080:720;
 const gain=audio.createGain();
 const resume=()=>{if(audio.state==='suspended')audio.resume().catch(()=>{})};
 resume();gain.connect(audio.destination);
 const setup=audio.audioWorklet.addModule(new URL('./audio.js',import.meta.url));
 audio.createMediaElementSource(film).connect(gain);
 const volume=$('gain'),mute=$('sound');
 let muted=false;
 try{volume.value=localStorage.getItem('xt-volume')??25;muted=localStorage.getItem('xt-muted')==='1'}catch{}
 function sound(){
   const on=!muted&&Number(volume.value)>0;
   gain.gain.value=on?Number(volume.value)/100:0;
   mute.textContent=on?'Sound on':'Sound off';mute.setAttribute('aria-pressed',String(on));
   try{localStorage.setItem('xt-volume',volume.value);localStorage.setItem('xt-muted',muted?'1':'0')}catch{}
 }
 mute.onclick=()=>{if(!+volume.value){volume.value=25;muted=false}else muted=!muted;sound();canvas.focus()};
 volume.oninput=()=>{muted=false;sound()};volume.onchange=()=>canvas.focus();
 sound();canvas.focus();
 window.addEventListener('keydown',resume,true);window.addEventListener('pointerdown',resume,true);
 const meta=await manifest(),shared=new SharedArrayBuffer(4+131072);
 const store=new Worker(new URL('./store.mjs',import.meta.url),{type:'module'});
 const engine=new Worker(new URL('./boot.mjs',import.meta.url),{type:'module'});
 const {port1,port2}=new MessageChannel();
 store.onerror=engine.onerror=fail;
 store.onmessage=({data})=>{
  if(data.type==='progress'&&!started&&!dead){
   const mb=bytes=>Math.round(bytes/1e6);
   msg.textContent=data.count===data.total?'Starting OpenTricky…':'Loading game · '+mb(data.count)+' / '+mb(data.total)+' MB';
  }
  if(data.type==='music')decode(store,data);
  if(data.type==='problem')fail(data);
 };
 store.postMessage({type:'start',shared,meta,io:port1},[port1]);
 // The fixed EA opening is independent of the engine. Play it during
 // compilation and acknowledge its first disc request only after it ends.
 let playing=false,src=null,previous=0,state,name,opening=true;
 function movies(){
   const button=$('course');
   function hideButton(){
    button.hidden=true;button.disabled=true;button.onclick=null;
   }
   function end(skip){
    if(!playing)return;
    hideButton();
    log('Movie ended '+(skip?'skip':'complete'));
    film.onended=film.onerror=null;playing=false;msg.hidden=true;film.pause();film.hidden=true;
    film.removeAttribute('src');film.load();if(src)URL.revokeObjectURL(src);src=null;
    if(opening){
     msg.hidden=false;status.textContent='Loading';
    }else{
     Atomics.store(state,0,skip?-1:0);status.textContent='Single player';
    }
   }
   let generation=0;
   async function start(key){
    playing=true;
    if(!opening){started=true;msg.textContent='Loading movie…'}
    const token=++generation;
    log('Movie start '+key);
    status.textContent='Loading movie…';
    try{
     const bytes=await asset(meta.movies[key],'high');
     if(dead||!playing||generation!==token)return;
     src=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));
     film.src=src;film.hidden=false;msg.hidden=true;
     film.onended=()=>end(false);
     film.onerror=()=>fail(Error('Chrome could not decode '+key));
     status.textContent=!opening&&Atomics.load(state,0)===1?'Press to skip':'Single player';
     try{await film.play()}catch(e){
      if(e.name!=='NotAllowedError')throw e;
      if(!playing||generation!==token)return;
      button.hidden=false;button.disabled=false;
      button.onclick=()=>{
       hideButton();resume();canvas.focus();
       film.play().catch(err=>{if(playing&&generation===token)fail(err)});
      };
      button.focus();
     }
    }catch(e){if(playing&&generation===token)fail(e)}
   }
   start('EABIG');
   return mask=>{
    if(dead)return;
    const code=Atomics.load(state,0);
    if(!playing&&code>0){
     const key=new TextDecoder().decode(name.slice(0,name.indexOf(0))).split(/[\\/]/).pop().toUpperCase().replace(/\.MPC$/,'');
     const alreadyShown=opening&&key==='EABIG';
     opening=false;
     $('touch').hidden=false;
     if(alreadyShown){Atomics.store(state,0,0);msg.hidden=true}
     else start(key);
    }else if(playing&&!opening&&code===1){
     const hint=$('xboxKeys').hidden?'✕ / Options to skip':'A / Menu to skip';
     if(!film.hidden&&status.textContent!==hint)status.textContent=hint;
     if(mask&~previous&0x3010)end(true);
    }
    previous=mask;
   };
 }
 const checkMovie=movies();
 engine.onmessage=async({data})=>{
  if(dead)return;
  if(typeof data==='string'){
   log(data);
   return;
  }
  if(data.type==='problem'){fail(data);return}
  if(data.type==='frame'){
   canvas.classList.toggle('flip',data.flip);
   status.textContent='Single player';return;
  }
  if(data.type!=='io')return;
  state=new Int32Array(data.buffer,data.offset+144+32768,1);
  name=new Uint8Array(data.buffer,data.offset+148+32768,128);
  const io=new Int32Array(data.buffer,data.offset,36);
  input.attach(io,checkMovie);
  const report=new URLSearchParams(location.search).has('stats')?showStats(io,()=>!dead&&!playing):null;
  try{
   await setup;
   const node=new AudioWorkletNode(audio,'xbox-mixer',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:data});
   node.port.onmessage=e=>{report?.(e.data);if(debug)log('Audio '+JSON.stringify(e.data))};node.connect(gain);
  }catch(e){fail(e)}
 };
 const view=canvas.transferControlToOffscreen();
 engine.postMessage({view,shared,length:meta.length,io:port2,debug,hd},[view,port2]);
}
