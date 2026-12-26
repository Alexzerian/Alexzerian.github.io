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

// Connect branch end points to the nearest downstream race lines. Keep the
// steering choice on the way in and blend back to the primary route on exit.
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
  // At a multi-way fork, an early turn takes the first line. A later
  // turn selects the next exit instead of shadowing a coincident split.
  for(let i=choices.length-1;i>0;i--) {
    const a=choices[i-1],b=choices[i];
    if(a.side===b.side && b.start-a.start<18){
      a.start=b.start-18;
      a.alt=route([main.point(a.start),...a.pts,main.point(a.finish)]);
    }
  }
  // Center the last shortcut's guide through the elbow of the ice tube.
  const tube=choices.find(f=>Math.abs(f.start-2436.69)<1);
  if(tube?.pts.length>16){
    for(const [i,x,y,z] of [[13,.2,-1,2],[14,-.7,-3,3.15],[15,-1.42,-3.6,3.1],[16,-.92,-.4,1.55]]) {
      const p=tube.pts[i];
      tube.pts[i]={x:p.x+x,y:p.y+y,z:p.z+z};
    }
    tube.alt=route([main.point(tube.start),...tube.pts,main.point(tube.finish)]);
  }
  return choices;
}

// [Start, end, left edge, right edge] in course meters for the main run
// and each shortcut. The height map cannot see fences and overhangs.
const shoulders=[
  [[0,24,8,8],[58,96,9.6,6.5],[252,324,5.9,7.8],[717,806,7,5.8],[807,837,9.6,5.5],[1140,1168,9.6,6],[1245,1280,4.6],[1450,1519,2.35,1.2],[1632,1716,4.7],[1872,1925,5.4],[1952,2024,9.6,2.8],[2049,2098,9.6,0.95],[2280,2390,3.7,3.5],[2389,2410,3.45],[2458,2558,4.75],[2572,2666,2.55],[2969,2997,4,4],[3060,3150,2.65,0.9],[4160,4192,4.1,1.5],[4260,4324,3.65,1.2],[4324,4376,1.8,0.95]],
  [[250,326,6,4.3],[340,535,0.7,7],[550,581,3],[602,632,6.5,1.3]],
  [[660,706,1,1],[865,904,3,5],[1430,1464,9.6,0.25],[1480,1561,1.6,8],[1696,1769,9.6,4]],
  [[680,706,1.8,2],[768,876,4.6,.5],[1385,1414,3],[1423,1610,1.25],[1645,1854,4,2.6],[2065,2258,0.55,1.5],[2295,2364,1.2,1.35],[2554,2619,4,7],[2704,2740,9.6,0.85]],
  [[680,731,1.2,1.2],[832,854,0.15],[1224,1324,9.6,3.25],[1330,1439,3.3,4],[1696,1769,9.6,4]],
  [[838,886,5,1.2],[940,1180,1.75,1.5],[1200,1222,6,3]],
  [[2436,2474,1.5,0.6],[2475,2777,1.95,1.4],[2780,2886,2.2,1.5]]
];

