import {lines,effects} from './disc/cues.js?v=9';
import {soundLibrary,musicDeck} from './music.js?v=11';
import {raceVoices} from './chatter.js?v=8';

const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const volume={click:.52,select:.71,turn:.81,scratch:.7,sweep:.49,visor:.42,doors:.65,brief:.67,
  beep:.61,gate:.48,railClip:.49,pyro:.44,snow:.47,snow2:.44,crash:.6,wall:.66,power:.52};
const moods=['opening','mode','menu','event'];
// Make a seamless loop by crossfading the last few samples into the lead-in.
// Both channels use the same overlap and phase, keeping the stereo image intact.
function loopBuffer(ctx,bank,begin,end,overlap){
  const hz=bank.sampleRate,at=Math.round(begin*hz);
  const n=Math.round((end-begin)*hz),fade=Math.round(overlap*hz);
  const out=ctx.createBuffer(bank.numberOfChannels,n,hz);
  for(let ch=0;ch<bank.numberOfChannels;ch++){
    const src=bank.getChannelData(ch),dst=out.getChannelData(ch);
    dst.set(src.subarray(at,at+n));
    for(let i=0;i<fade;i++){
      const a=i/fade*Math.PI*.5;
      dst[n-fade+i]=dst[n-fade+i]*Math.cos(a)+src[at-fade+i]*Math.sin(a);
    }
  }
  return out;
}

// The title can receive a gesture while the renderer is still loading.
// Share its decoder and audio clock with the game when it arrives.
let instance;
export function pageSound(){
  return instance??=createSound();
}

