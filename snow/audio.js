// Cue positions in seconds. Each effect and line is isolated by a short
// silent gap so a resampled bank never runs into the next clip.
const radio={
  start:[0.112,2.76],warm:[2.984,2.52],modePick:[5.616,1.54],world:[7.268,1.385],
  chooseRider:[8.765,1.724],elise:[10.601,0.696],marisol:[11.409,0.945],seeiah:[12.4659,0.715],
  luther:[13.2929,0.776],jp:[14.181,0.88],zoe:[15.1729,0.86],moby:[16.1449,0.754],
  mac:[17.0109,0.745],kaori:[17.8679,0.9],psymon:[18.8799,1.06],brodi:[20.0519,0.86],
  eddie:[21.0239,0.585],rightOn:[21.7209,2.813],setup:[24.6459,1.27],outfit:[26.0279,1.7],
  fine:[27.8399,2.195],chooseBoard:[30.1468,1.69],tools:[31.9488,2.628],profile:[34.6888,1.612],
  event:[36.4128,1.49],venue:[38.0148,1.549],pickCourse:[39.6758,1.85],snowdream:[41.6378,1.267],
  garibaldi:[43.0168,1.13],raceEddie:[44.2588,3.099],race:[47.4698,1.918],beep:[49.4998,0.284],
  go:[49.8958,2.39],mountain:[52.3978,1.438],big:[53.9478,1.995],note:[56.0548,1.083],
  next:[57.2498,0.952],rahzel:[58.53177,6.74701],effort:[65.38878,.89299]
};
const spokenByEddie=new Set(['rightOn','note','next']);
// Effects and score separated from the supplied gameplay recording. Only
// the uninterrupted menu and downhill sections repeat. Grid and doors end.
const broadcast={
  opening:[66.07646,7.03399],dial:[73.22045,.57],
  doors:[.11,3.72501],select:[3.94501,.87],slide:[4.92501,.94501],impact:[5.98002,1.059],
  menu:[7.14902,27.04238],brief:[34.30141,3.32798],grid:[37.73939,10.47],race:[48.31939,17.64707]
};
const effects={select:'select',turn:'slide',scratch:'dial',click:'dial',thud:'impact'};
const venue={
  crowd:[0.1,13.88],glide:[14.08,3.9],spray:[18.08,1.92],snow:[20.1,1.86],
  railClip:[24.01,0.46],grind:[24.57,1.6],gate:[26.27,1.76],
  sweep:[30.488,2.38],pyro:[32.968,1.4],
  power:[34.468,2.135]
};
const trim={pyro:.031,snow:.079,gate:.025,spray:.028,railClip:.029};
const volume={click:.72,turn:1.02,scratch:.81,sweep:.47,gate:.69,snow:.49,thud:.63,railClip:.64};
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));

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
  let ctx,master,duck,bed,booth,voice,voId=0,epoch=0,waking=false;
  let level='all',section='',sectionAt=0,track,paused=false,disposed=false,unlocked=false;
  let last,bonusAt=0,noteAt=0,replyAt=0,quietUntil=0,cheer=0,fanLevel=0,nextMix=0;
  try{
    const saved=localStorage.getItem('fall-line.audio');
    if(saved==='off'||saved==='effects')level=saved;
  }catch{}
  const sources=new Set(),loops=new Map(),recent=new Map(),uiHits=new Map();
  const banks={calls:{},venue:{},broadcast:{}},slices={};
  const active=()=>!paused&&!disposed&&!document.hidden&&level!=='off';
  const target=(param,v,lag=.04)=>param.setTargetAtTime(v,ctx.currentTime,lag);

  function gain(output,amount=1){
    const node=ctx.createGain();node.gain.value=amount;node.connect(output);return node;
  }
  function prepare(){
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    ctx=new Context({latencyHint:'interactive'});
    const safety=ctx.createDynamicsCompressor();
    safety.threshold.value=-7;safety.knee.value=5;safety.ratio.value=10;
    safety.attack.value=.003;safety.release.value=.16;
    safety.connect(gain(ctx.destination,.82));
    master=gain(safety,.73);duck=gain(master);bed=gain(master);booth=gain(master);
    // A short, dark reflection on the PA. Board sounds remain up close.
    const echo=ctx.createDelay(.2),eq=ctx.createBiquadFilter();
    echo.delayTime.value=.094;eq.frequency.value=2900;
    booth.connect(echo).connect(eq).connect(gain(master,.11));
  }
  function load(name){
    const bank=banks[name];
    if(bank.job)return bank.job;
    if(Date.now()<bank.retry)return Promise.resolve();
    bank.job=fetch('/snow/'+name+'.mp3'+(name==='calls'?'?v=7':''),{priority:name==='calls'?'high':'low'}).then(res=>{
      if(!res.ok)throw Error('Cannot load '+name);
      return res.arrayBuffer();
    }).then(bytes=>{
      if(disposed)return;
      const decoder=ctx||new OfflineAudioContext(2,1,48000);
      return decoder.decodeAudioData(bytes);
    }).then(decoded=>{
      if(disposed||!decoded)return;
      bank.audio=decoded;
      if(name==='broadcast')music();
      if(name==='venue'&&fanLevel>0)crowd(fanLevel);
      return decoded;
    }).catch(()=>{
      // Permit the next gesture to retry a failed request. Keep music and
      // the other bank independent of a missing or unsupported file.
      bank.retry=Date.now()+5000;bank.job=null;
    });
    return bank.job;
  }
  const warm=()=>{load('calls');load('broadcast');load('venue')};
  queueMicrotask(()=>{if(active()&&!navigator.connection?.saveData)warm()});

  // Use the captured stage clock for music too. A slow decoder can join the
  // grid in progress, and pausing the audio context freezes the exact beat.
  function stopTrack(){
    if(!track)return;
    target(track.node.gain,0,.015);track.src.stop(ctx.currentTime+.08);
    track=null;
  }
  function music(){
    const clip=broadcast[section],audio=banks.broadcast.audio;
    if(!ctx||!audio||!active()||!clip||track||level!=='all'&&section!=='doors')return;
    const [at,duration]=clip,loop=section==='menu'||section==='race';
    const elapsed=Math.max(0,ctx.currentTime-sectionAt);
    if(!loop&&elapsed>=duration)return;
    const src=ctx.createBufferSource(),node=gain(duck,0);
    src.buffer=audio;src.connect(node);
    src.onended=()=>{src.disconnect();node.disconnect()};
    if(loop){
      src.loop=true;src.loopStart=at;src.loopEnd=at+duration;
      src.start(0,at+elapsed%duration);
    }else src.start(0,at+elapsed,duration-elapsed);
    target(node.gain,section==='race'?.79:section==='grid'?.73:section==='menu'?.97:.87,.009);
    track={src,node};
  }
  function sync(){
    if(disposed||!unlocked)return;
    try{
      if(!active()){
        if(ctx){waking=true;ctx.suspend().catch(()=>{})}
        return;
      }
      if(!ctx)prepare();
      if(!ctx)return;
      // A very quick resume can arrive before suspend() resolves.
      if(waking||ctx.state!=='running'){waking=false;ctx.resume().catch(()=>{})}
      warm();music();
    }catch{} // Browsers without Web Audio can still play the game.
  }
  function unlock(){unlocked=true;sync()}
  function start(place='race',offset){
    if(section!==place||offset!==undefined){
      stopTrack();
      section=place;sectionAt=(ctx?.currentTime||0)-(offset||0);
    }
    paused=false;unlock();
  }
  // Browsers unlock on a gesture. If the title is already playing, let
  // the current welcome finish over the doors without restarting it.
  let greeting=0;
  function opening(enter=false){
    if(enter){
      const heard=section==='opening'&&greeting;
      start('doors');
      if(!heard)say('start');
      return;
    }
    if(!ctx||ctx.state!=='running'||!active())return;
    if(!section){greeting=0;start('opening')}
    if(section!=='opening')return;
    const t=ctx.currentTime-sectionAt;
    if(!greeting&&t>=.26){say('start');greeting=1}
    else if(greeting===1&&t>=3.64){say('warm');greeting=2}
  }
  function pause(){paused=true;sync()}
  function setLevel(value){
    if(value!=='all'&&section!=='doors')stopTrack();
    if(value==='off')reset(false);
    level=value;sync();
  }
  const gesture=e=>{if(!e.repeat&&(!unlocked||active()))unlock()};
  window.addEventListener('pointerdown',gesture,{capture:true,passive:true});
  window.addEventListener('pointerup',gesture,true);
  window.addEventListener('keydown',gesture,true);
  document.addEventListener('visibilitychange',sync);

  function play(bank,cue,out,amp,pan,pitch,skip=0,delay=0){
    const src=ctx.createBufferSource(),node=gain(out,amp);
    src.buffer=bank;src.playbackRate.value=pitch;
    if(pan&&ctx.createStereoPanner){
      const stereo=ctx.createStereoPanner();stereo.pan.value=clamp(pan,-1,1);
      src.connect(stereo).connect(node);
    }else src.connect(node);
    const shot={node,src};
    sources.add(shot);
    src.onended=()=>{sources.delete(shot);src.disconnect();node.disconnect()};
    src.start(ctx.currentTime+delay,cue[0]+skip,cue[1]-skip);
    return shot;
  }
  function fade(shot){
    if(!shot||!sources.has(shot))return;
    target(shot.node.gain,0,.004);shot.src.stop(ctx.currentTime+.022);
  }
  function cue(bank,timeout,fn){
    if(!ctx||!active())return;
    if(banks[bank].audio){fn(banks[bank].audio);return}
    const at=performance.now(),id=epoch;
    load(bank).then(audio=>{
      if(audio&&id===epoch&&active()&&performance.now()-at<timeout)fn(audio);
    });
  }
  function fx(name,amount=1,pan=0,pitch=1,delay=0){
    const clip=effects[name],bank=clip?'broadcast':'venue';
    if(!clip&&!Object.hasOwn(venue,name))return;
    cue(bank,320,audio=>{
      // A hover and click in one frame should make a single sound.
      if(name==='click'||name==='turn'||name==='scratch'||name==='select'){
        if(ctx.currentTime-(uiHits.get(name)??-1)<.055)return;
        uiHits.set(name,ctx.currentTime);
      }
      if(clip)play(audio,broadcast[clip],master,(volume[name]??.78)*amount,pan,pitch,0,delay);
      else play(audio,venue[name],master,(volume[name]??.53)*amount,pan,pitch,trim[name],delay);
    });
  }
  function dip(param,amount,end){
    const t=ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(amount,t,.028);
    param.setTargetAtTime(1,end,.163);
  }
  // Use the same clock as the playing source. The mouth then freezes on
  // pause, resets on skip, and never starts moving if decoding is late.
  function speech(){
    if(!voice?.actor||!active()||!sources.has(voice))return null;
    const t=ctx.currentTime-voice.at;
    return t>=0&&t<radio[voice.name][1]?{name:voice.name,t}:null;
  }
  function say(name,pan=0){
    if(!ctx)return;
    // Quickly pressing Select after turning to a rider should let the name
    // finish once. Each countdown beep must play separately.
    const repeatDelay=name==='world'||name==='garibaldi'?5:2.45;
    if(name&&name!=='beep'&&name===voice?.name&&ctx.currentTime-voice.at<repeatDelay)return;
    const token=++voId;
    fade(voice);voice=null;quietUntil=0;
    if(!Object.hasOwn(radio,name)){
      dip(duck.gain,1,ctx.currentTime);dip(bed.gain,1,ctx.currentTime);
      return;
    }
    cue('calls',name==='start'?2850:1050,audio=>{
      if(token!==voId)return;
      const line=radio[name],end=ctx.currentTime+line[1];
      const actor=spokenByEddie.has(name),beep=name==='beep';
      voice=play(audio,line,actor||beep?master:booth,actor?1.04:beep?.83:.96,pan,1);
      Object.assign(voice,{name,at:ctx.currentTime,actor});
      dip(duck.gain,beep?.96:section==='menu'?.78:.65,end-.11);
      dip(bed.gain,beep?.94:.65,end-.11);
      quietUntil=end+(name==='effort'?.22:.72);
    });
  }

  // Glide and wind use different filters and phases of the same direct snow
  // recording. Cut surface contact completely while the rider is airborne.
  const loopRegions={
    crowd:[.59,9.72,.28],glide:[14.29,17.87,.15],grind:[24.758,26.062,.13]
  };
  function layer(name,amount,rate=1,pan=0,hz=0,lag=.07){
    if(!ctx||!active()||!banks.venue.audio)return;
    if(!loops.has(name)){
      if(!amount)return;
      const key=name==='wind'?'glide':name;
      const src=ctx.createBufferSource(),node=gain(bed,0);
      const stereo=ctx.createStereoPanner?.(),filter=hz?ctx.createBiquadFilter():null;
      src.buffer=slices[key]??=loopBuffer(ctx,banks.venue.audio,...loopRegions[key]);
      src.loop=true;src.playbackRate.value=rate;
      let tail=src;
      if(filter){filter.frequency.value=hz;tail=tail.connect(filter)}
      if(stereo)tail=tail.connect(stereo);
      tail.connect(node);
      src.start(0,name==='wind'?.63:0);
      loops.set(name,{src,node,stereo,filter});
    }
    const t=loops.get(name);
    target(t.node.gain,amount,lag);
    target(t.src.playbackRate,rate,lag);
    if(t.stereo)target(t.stereo.pan,pan,lag);
    if(t.filter)target(t.filter.frequency,hz,lag);
  }
  function crowd(amount){
    fanLevel=clamp(amount);layer('crowd',fanLevel*.62,1,0,0,.15);
  }
  function reset(clearMusic=true){
    if(clearMusic){stopTrack();section=''}
    ++epoch;say(null);
    for(const shot of sources)fade(shot);
    for(const {node,src} of loops.values()){
      target(node.gain,0,.009);src.stop(ctx.currentTime+.055);
    }
    loops.clear();recent.clear();uiHits.clear();
    last=null;bonusAt=noteAt=replyAt=cheer=fanLevel=quietUntil=nextMix=0;
  }

  // Horizontal distances along Garibaldi, matching grandstands and flares.
  const crowds=[[0,165],[751,1022],[1940,2347],[2957,3157],[4552,4607]];
  const sparks=[110,523,721,972,2000,2182,4570];
  function update(s,controls={},rank=0,rider,opponent){
    if(!ctx||!active())return;
    const t=ctx.currentTime,now=s.time;
    if(last&&now<last.time)reset();
    if(last&&now===last.time)return;
    const pace=clamp(s.speed/44),turn=s.turn,pan=turn*.44,edge=Math.abs(turn);
    const cut=controls.brake?1:edge,dist=s.progress*4607,air=s.airtime||0;
    const contact=s.grounded?1-s.grind:0;
    const prev=last;
    last={time:now,dist,rank,grind:s.grind,boost:s.boost,cut,air,land:s.land,score:s.score,fall:s.fall,impact:s.impact};
    // AudioParam ramps bridge frames, even on slow or high refresh displays.
    if(now>=nextMix){
      nextMix=now+1/36;
      const close=crowds.reduce((a,[x,y])=>Math.max(a,1-clamp(Math.max(x-dist,dist-y)/48)),0);
      crowd(Math.max(close*(s.onBranch?.14:.67),clamp(cheer-now)*.82));
      layer('wind',pace*(.17+.16*s.air+(s.boost?.15:0)),.41+pace*.29,-pan*.35,450+pace*1460,.135);
      layer('glide',contact*clamp(pace*3)*(.12+.09*pace+.2*cut),
        .7+.56*pace+cut*.16,pan,2800+pace*4700+cut*3400,.039);
      layer('grind',s.grind*.41,.83+.45*pace,pan,0,.02);
    }
    if(!prev||s.finished)return;
    const ready=(key,delay)=>{
      if(now-(recent.get(key)??-1000)<delay)return false;
      recent.set(key,now);return true;
    };
    const call=(key,delay=30,panning=0)=>{
      if(now<2.65||s.progress>.984||t<quietUntil||!ready(key,delay))return;
      say(key,panning);quietUntil=Math.max(quietUntil,t+3.3);
    };
    if(sparks.some(at=>prev.dist<at&&dist>=at)&&!s.onBranch){
      fx('pyro',.68,-.64,.91);fx('pyro',.63,.65,1.08,.072);
    }
    if(now>=4.05&&prev.time<4.05)call('rahzel');
    if(noteAt&&now>=noteAt&&t>=quietUntil){
      if(now-noteAt<1.5)call('note',56);
      if(voice?.name==='note')replyAt=now+1.33;
      noteAt=0;
    }
    if(replyAt&&now>=replyAt){
      replyAt=0;
      if(voice?.name==='note')say('next');
    }
    if(bonusAt&&now>=bonusAt){
      bonusAt=0;call('big',25);
    }
    if(s.grind>0&&!prev.grind)fx('railClip',1,pan);
    if(s.boost&&!prev.boost&&ready('power',2.1))fx('power',.6+.32*s.charge,pan,.91+.2*pace);
    if(contact&&cut>.61&&prev.cut<=.61&&ready('edge',1.08))fx('spray',.62,pan,1+pace*.26);
    if(air>.16&&prev.air<=.16&&ready('takeoff',1.25))fx('spray',.36,-pan,1.21+pace*.25);
    if(s.land>prev.land||s.impact>prev.impact){
      if(s.fall>prev.fall){
        fx('thud',1,pan,.82+.18*pace);
        bonusAt=0;
        if(rider===0&&s.impact)noteAt=now+.29;
        else if(rider===0&&t>=quietUntil){
          call('note',56);
          if(voice?.name==='note')replyAt=now+1.33;
        }
      }else{
        fx('snow',.25+clamp(prev.air*.52)*.71,pan,1.28-clamp(prev.air*.42)*.46);
        if(s.score-prev.score>=700||s.combo>1)cheer=now+1.5;
        if(s.bigAir){
          bonusAt=now+1.61;
          if(rider===0&&t>=quietUntil&&ready('effort',25))say('effort');
        }
      }
    }
    // Eddie only chimes in when he is actually part of the pass.
    if(!bonusAt&&!noteAt&&!replyAt&&rank>0&&prev.rank>0&&rank!==prev.rank&&now>7&&opponent){
      const passed=rank<prev.rank;
      if(rider===0)passed&&call('rightOn',55);
      else if(opponent.rider===0&&!passed)call('rightOn',55,opponent.pan);
    }
  }
  function dispose(){
    if(disposed)return;
    disposed=true;reset();
    window.removeEventListener('pointerdown',gesture,true);
    window.removeEventListener('pointerup',gesture,true);
    window.removeEventListener('keydown',gesture,true);
    document.removeEventListener('visibilitychange',sync);
    sources.clear();
    for(const key of Object.keys(banks))banks[key]={};
    for(const key of Object.keys(slices))delete slices[key];
    ctx?.close().catch(()=>{});
  }
  return {get level(){return level},unlock,opening,start,pause,setLevel,fx,say,speech,crowd,update,reset,dispose};
}