// Probe the banks once per route. Taper the usable width before a wall or
// drop so a hard turn cannot carry the board through the side of the trail.
function measureBanks(path,track,index=0,fork) {
  const stride=3,n=Math.ceil(path.end/stride);
  const left=new Float32Array(n+1),right=new Float32Array(n+1);
  const lips=new Float32Array(n+1);
  for(let i=0;i<=n;i++) {
    const d=i*stride,p=path.point(d),{yaw}=path.basis(d);
    const dx=cos(yaw),dz=-sin(yaw);
    const h0=track.ground(p.x,p.z,p.y);
    lips[i]=Number.isFinite(h0)?min(h0,p.y+32):p.y-24;
    // Project nearby trunks onto the lateral axis once, before the race.
    // Extra depth keeps the chase camera clear just past the branches.
    // The outer probe is at 10 m. Keep a shoulder of snow outside each edge.
    let low=9.6,high=9.6;
    if(track.trees)for(const tree of track.trees){
      const x=tree.x-p.x,z=tree.z-p.z;
      if(abs(x)>20||abs(z)>20||p.y<tree.y-5||p.y>tree.top+2)continue;
      const behind=z*dx-x*dz;
      if(behind < -tree.radius-2 || behind > tree.radius+5)continue;
      const side=x*dx+z*dz;
      if(side>0)high=min(high,max(0,side-tree.radius));
      else low=min(low,max(0,-side-tree.radius));
    }
    const raceAt=fork?mix(fork.start,fork.finish,d/path.end):d;
    for(const [a,b,L,R=9.6] of shoulders[index]||[]) {
      if(raceAt>=a&&raceAt<=b){low=min(low,L);high=min(high,R)}
    }
    // A cliff below the entire launch line is open air. Only shrink the
    // line when the side falls away farther than the centre of the chute.
    const bottom=Number.isFinite(h0)?min(p.y,h0)-20:p.y-20;
    for(const side of [-1,1]) {
      const bank=side<0?left:right;
      let width=side<0?low:high;
      for(let w=2;w<=10;w+=2) {
        const h=track.ground(p.x+dx*side*w,p.z+dz*side*w,p.y);
        if(!Number.isFinite(h)||h>p.y+6||h<bottom){width=min(width,w-2);break}
      }
      bank[i]=i?min(width,bank[i-1]+.8):width;
    }
  }
  for(const bank of [left,right]) {
    for(let i=n-1;i>=0;i--)bank[i]=min(bank[i],bank[i+1]+.8);
  }
  // Some shortcut seams jump straight up to a second snow deck. Project
  // a ramp backwards from each high lip so the board clears its front edge.
  const ramps=new Float32Array(n+1).fill(-1e6);
  for(let i=n-1;i>=0;i--) {
    if(lips[i+1]-lips[i]>stride)ramps[i+1]=max(ramps[i+1],lips[i+1]);
    if(ramps[i+1]>lips[i])ramps[i]=ramps[i+1]-stride*1.25;
  }
  function sample(values,d) {
    const t=clamp(d/stride,0,n),i=min(n-1,Math.floor(t));
    return mix(values[i],values[i+1],t-i);
  }
  path.width=(d,side)=>sample(side<0?left:right,d);
  path.ramp=d=>sample(ramps,d+stride)-.4;
}