export function createSound(){
  let ctx,output,master,duck,bed,deck,amount=1,section='',sectionAt=0,level='all';
  let voice,token=0,epoch=0,quietUntil=0,paused=false,disposed=false,unlocked=false,waking=false;
  let last,cheer=0,nextMix=0,run=-1,player=0,points=false,postWarm=false;
  try{
    const saved=localStorage.getItem('fall-line.audio');
    if(saved==='off'||saved==='effects')level=saved;
    const value=localStorage.getItem('fall-line.volume');
    if(value!==null&&Number.isFinite(+value))amount=clamp(+value);
  }catch{}
  const sources=new Set(),layers=new Map(),waiting=new Set(),hits=new Map(),uses=new Map();
  const library=soundLibrary(()=>ctx);
  const active=()=>!paused&&!disposed&&!document.hidden&&level!=='off';
  const full=()=>active()&&level==='all';
  const target=(param,v,lag=.04)=>param.setTargetAtTime(v,ctx.currentTime,lag);
  const voices=raceVoices({say,prepare:anticipate,free:()=>ctx.currentTime>=quietUntil});

  function gain(output,amount=1){
    const node=ctx.createGain();node.gain.value=amount;node.connect(output);return node;
  }
  function prepare(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    ctx=new Context({latencyHint:'interactive'});
    const safety=ctx.createDynamicsCompressor();
    safety.threshold.value=-6;safety.knee.value=6;safety.ratio.value=9;
    safety.attack.value=.003;safety.release.value=.15;
    output=gain(ctx.destination,.87*amount);
    safety.connect(output);
    master=gain(safety,.76);duck=gain(master);bed=gain(master);
    deck=musicDeck(ctx,library,duck);
  }
  function warm(){
    if(!active())return;
    if(section==='grid'||section==='brief'||section==='race'){
      // The dialogue director needs the first free download slots.
      // Course sounds can arrive during the shot and the countdown.
      library.read('crowd','high');
      library.read('pa.json','high');library.read('r'+player+'.json','high');
      if(section==='brief')return;
      library.read('start','high');
      if(section==='grid'&&full())library.read('s'+(run%3)+'/0');
      library.read('snow');
      if(section==='race'){
        if(full()&&!navigator.connection?.saveData)library.read('tricky');
        anticipate('fans'+player,player);
        anticipate('crash',player);
        anticipate('pass',player);
      }
      return;
    }
    if(!section||section==='opening'||section==='doors'){
      // One small transfer contains both the greeting and the split.
      // Start the mode music only when the user actually enters.
      library.read('curtain','high').then(()=>{
        if(!active()||section!=='doors')return;
        if(full())library.read('mode/0','high');
        library.read('modes','high');library.read('buttons');
      });
    }else if(section==='mode'){
      library.read('modes','high');library.read('buttons','high');
      library.read('disciplines');
      if(full()&&!navigator.connection?.saveData)library.read('menu/3');
    }else if(section==='menu'||section==='event'){
      library.read('panels','high');library.read('venue');
      if(section==='event')library.read('crowd');
    }
  }
  queueMicrotask(()=>{if(active()&&!navigator.connection?.saveData)warm()});
  function sync(){
    if(disposed||!unlocked)return;
    try{
      if(!active()){
        if(ctx){waking=true;ctx.suspend().catch(()=>{})}
        return;
      }
      if(!ctx)prepare();
      if(!ctx)return;
      if(waking||ctx.state!=='running'){waking=false;ctx.resume().catch(()=>{})}
    }catch{} // Gameplay remains available without a Web Audio device.
  }
  function setVolume(value){
    if(!Number.isFinite(value))return;
    amount=clamp(value);
    // Attenuate after the compressor so every part of the mix stays in balance.
    if(output)target(output.gain,.87*amount,.014);
    try{localStorage.setItem('fall-line.volume',String(amount))}catch{}
  }
  function unlock(){unlocked=true;sync()}
  function start(place='race',offset){
    const change=section!==place||offset!==undefined;
    paused=false;unlock();
    if(!change)return;
    section=place;sectionAt=(ctx?.currentTime||0)-(offset||0);
    if(!ctx)return;
    if(full())deck.start(place,sectionAt,Math.max(0,run)%3);
    else deck.stop();
    warm();
    if(place==='doors'||place==='brief')fx(place);
    if(place==='grid')fx('gate');
  }
  let greeted=false;
  function opening(enter=false){
    if(enter){
      const heard=section==='opening'&&greeted;
      start('doors');
      if(!heard)say('start');
      return;
    }
    if(!ctx||ctx.state!=='running'||!active())return;
    if(!section){greeted=false;start('opening')}else deck.update();
    if(section==='opening'&&!greeted&&ctx.currentTime-sectionAt>=.26){say('start');greeted=true}
  }
  function tick(){if(full())deck?.update()}
  function pause(){paused=true;sync()}
  function setLevel(value){
    if(level===value)return;
    const was=level;
    if(value!=='all'){
      deck?.stop();
      for(const shot of sources)if(shot.stinger)fade(shot);
    }
    if(value==='off')reset(false);
    level=value;sync();
    if(!ctx||value==='off')return;
    if(was==='off')warm();
    if(value==='all'&&section)deck.start(section,sectionAt,Math.max(0,run)%3);
  }
  const gesture=e=>{if(!e.repeat&&(!unlocked||active()))unlock()};
  window.addEventListener('pointerdown',gesture,{capture:true,passive:true});
  window.addEventListener('pointerup',gesture,true);
  window.addEventListener('keydown',gesture,true);
  document.addEventListener('visibilitychange',sync);

  function play(audio,clip,out,amp,pan=0,pitch=1,delay=0){
    const src=ctx.createBufferSource(),node=gain(out,amp);
    src.buffer=audio;src.playbackRate.value=pitch;
    if(pan&&ctx.createStereoPanner){
      const stereo=ctx.createStereoPanner();stereo.pan.value=clamp(pan,-1,1);
      src.connect(stereo).connect(node);
    }else src.connect(node);
    const shot={node,src,at:ctx.currentTime+delay,offset:clip[1]/1000,duration:clip[2]/1000};
    sources.add(shot);
    src.onended=()=>{
      sources.delete(shot);src.disconnect();node.disconnect();
      if(voice===shot)voice=null;
    };
    src.start(shot.at,shot.offset,shot.duration);
    return shot;
  }
  function fade(shot){
    if(!shot||shot.faded||!sources.has(shot))return;
    shot.faded=true;
    target(shot.node.gain,0,.004);shot.src.stop(ctx.currentTime+.023);
  }
  function fx(name,amount=1,pan=0,pitch=1,delay=0){
    const clip=effects[name];
    if(!clip||!ctx||!active())return;
    if(['click','turn','scratch','select'].includes(name)){
      if(ctx.currentTime-(hits.get(name)??-1)<.055)return;
      hits.set(name,ctx.currentTime);
    }
    const at=ctx.currentTime,live=epoch;
    library.use(clip[0],audio=>{
      const lag=ctx.currentTime-at;
      if(live!==epoch||!active()||lag>(name==='doors'?1.7:.42))return;
      const musical=clip[0]==='tricky'||name==='finish';
      if(musical&&!full())return;
      const shot=play(audio,clip,master,(volume[name]??.52)*amount,pan,pitch,Math.max(0,delay-lag));
      shot.stinger=musical;
    });
  }
  function dip(param,amount,end){
    const t=ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(amount,t,.027);
    param.setTargetAtTime(1,Math.max(end,t+.002),.155);
  }
  // The disc uses different orders for the PA, the booth and rider banks.
  // The generated maps use the same 0..11 rider order as the selection room.
  function lookup(key,actor,alt,commit,fn,take){
    const which=actor==null?'pa':'r'+actor;
    function choose(map){
      const choices=map[key]||map[alt];
      if(!choices?.length)return;
      const id=which+'/'+(map[key]?key:alt);
      const i=(take??uses.get(id)??0)%choices.length;
      if(commit)uses.set(id,i+1);
      const [file,at,length]=choices[i];
      fn([typeof file==='number'?which+'/'+file:file,at,length],i);
    }
    if(Object.hasOwn(lines,key))choose(lines);
    else library.use(which+'.json',choose);
  }
  function anticipate(name,actor=null,alt){
    if(!active())return;
    const live=epoch;
    lookup(name,actor,alt,false,clip=>{
      if(epoch===live&&active())library.read(clip[0]);
    });
  }
  function say(key,pan=0,actor=null,alt,take){
    if(!ctx)return;
    if(key==='beep'){fx('beep');return}
    const t=ctx.currentTime;
    if(take==null&&key&&voice?.key===key&&voice.actor===actor&&t-voice.at<(key==='world'||key==='garibaldi'?5:2.2))return;
    const id=++token;
    fade(voice);voice=null;quietUntil=0;
    dip(duck.gain,1,t);dip(bed.gain,1,t);
    if(!key||!active())return;
    quietUntil=t+1.15;
    lookup(key,actor,alt,true,(clip,take)=>{
      if(id!==token)return;
      library.use(clip[0],audio=>{
        if(id!==token||!active()||ctx.currentTime-t>(key==='start'?2.8:1.25))return;
        const rider=actor!=null,menu=moods.includes(section)||section==='doors';
        voice=play(audio,clip,master,rider?1.07:1.0,pan);
        const name=key==='pick0'&&!take?'rightOn':key==='crash'&&!actor&&!take?'note':key;
        Object.assign(voice,{name,actor,key,selection:key==='pick'+actor?take:null});
        const end=voice.at+voice.duration;
        dip(duck.gain,menu?.59:.52,end-.12);
        dip(bed.gain,.53,end-.12);
        quietUntil=end+(rider?.39:.67);
      });
    },take);
  }
  // Analyse only the short window around the audible syllable. No microphone,
  // separate timeline, or per-frame allocation of sample arrays is required.
  function speech(){
    if(voice?.actor==null||!active()||!sources.has(voice))return null;
    const t=ctx.currentTime-voice.at;
    if(t<0||t>=voice.duration)return null;
    const audio=voice.src.buffer,hz=audio.sampleRate,samples=audio.getChannelData(0);
    const center=(t+voice.offset+.018)*hz;
    const a=Math.max(1,Math.floor(center-hz*.031)),b=Math.min(samples.length,Math.ceil(center+hz*.031));
    let sum=0,edge=0;
    for(let i=a;i<b;i+=3){
      const amp=samples[i];
      sum+=amp*amp;edge+=Math.abs(amp-samples[i-1]);
    }
    const jaw=clamp(1.47*Math.sqrt(Math.sqrt(3*sum/Math.max(1,b-a)))-.094);
    const round=jaw*clamp(1.18-6.6*edge/Math.sqrt(Math.max(.0001,sum*(b-a)/3)));
    return {actor:voice.actor,name:voice.name,t,jaw,round,selection:voice.selection,remaining:voice.duration-t};
  }
  function focus(id){
    if(!active())return;
    library.read('name'+id,'high');
    anticipate('pick'+id,id);
  }
  function previewGrid({rider,circuit,solo}){
    // Use the event screen's spare time for the opening bars and the
    // right announcer bank. Don't spend mobile data on an unconfirmed
    // course when the browser requests reduced data usage.
    if(!active()||navigator.connection?.saveData)return;
    const next=(run+1)%3;
    if(full()){
      library.read('grid'+(next*2));
      library.read('grid'+(next*2+1));
      if(!circuit||solo)library.read('bridge'+next);
    }
    if(solo)anticipate('venueCall'+rider,rider);
    else if(circuit)anticipate('grid'+rider);
    else anticipate('friendly');
  }
  function stage({rider:id,showoff},rivals){
    ++run;player=id;points=showoff;postWarm=false;
    start('brief');
    if(!active())return;
    for(const i of rivals)library.read('r'+i+'.json');
  }
  // The camera director needs the length of the same take say() will
  // choose. Merely looking ahead must never consume a line.
  function duration(key,actor){
    const clips=lines[key]||library.index('r'+actor+'.json')?.[key];
    if(!clips?.length)return 0;
    const next=(uses.get('r'+actor+'/'+key)||0)%clips.length;
    return clips[next][2]*.001;
  }
  function fans(id,amp=1,pan=0){
    if(!ctx||!active())return;
    const live=epoch,t=ctx.currentTime;
    lookup('fans'+id,id,null,true,clip=>{
      library.use(clip[0],audio=>{
        if(live===epoch&&active()&&ctx.currentTime-t<.7)play(audio,clip,bed,.41*amp,pan);
      });
    });
  }
  function finish(){
    reset();section='result';
    crowd(.6);fx('roar',.76);fx('finish',1.06);
    fans(player,1.03,-.26);
  }

  function layer(name,amount,rate=1,pan=0,hz=0,lag=.07){
    if(!ctx||!active())return;
    if(!layers.has(name)){
      if(!amount)return;
      const clip=effects[name],audio=library.ref(clip[0]);
      if(!audio){
        if(!waiting.has(name)){
          const live=epoch;waiting.add(name);
          library.read(clip[0],'high').then(a=>{
            waiting.delete(name);
            if(a&&live===epoch)layer(name,amount,rate,pan,hz,lag);
          });
        }
        return;
      }
      const at=clip[1]*.001,length=clip[2]*.001;
      const src=ctx.createBufferSource(),node=gain(bed,0);
      const stereo=ctx.createStereoPanner?.(),filter=hz?ctx.createBiquadFilter():null;
      const lead=Math.min(.32,length*.16);
      src.buffer=loopBuffer(ctx,audio,at+lead,at+length-.075,lead*.8);
      src.loop=true;src.playbackRate.value=rate;
      let tail=src;
      if(filter){filter.frequency.value=hz;tail=tail.connect(filter)}
      if(stereo)tail=tail.connect(stereo);
      tail.connect(node);src.start(ctx.currentTime);
      layers.set(name,{src,node,stereo,filter});
    }
    const part=layers.get(name);
    target(part.node.gain,amount,lag);target(part.src.playbackRate,rate,lag);
    if(part.stereo)target(part.stereo.pan,pan,lag);
    if(part.filter)target(part.filter.frequency,hz,lag);
  }
  function crowd(amount){
    layer('crowd',clamp(amount)*.44,1,0,0,.15);
  }
  function reset(clearMusic=true){
    if(clearMusic){deck?.stop();section=''}
    ++epoch;say(null);voices.reset();
    for(const shot of sources)fade(shot);
    for(const {node,src} of layers.values()){
      target(node.gain,0,.009);src.stop(ctx.currentTime+.055);
    }
    layers.clear();waiting.clear();hits.clear();
    last=null;cheer=quietUntil=nextMix=0;
  }
  // Distances along the race line, alongside Garibaldi's flares and stands.
  const crowds=[[0,165],[751,1022],[1940,2347],[2957,3157],[4552,4607]];
  const sparks=[110,523,721,972,2000,2182,4570];
  function update(s,controls={},rank=0,rider,opponent){
    if(!ctx||!active())return;
    const now=s.time;
    if(last&&now<last.time)reset();
    if(last&&now===last.time)return;
    deck.update();
    const pace=clamp(s.speed/44),turn=s.turn,pan=turn*.44,edge=Math.abs(turn);
    const cut=controls.brake?1:edge,dist=s.progress*4607,air=s.airtime||0;
    const contact=s.grounded?1-s.grind:0;
    if(!postWarm&&s.progress>.955){
      postWarm=true;
      anticipate('victory'+player,player);
      anticipate('salute'+player,player);
      anticipate('defeat'+player,player);
      anticipate('fans'+player,player);
    }
    const prev=last;
    last={time:now,dist,rank,grind:s.grind,boost:s.boost,cut,air,land:s.land,score:s.score,
      fall:s.fall,impact:s.impact,letters:s.letters,window:s.specialWindow,guide:s.guide};
    if(now>=nextMix){
      nextMix=now+1/36;
      const close=crowds.reduce((a,[x,y])=>Math.max(a,1-clamp(Math.max(x-dist,dist-y)/48)),0);
      if(close>.8&&s.grounded&&now>9&&now-(hits.get('fans')??-30)>23){
        hits.set('fans',now);fans(rider,.91,Math.sin(dist*.1)*.58);
      }
      crowd(Math.max(close*(s.onBranch?.14:.68),clamp(cheer-now)*.86));
      // The disc's snow mixer uses distinct glide, edge and rail samples.
      // Turn and brake pressure shift the balance without changing pitch abruptly.
      const dig=Math.sqrt(cut),slip=Math.sqrt(pace);
      layer('wind',pace*(.16+.11*s.air+(s.boost?.13:0)),.7+pace*.49,-pan*.35,740+pace*1820,.132);
      layer('glide',contact*clamp(pace*3)*(.1+.13*slip)*(1-.54*dig),.62+.53*slip,pan,2850+pace*4200,.042);
      layer('carve',contact*clamp(pace*3)*dig*.32,.71+.36*slip+.24*cut,pan,4200+cut*4400,.039);
      layer('grind',s.grind*.33,.81+.42*pace,pan,0,.021);
    }
    if(!prev||s.finished)return;
    const ready=(key,delay)=>{
      if(now-(hits.get(key)??-1000)<delay)return false;
      hits.set(key,now);return true;
    };
    if(sparks.some(at=>prev.dist<at&&dist>=at)&&!s.onBranch){
      fx('pyro',.68,-.64,.94);fx('pyro',.57,.63,1.09,.072);
    }
    if(opponent?.contact&&now>2.5&&ready('rival'+opponent.rider,10)){
      anticipate('confront'+opponent.rider,opponent.rider);
      anticipate('comeback'+rider,rider);
    }
    if(s.grind>0&&!prev.grind)fx('railClip',1,pan);
    if(!s.grind&&prev.grind)fx('offRail',.58,pan);
    if(s.boost&&!prev.boost&&ready('power',1.72))fx('boost',.72+.2*s.charge,pan,.93+.17*pace);
    if(contact&&cut>.71&&prev.cut<=.71&&ready('edge',1.08))fx('spray',.51,pan,1+pace*.26);
    if(air>.16&&prev.air<=.16&&ready('takeoff',1.25))fx('soft',.36,-pan,1.21+pace*.25);
    if(opponent?.contact&&now>2.5&&ready('knock',1.65))fx('knock',.74,opponent.pan);
    if(s.letters>prev.letters||s.specialWindow>0&&prev.window<=0){
      if(s.letters>prev.letters)fx('letter',.63);
      if(full()){
        const stinger=s.letters===6?'super':s.letters>prev.letters?'special':'charged';
        fx(stinger,.51);dip(duck.gain,.33,ctx.currentTime+effects[stinger][2]*.001);
      }
    }else if(full()&&s.charge>.55&&!hits.has('stinger')){
      hits.set('stinger',now);library.read('tricky');
    }
    if(s.land>prev.land||s.impact>prev.impact){
      if(s.fall>prev.fall){
        fx(s.impact?'wall':'crash',1,pan,.88+.15*pace);fx('thud',.63,pan,.92,.12);
      }else{
        fx(prev.air>.93?'snow':'snow2',.25+clamp(prev.air*.52)*.71,pan,1.23-clamp(prev.air*.42)*.37);
        if(s.score-prev.score>=700||s.combo>1)cheer=now+1.5;
        if(s.bigAir&&ready('roar',6))fx('roar',.49);
      }
    }
    voices.update(s,prev,rank,rider,opponent,points);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;reset();
    window.removeEventListener('pointerdown',gesture,true);
    window.removeEventListener('pointerup',gesture,true);
    window.removeEventListener('keydown',gesture,true);
    document.removeEventListener('visibilitychange',sync);
    sources.clear();library.dispose();ctx?.close().catch(()=>{});
  }
  return {get level(){return level},get volume(){return amount},setVolume,unlock,opening,start,tick,pause,setLevel,fx,say,speech,crowd,
    focus,previewGrid,stage,duration,anticipate,finish,update,reset,dispose};
}
