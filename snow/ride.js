import {descent} from './descent.js?v=15';
// Distances are horizontal for timing gates, but motion follows the slope.
const {min,max,abs,hypot,sin,cos,atan2,PI}=Math;
const clamp=(x,a=0,b=1)=>min(b,max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=a=>atan2(sin(a),cos(a));
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);

// Once the boost gauge fills, the next big jump has a 20 second takeoff
// window. Finish a board release and catch it before touching down.
// Names from the trick readout, in rider order. Last frame and safe
// re-bind frame of the corresponding UT_SIG clips, sampled at 30 Hz.
// The boots settle up to two samples after the authored catch marker.
export const specials=['Worm','LaLaLa Lock Step','Aerial Spock 540','Soul Grind',
  'Bronco Buster','HeadSpin 2 Poseur','Pommel Me','SuperMan Barspin',
  'Walking The Dog','Pirouette Grind','Guillotine','Hang 10 Backflip'];
const signatureFrames=[[92,82],[97,87],[75,45],[94,86],[97,94],[94,88],
  [98,88],[98,89],[90,81],[72,66],[89,78],[72,60]];

export function route(points) {
  const dist=[0];
  for (let i=1;i<points.length;i++) dist.push(dist[i-1]+distance(points[i-1],points[i]));
  const end=dist.at(-1);
  function point(d) {
    d=clamp(d,0,end);
    let i=0,r=points.length-1;
    while (r-i>1) {
      const mid=(r+i)>>1;
      if (dist[mid]<=d) i=mid; else r=mid;
    }
    const t=(d-dist[i])/max(.0001,dist[r]-dist[i]),a=points[i],b=points[r];
    return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)};
  }
  function basis(d,span=7) {
    const a=point(d-span),b=point(d+span);
    const yaw=atan2(a.x-b.x,a.z-b.z);
    return {yaw,slope:(b.y-a.y)/max(.1,distance(a,b))};
  }
  return {point,basis,end};
}

// Relate course splits to shared distance markers for ranking and recovery.
function shortcuts(main,others) {
  const choices=[];
  function nearest(p,path,start=0) {
    let best=Infinity,at=0;
    for(let d=start;d<=path.end;d+=2) {
      const a=path.point(d),delta=hypot(a.x-p.x,a.y-p.y,a.z-p.z);
      if(delta<best){best=delta;at=d}
    }
    return {best,at};
  }
  for (const branch of others) {
    const entry=nearest(branch[0],main);
    if(entry.best>42) continue;
    const pts=[...branch], used=new Set([branch]);
    let exit=nearest(pts.at(-1),main,entry.at+40);
    while(exit.best>62) {
      let match=null, gap=exit.best;
      for(const next of others) {
        if(used.has(next))continue;
        for(let i=0;i<next.length-3;i++) {
          const p=pts.at(-1),delta=hypot(distance(p,next[i]),p.y-next[i].y);
          if(delta<gap){gap=delta;match={next,i}}
        }
      }
      if(!match || gap>45)break;
      pts.push(...match.next.slice(match.i+1));
      used.add(match.next);
      exit=nearest(pts.at(-1),main,entry.at+40);
    }
    if(exit.best>125) continue;
    const start=entry.at-max(14,entry.best*.85), finish=exit.at+max(20,exit.best*.85);
    const alt=route([main.point(start),...pts,main.point(finish)]);
    const yaw=main.basis(start,16).yaw;
    const side=angle(yaw-alt.basis(0,48).yaw)<0?-1:1;
    choices.push({start,finish,alt,side,pts});
  }
  choices.sort((a,b)=>a.start-b.start);
  return choices;
}