// All racers use the same route interpolation and branch junctions.
const courses=new WeakMap();
export function makeRun(track,initialOffset=0) {
  if (!courses.has(track)) {
    const main=route(track.path);
    const forks=shortcuts(main,track.branches);
    measureBanks(main,track);
    forks.forEach((f,i)=>measureBanks(f.alt,track,i+1,f));
    courses.set(track,{main,forks});
  }
  const {main,forks}=courses.get(track),limit=track.length;
  const state={};
  const grips=['Indy','Melon','Tail Grab','Flying Squirrel','Nuclear'];
  const held=new Float32Array(grips.length),sequence=[];
  let spinAt=0,releaseTime,catchAt,pending,reach;
  let line,d,offset,across,choice,spin,flip,hold,prevDuck,vy,lastFloor,carry;
  let lateralYaw,edging,paceFactor,stability,tricks,popped,lastTrick;
  function coords(path,s,side,dt=0) {
    const p=path.point(s),{yaw,slope}=path.basis(s);
    // Blend the sideways axis through junctions so an outside rider
    // doesn't sweep through a rock when the piste abruptly turns.
    if(dt)lateralYaw+=clamp(angle(yaw-lateralYaw),-2.9*dt,2.9*dt);
    p.x+=side*cos(lateralYaw);
    p.z-=side*sin(lateralYaw);
    const h=track.ground(p.x,p.z,p.y);
    const floor=Number.isFinite(h)?clamp(h,p.y-24,p.y+32):p.y-24;
    return {...p,yaw,slope,floor};
  }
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
    line=main;
    choice=null;
    d=across=spin=flip=hold=vy=carry=spinAt=sequence.length=0;held.fill(0);
    pending=-1;reach=0;
    offset=initialOffset;popped=false;lastTrick=0;
    lateralYaw=main.basis(0).yaw;
    prevDuck=false;
    const p=coords(main,0,offset);
    lastFloor=p.floor;
    Object.assign(state,{x:p.x,y:p.floor,z:p.z,yaw:p.yaw,pitch:Math.atan(p.slope),
      turn:0,air:0,grab:0,crouch:0,braking:0,land:0,fall:0,impact:0,speed:0,spin:0,flip:0,heading:p.yaw,
      airtime:0,bigAir:0,repeated:false,squirrel:0,nuclear:0,banked:0,airScore:0,trickCharge:0,grabType:grips[0],comboTime:0,letters:0,
      specialWindow:0,release:0,signature:specials[rider],specials:0,
      score:0,time:0,progress:0,combo:0,boost:false,charge:0,grounded:true,finished:false,
      offset,onBranch:false,grind:0,railOffset:undefined,grade:Math.atan(p.slope),
      message:'',messageTime:0,preview:'',routes:0,guide:'',floor:p.floor});
  }
  reset();

  function aerial(dt,turn,grip,invert,land,boost,holdType) {
    const s=state;
    s.airtime+=dt;
    if(s.release || (s.specialWindow>0&&grip&&boost&&s.airtime>.23&&!s.fall&&!land)){
      s.release=min(1,s.release+dt/releaseTime);
    }
    const rotation=dt*PI*tricks;
    if(!spinAt&&abs(turn)>.1)spinAt=s.airtime;
    spin+=turn*rotation*2.1;
    if(abs(turn)<.1)spin-=.5*angle(spin*2)*(1-Math.exp(-dt*7.3));
    if(invert)flip+=rotation*1.88;
    // Releasing a flip lets the rider spot the snow and square up. Holding
    // through touchdown is risky, especially on a less stable board.
    else flip-=angle(flip)*(1-Math.exp(-dt*7.3));
    const hand=holdType==='squirrel'?3:holdType==='nuclear'?4:turn<-.35?1:turn>.35?2:0;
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
      const spins=Math.floor(abs(spin)/PI+.3)*180,flips=Math.round(flip/(2*PI));
      const actions=[];
      if(spins)actions.push((spinAt>1?'Late ':'')+(spin>0?'BS ':'FS ')+spins);
      if(flips)actions.push(flips>1?flips+'× flip':'Flip');
      let family=(spins?(spin<0?1:2):0)|(flips?4:0);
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
        family|=256;
        actions.unshift(s.signature);
      }
      const trick=actions.join(' ');
      const repeat=trick&&family===lastTrick;
      const advanced=(family&192)!==0;
      // Points stop climbing on release. Spinning through the landing
      // reduces the payout, without making the mid-jump display flicker.
      const hang=advanced?0:s.airtime*(trick?65:popped?20:0);
      const spotted=!land||(!invert&&abs(turn)<.55);
      const base=spins/180*(advanced?480:270)+flips*600+gripValue+hang+2500*s.release;
      const value=Math.round(base*(repeat?.55:1)*(spotted?1:.62)/10)*10;
      const multiplier=trick&&!repeat?min(s.combo+1,5):1;
      s.airScore=value*multiplier;
      // The chrome rings preview precisely what will be banked on landing.
      s.trickCharge=trick?(repeat?.067:.115)+value/3400+.025*multiplier:0;
      s.preview=trick||s.airtime.toFixed(1)+' s';
      if(land) {
        const aligned=s.airtime<.62||abs(spin)<.7*PI||abs(angle(spin*2))<2.27+stability;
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
          s.score+=s.airScore+s.bigAir;
          if(s.airtime>=4)s.speed*=.82;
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
    if(land)clearTrick(s);
  }
  function clearTrick(s) {
    s.preview='';popped=false;s.trickCharge=s.airScore=s.airtime=s.release=spin=flip=spinAt=sequence.length=0;held.fill(0);
    pending=-1;reach=0;
  }
  function hitFence(s){
    clearTrick(s);
    s.fall=s.land=s.impact=1;
    s.combo=s.comboTime=s.banked=s.bigAir=hold=0;
    s.boost=false;s.charge*=.5;
    if(s.letters<6)s.specialWindow=0;
    s.speed*=.069;
    s.message='Wipeout';s.messageTime=1.35;
    // Rebound from the board edge. Keep coasting while getting up so
    // the same post cannot trap the rider, even with a turn held down.
    across=-Math.sign(offset||across||1)*8.4;
    vy=min(0,vy);
  }
  function step(dt,input) {
    const s=state;
    if(s.finished)return;
    s.time+=dt;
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
    s.turn=mix(s.turn,turn,1-Math.exp(-dt*7*edging));
    const current=line.basis(d,3);
    // Push out of the gate, bleed speed across the flat S-bend, then
    // gather speed again on the face of the lip. These are distances along
    // the course, so a different board, a carve or braking changes the timing.
    const metres=s.progress*limit,drop=clamp((metres-124)/22);
    const flat=clamp((metres-47)/12)*(1-clamp((metres-96)/26));
    const approach=mix(17.63,13.92,flat)+clamp((metres-119)/13)*2.25;
    const slope=clamp(-current.slope,-.4,1);
    const cruising=mix(approach,26+slope*9,drop)*paceFactor;
    const braked=input.brake&&s.grounded;
    s.braking=mix(s.braking,braked?1:0,rate);
    const tucked=input.duck&&s.grounded;
    const drag=abs(s.turn)*2.85;
    const pace=cruising+(s.boost?17:0)+(tucked?mix(.22,4,drop):0)-drag;
    const accel=braked?2.5:mix(1.055,slope>.5?1.1:.68,drop);
    // In the air the stick spins the board. Drag, braking, and a tuck
    // only affect speed on snow. Keep the extra momentum of a boost.
    if(recovering)s.speed=min(s.speed+dt*1.02,3.7);
    else if(!s.grounded&&!s.boost){
      const terminal=33.08*paceFactor;
      if(s.speed<terminal)s.speed=min(terminal,s.speed+dt*13.7*max(0,slope));
      else s.speed=max(terminal,s.speed-dt*1.5);
    }else{
      s.speed=mix(s.speed,braked?10:pace,1-Math.exp(-dt*accel*(1-.65*s.land)));
    }
    hold=!recovering&&input.duck&&s.grounded?min(hold+dt,1):hold;
    if(!recovering&&prevDuck&&!input.duck&&s.fall<.5&&(s.grounded||hold>0&&s.airtime<.12)) {
      vy=max(vy,-5)+6.2+min(1,hold*1.7)*5.7+1.6*s.grind;
      popped=true;s.grounded=false;
    }
    prevDuck=input.duck;
    if(!input.duck||s.airtime>=.12)hold=0;
    s.crouch=mix(s.crouch,hold?min(1,.4+hold):0,rate);
    if(s.grind>0 && Number.isFinite(s.railOffset)){offset=s.railOffset;across=0}
    const edgeSpeed=s.grounded?12*edging:6;
    const response=1-Math.exp(-dt*4.7*edging);
    across=mix(across,turn*edgeSpeed*min(1,s.speed/10)-offset*.44,response);
    // A newly selected shortcut can be narrower than the incoming trail.
    const next=offset+across*dt,radius=line.width(d,next);
    offset=clamp(next,min(-radius,offset+12*dt),max(radius,offset-12*dt));
    s.offset=offset;
    const travel=s.speed*dt/hypot(1,current.slope);
    s.guide='';
    if(!choice) {
      for(const f of forks){
        if(d>f.start)continue;
        if(f.start-d>70)break;
        if(!s.guide)s.guide=f.side<0?'←  Split':'Split  →';
        if(d+travel>f.start&&turn*f.side>.48) {
          choice=f;line=f.alt;d-=f.start;s.routes++;
          s.message='Side line';s.messageTime=1.2;
          break;
        }
      }
    }
    d+=travel;
    if(choice&&d>=line.end) {
      d=choice.finish+d-line.end;
      line=main;choice=null;
    }
    const dist=choice?mix(choice.start,choice.finish,d/line.end):d;
    s.progress=clamp(dist/limit);
    s.onBranch=!!choice;
    const p=coords(line,d,offset,dt);
    // Project a lip forward over the occasional second deck and treat long
    // spans where the racing line leaves the mesh as real takeoffs.
    const ahead=coords(line,d+2.8,offset);
    p.floor=max(p.floor,ahead.floor-3.8,line.ramp(d));
    // A few route spans pass through tight caves, with another line
    // several stories above. Stay on this deck and under the roof.
    let overhead=Infinity;
    if(choice===forks[4]&&dist>942&&dist<1177) {
      overhead=4+max(0,967-dist)*.22;
      if(dist>1147) p.floor=min(p.floor,p.y);
    }
    if(choice===forks[5]&&dist>2445&&dist<2777)
      overhead=1.15+.2*clamp(min(dist-2496,2664-dist),0,10);
    if(!choice&&(dist>3082&&dist<3136 || dist>4270&&dist<4350))overhead=dist<3500?9:4;
    if(choice===forks[2]&&dist>2286&&dist<2320)
      p.floor=max(p.floor,p.y-min(18,1.7+max(0,abs(dist-2305)-7)*1.2));
    if(choice===forks[2]&&dist>2865&&dist<2887)
      p.floor=max(p.floor,p.y-max(.4,.95*(abs(dist-2879)-2)));
    p.floor=clamp(p.floor,lastFloor-55*dt,lastFloor+60*dt);
    s.x=p.x;s.z=p.z;s.floor=p.floor;
    const floorV=(p.floor-lastFloor)/dt;
    lastFloor=p.floor;
    const tangent=clamp(floorV,-s.speed*1.15,14);
    const hit=!s.impact&&s.speed>6&&!s.grind&&track.fence?.(s.x,s.y,s.z);
    if(hit)hitFence(s);
    if(s.grounded&&s.speed>6&&p.y-p.floor>.72&&ahead.y-ahead.floor>p.y-p.floor+.45) {
      vy=max(vy,current.slope*travel/dt+4);
      s.grounded=false;
    }
    if(s.grounded&&!s.impact&&floorV<vy-4.5&&(vy>2||floorV<-10))s.grounded=false;
    if(s.grounded) {
      s.y=p.floor;
      vy=mix(vy,tangent,1-Math.exp(-dt*23));
    }else{
      vy-=dt*24;
      // A terminal descent speed tracks the guide through a steep chute.
      // Only limit downward motion, never kick a rider upwards at a seam.
      const guideV=current.slope*travel/dt;
      const descent=min(-1,guideV+(p.y-2.5-s.y)*6);
      if(p.floor<p.y-2.45)vy=max(vy,descent);
      s.y+=vy*dt;
      const maxHeight=max(p.floor+1,p.y+max(9,14-abs(p.slope)));
      if(s.y>maxHeight)s.y=mix(s.y,maxHeight,min(1,dt*5));
      if(overhead<Infinity&&s.y>p.floor+overhead) {
        s.y=max(s.y-20*dt,p.floor+overhead);vy=min(vy,max(-8,floorV));
      }
      if(s.y<=p.floor+.008&&(vy<=max(0,floorV)||s.y<p.floor-.02)) {
        s.y=p.floor;s.grounded=true;vy=tangent;
      }
      if(!s.impact)aerial(dt,turn,input.grab,input.flip,s.grounded,input.boost,input.holdType);
    }
    s.air=mix(s.air,s.grounded?0:1,rate);
    // Ease between poses instead of snapping the arms from heel to nose.
    const moving=!s.grounded&&input.grab&&!s.release&&!s.impact&&!(releaseInput&&input.boost);
    s.grab=mix(s.grab,moving?1:0,rate);
    const blend=1-Math.exp(-dt*(s.grounded?26:13));
    // Unwind the inverted poses before the deck meets the slope.
    const room=s.grounded||s.release?0:vy>=floorV?1:clamp((s.y-p.floor)/max(.5,.21*(floorV-vy)));
    s.squirrel=min(room,mix(s.squirrel,moving&&input.holdType==='squirrel'?1:0,blend));
    s.nuclear=min(room,mix(s.nuclear,moving&&input.holdType==='nuclear'?1:0,blend));
    const look=line.basis(d+4,12);
    s.heading+=angle(look.yaw-s.heading)*(1-Math.exp(-dt*6.5));
    s.yaw+=angle(p.yaw-s.yaw-clamp(across/24,-.5,.5)+s.braking*1.18)*(1-Math.exp(-dt*10));
    s.pitch=mix(s.pitch,s.grounded?clamp(Math.asin(clamp(tangent/max(.1,s.speed),-.95,.8)),-1.08,.66):clamp(vy*.012,-.48,.28),rate);
    s.spin=angle(s.spin+angle(spin-s.spin)*(s.grounded?rate:1));
    s.flip=angle(s.flip+angle(flip-s.flip)*(s.grounded?rate:1));
    carry=mix(carry,Math.atan(look.slope),1-Math.exp(-dt*4));
    s.grade=clamp(carry,-.94,.22);
    s.finished=s.progress>=1;
  }
  return {state,step,reset,limit,forks};
}