// All racers use the same route interpolation and branch junctions.
const courses=new WeakMap();
export function makeRun(track,initialOffset=0) {
  if (!courses.has(track)) {
    const main=route(track.path);
    const forks=shortcuts(main,track.branches);
    courses.set(track,{main,forks});
  }
  const {main,forks}=courses.get(track),limit=track.length;
  const state={},board=descent(track,main,forks);
  let airInput;
  const grips=['Indy','Melon','Tail Grab','Flying Squirrel','Nuclear','Nose Grab','Stalefish',
    'Method','Mute','Japan','Roast Beef','Stalemasky','Chicken Salad','Slob Air','Stiffy',
    'Swiss Cheese','Iguana','Canadian','Lein','Rocket','Crail','Spaghetti','Seatbelt Air','Experiment'];
  const held=new Float32Array(grips.length),sequence=[];
  let wind,windFlip,spinV,flipV,spin,flip,hold,prevDuck;
  let spinAt=0,releaseTime,catchAt,pending,reach;
  let edging,paceFactor,stability,tricks,popped,lastTrick;
  function reset(stats=[10,16,9,12],rider=0) {
    // The four displayed ratings affect edge response, cruising speed,
    // landing tolerance and aerial rotation, in that order.
    edging=1+(stats[0]-10)*.029;
    paceFactor=1+(stats[1]-17)*.012;
    stability=(stats[2]-9)*.034;
    tricks=1+(stats[3]-12)*.024;
    const [end,caught]=signatureFrames[rider];
    releaseTime=end/30;
    catchAt=caught/end;
    spin=flip=hold=spinAt=sequence.length=0;held.fill(0);
    pending=-1;reach=wind=windFlip=spinV=flipV=0;
    popped=prevDuck=false;lastTrick=0;airInput=null;
    const offset=initialOffset,p={...main.point(0),...main.basis(0)};
    p.x+=offset*cos(p.yaw);
    p.z-=offset*sin(p.yaw);
    const ground=track.ground(p.x,p.z,p.y);
    p.floor=Number.isFinite(ground)?ground:p.y;
    Object.assign(state,{x:p.x,y:p.floor,z:p.z,yaw:p.yaw,pitch:Math.atan(p.slope),
      turn:0,shove:0,shovePose:0,switch:false,air:0,grab:0,crouch:0,braking:0,land:0,fall:0,impact:0,speed:0,spin:0,flip:0,heading:p.yaw,
      airtime:0,bigAir:0,repeated:false,squirrel:0,nuclear:0,banked:0,airScore:0,trickCharge:0,grabType:grips[0],comboTime:0,letters:0,
      specialWindow:0,release:0,signature:specials[rider],specials:0,
      score:0,time:0,progress:0,combo:0,boost:false,charge:0,grounded:true,finished:false,
      offset,onBranch:false,grind:0,railOffset:undefined,grade:Math.atan(p.slope),
      message:'',messageTime:0,preview:'',routes:0,guide:'',floor:p.floor});
    board.reset(state);
    state.landOnRail=y=>{
      if(state.grounded||state.vy>=0||!airInput)return;
      board.mount(state,y);
      aerial(0,airInput.turn,airInput.rotate,false,airInput.invert,true,false);
    };
  }
  reset();

  function aerial(dt,turn,rotate,grip,invert,land,boost,holdType,grabName) {
    const s=state;
    s.airtime+=dt;
    if(s.release || (s.specialWindow>0&&grip&&boost&&s.airtime>.23&&!s.fall&&!land)){
      s.release=min(1,s.release+dt/releaseTime);
    }
    // The pad has separate air turn and trick axes. Keep raw rotations
    // relative to the takeoff stance so riding switch never scores twice.
    const speed=PI*tricks;
    if(s.airtime===dt){
      spinV=wind*speed*2.55;
      flipV=windFlip*speed*2.35;
      wind=windFlip=0;
    }
    if(!spinAt&&(abs(rotate)>.1||abs(spinV)>.5))spinAt=s.airtime;
    const push=1-Math.exp(-dt*17);
    spinV=mix(spinV,rotate*speed*2.1,push);
    flipV=mix(flipV,invert*speed*1.88,push);
    spin+=spinV*dt;
    flip+=flipV*dt;
    // On stick release, let momentum finish the movement before spotting
    // whichever end of the board will be pointing downhill.
    if(abs(rotate)<.1&&abs(spinV)<1.6)spin-=.5*angle(spin*2)*(1-Math.exp(-dt*8));
    if(!invert&&abs(flipV)<1.6)flip-=angle(flip)*(1-Math.exp(-dt*8));
    const named=grabName?grips.indexOf(grabName):-1;
    const hand=named>=0?named:holdType==='squirrel'?3:holdType==='nuclear'?4:
      holdType==='melon'?1:holdType==='tail'?2:holdType==='indy'?0:turn<-.35?1:turn>.35?2:0;
    if(grip&&!s.release&&!(s.specialWindow>0&&boost)){
      // A grip only counts after a continuous reach. Include the time
      // spent getting there, but don't add unrelated taps together.
      if(pending!==hand){
        reach=pending<0?0:-.08;
        pending=hand;
      }
      s.grabType=grips[hand];
      if(reach>=.17)held[hand]+=dt;
      else if((reach+=dt)>=.17){
        if(!held[hand])sequence.push({hand,late:s.airtime>1.1});
        held[hand]+=reach;
      }
    }else pending=-1;
    if(s.airtime>.23) {
      const spins=Math.floor(abs(spin)/PI+.35)*180,flips=Math.round(abs(flip)/(2*PI));
      const actions=[];
      if(spins)actions.push((spinAt>1?'Late ':'')+(spin>0?'BS ':'FS ')+spins);
      if(flips)actions.push((flips>1?flips+'× ':'')+(flip>0?'Front Flip':'Back Flip'));
      // Direction, 24 grip flags and separate bits for the signature
      // and backflip all fit in one mask for repeat detection.
      let family=(spins?(spin<0?1:2):0)|(flips?(flip<0?1<<28:4):0);
      let gripValue=0,chain='';
      // Keep grips in the order the rider actually landed them in the air.
      // The two advanced poses can be held and linked without a board release.
      for(const entry of sequence){
        const i=entry.hand,seconds=held[i];
        family|=8<<i;
        const extended=seconds>.36;
        if(chain)chain+=entry.late?' to Late ':' to ';
        chain+=i===3&&extended?'Skinned Flying Squirrel':i===4&&extended?'Nuclear Reactor':grips[i];
        gripValue+=i===3?540+750*seconds:i===4?180+920*seconds:180+90*seconds;
      }
      if(chain)actions.push(chain);
      if(s.release){
        family|=1<<27;
        actions.unshift(s.signature);
      }
      const trick=actions.join(' ');
      const repeat=trick&&family===lastTrick;
      const advanced=(family&((8<<3)|(8<<4)))!==0;
      // Points stop climbing on release. Spinning through the landing
      // reduces the payout, without making the mid-jump display flicker.
      const hang=advanced?0:s.airtime*(trick?65:popped?20:0);
      const spotted=!land||(!invert&&abs(rotate)<.55);
      const base=spins/180*(advanced?480:270)+flips*600+gripValue+hang+2500*s.release;
      const value=Math.round(base*(repeat?.55:1)*(spotted?1:.62)/10)*10;
      const multiplier=trick&&!repeat?min(s.combo+1,5):1;
      s.airScore=value*multiplier;
      // The chrome rings preview precisely what will be banked on landing.
      s.trickCharge=trick?(repeat?.067:.115)+value/3400+.025*multiplier:0;
      s.preview=trick||s.airtime.toFixed(1)+' s';
      if(land) {
        const aligned=s.airtime<.62||abs(angle(spin*2))<2.27+stability;
        const clean=aligned&&abs(angle(flip))<1.39+stability&&(!s.release||s.release>=catchAt-1e-6);
        // The recorded cliff awards a flat bonus in addition to the
        // trick points, after the board touches down safely.
        s.bigAir=clean&&trick&&s.airtime>=4?2000:0;
        s.banked=clean?s.airScore+s.bigAir:0;
        s.repeated=!!(clean&&repeat);
        if(trick&&clean)lastTrick=family;
        s.combo=clean&&trick?multiplier:0;
        s.comboTime=s.combo?3.8:0;
        if(clean) {
          if(spins%360)s.switch=!s.switch;
          s.score+=s.airScore+s.bigAir;
          if(s.release){
            s.letters=min(6,s.letters+1);
            s.specialWindow=20;
            s.specials++;
          }
          if(s.combo)s.charge=clamp(s.charge+s.trickCharge);
          if(s.airScore)s.message=trick||'Air';
        } else {
          s.speed*=.54+stability*.26;s.charge*=.5;s.fall=1;
          if(s.letters<6)s.specialWindow=0;
          s.message=s.release&&s.release<catchAt-1e-6?'Missed the catch':'Missed landing';
        }
        if(!clean||s.airScore)s.messageTime=s.bigAir?2.54:1.65;
        s.land=1;
      }
    }
    if(land){
      clearTrick(s);
    }
  }
  function clearTrick(s) {
    s.preview='';popped=false;s.trickCharge=s.airScore=s.airtime=s.release=spin=flip=spinAt=sequence.length=0;held.fill(0);
    pending=-1;reach=wind=windFlip=spinV=flipV=0;
  }
  function hitFence(s){
    clearTrick(s);
    s.fall=s.land=s.impact=1;
    s.combo=s.comboTime=s.banked=s.bigAir=hold=0;
    s.boost=false;s.charge*=.5;
    if(s.letters<6)s.specialWindow=0;
    s.speed*=.069;
    s.message='Wipeout';s.messageTime=1.35;
  }
  function recover(s,lost=false){
    clearTrick(s);
    hold=0;prevDuck=false;
    board.recover(s,lost);
  }
  function finishPose(s,input,releaseInput,room,rate,dt){
    s.air=mix(s.air,s.grounded?0:1,rate);
    // Ease between poses instead of snapping the arms from heel to nose.
    const moving=!s.grounded&&input.grab&&!s.release&&!s.impact&&!(releaseInput&&input.boost);
    s.grab=min(room,mix(s.grab,moving?1:0,rate));
    const blend=1-Math.exp(-dt*(s.grounded?26:13));
    // Unwind the inverted poses before the deck meets the slope.
    s.squirrel=min(room,mix(s.squirrel,moving&&s.grabType==='Flying Squirrel'?1:0,blend));
    s.nuclear=min(room,mix(s.nuclear,moving&&s.grabType==='Nuclear'?1:0,blend));
    const align=s.grounded?1-Math.exp(-dt*14):1;
    const facing=(s.switch?PI:0)-spin;
    const inversion=s.switch?flip:-flip;
    s.spin=angle(s.spin+angle(facing-s.spin)*align);
    s.flip=angle(s.flip+angle(inversion-s.flip)*align);
  }
  function step(dt,input) {
    const s=state;
    if(s.finished)return;
    s.time+=dt;
    if(input.reset){recover(s);return}
    if(!s.land)s.bigAir=0;
    if(!s.messageTime||s.airtime>.2||s.grind)s.banked=0;
    s.messageTime=max(0,s.messageTime-dt);
    s.land=max(0,s.land-3.6*dt);
    s.impact=max(0,s.impact-dt*.68);
    s.fall=max(s.impact,s.fall-1.3*dt);
    const recovering=s.impact>.2;
    if(s.grounded&&!s.grind){
      s.comboTime=max(0,s.comboTime-dt);
      if(!s.comboTime)s.combo=0;
    }
    if(s.letters===6){s.charge=1;s.specialWindow=20}
    else if(s.specialWindow>0){
      s.specialWindow=max(0,s.specialWindow-dt);
      if(!s.specialWindow)s.charge=min(s.charge,.75);
    }else if(s.charge>=.999)s.specialWindow=20;
    const releaseInput=!s.grounded&&input.grab&&s.specialWindow>0;
    s.boost=!recovering&&!!input.boost && s.charge>0 && !input.brake && s.fall<.4 && !releaseInput;
    if(s.boost&&s.letters<6)s.charge=max(0,s.charge-dt*.185);
    const turn=recovering?0:clamp(input.turn||0,-1,1),rate=1-Math.exp(-dt*7);
    const rotate=recovering?0:clamp(input.spin??turn,-1,1);
    const invert=recovering?0:clamp(Number(input.flip||0),-1,1);
    // BTNMAP0 gives the left stick control of the line while the
    // directional pad winds up a trick. Legacy keys share a single axis.
    const airTurn=input.spin==null?0:clamp(input.stick??turn,-1,1);
    const windUp=input.duck&&input.spin!=null;
    const launch=prevDuck&&!input.duck&&hold>0;
    const steer=recovering?0:s.grounded&&!windUp&&!launch?turn:airTurn;
    s.turn=mix(s.turn,steer,1-Math.exp(-dt*7*edging));
    const braked=input.brake&&s.grounded;
    s.braking=mix(s.braking,braked?1:0,rate);
    const tucked=(input.duck||input.tuck)&&s.grounded&&!braked;
    if(!recovering&&input.duck&&s.grounded){
      hold=min(hold+dt,1);
      const load=1-Math.exp(-dt*7);
      wind=mix(wind,rotate,load);
      windFlip=mix(windFlip,invert,load);
    }
    const poppedNow=!recovering&&prevDuck&&!input.duck&&s.fall<.5&&
      (s.grounded||hold>0&&s.airtime<.12);
    const impulse=poppedNow?6.2+min(1,hold*1.7)*5.7+1.6*s.grind:0;
    if(poppedNow)popped=true;
    prevDuck=input.duck;
    if(!input.duck||s.airtime>=.12)hold=0;
    s.crouch=mix(s.crouch,hold?min(1,.4+hold):tucked?.56:0,rate);
    airInput={turn,rotate,invert};
    const {crash,landed,lost}=board.step(dt,s,{steer,impulse,tucked,edging,paceFactor,recovering,braked});
    if(lost){recover(s,true);return}
    if(crash)hitFence(s);
    if(!s.impact&&(!s.grounded||landed)){
      aerial(dt,turn,rotate,input.grab,invert,landed,input.boost,input.holdType,input.grabName);
    }
    const room=s.vy>=0||s.floor>s.y?1:clamp((s.y-s.floor)/max(.4,-.19*s.vy));
    finishPose(s,input,releaseInput,room,rate,dt);
  }
  return {state,step,reset,limit,forks};
}
