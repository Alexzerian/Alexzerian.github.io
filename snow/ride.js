// Distances are horizontal for timing gates, but motion follows the slope.
const {min,max,abs,hypot,sin,cos,atan2,PI}=Math;
const clamp=(x,a=0,b=1)=>min(b,max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=a=>atan2(sin(a),cos(a));
const smooth=t=>t*t*(3-2*t);
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z);

function route(points) {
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
  return choices;
}

export function makeRun(track) {
  const main=route(track.path), limit=track.length||main.end;
  const forks=shortcuts(main,track.branches||[]);
  const imported=!!track.branches;
  const state={};
  let line,d,offset,across,choice,spin,flip,hold,airtime,grabbing,prevDuck,vy,lastFloor,carry;
  function coords(path,s,side) {
    const p=path.point(s),{yaw,slope}=path.basis(s);
    p.x+=side*cos(yaw);
    p.z-=side*sin(yaw);
    const h=track.ground(p.x,p.z,p.y);
    // The guide also spans the long cliff jumps. Preserve the fall arc on
    // those sections, including the sections with no snow directly beneath.
    const floor=Number.isFinite(h)?clamp(h,p.y-24,p.y+9):p.y-24;
    return {...p,yaw,slope,floor};
  }
  function reset() {
    line=main;
    choice=null;
    d=offset=across=spin=flip=hold=airtime=grabbing=vy=carry=0;
    prevDuck=false;
    const p=coords(main,0,0);
    lastFloor=p.floor;
    Object.assign(state,{x:p.x,y:p.floor,z:p.z,yaw:p.yaw,pitch:Math.atan(p.slope),
      turn:0,air:0,grab:0,crouch:0,land:0,speed:8,spin:0,flip:0,heading:p.yaw,
      score:0,time:0,progress:0,combo:0,boost:0,grounded:true,finished:false,
      message:'',messageTime:0,preview:'',routes:0,guide:'',floor:p.floor});
  }
  reset();
  function step(dt,input) {
    const s=state;
    if (s.finished) return;
    s.time+=dt;
    s.messageTime=max(0,s.messageTime-dt);
    s.land=max(0,s.land-3.6*dt);
    s.boost=max(0,s.boost-dt);
    const turn=input.turn||0;
    const rate=1-Math.exp(-dt*7);
    s.turn=mix(s.turn,turn,rate);
    const current=line.basis(d,3);
    const pace=26+clamp(-current.slope,-.4,1)*9+(s.boost?10:0)+(input.duck?4:0);
    s.speed=mix(s.speed,input.brake?10:pace-abs(s.turn)*3,1-Math.exp(-dt*(input.brake?2.5:.68)));
    hold=s.grounded&&input.duck?min(hold+dt,1):hold;
    if (prevDuck&&!input.duck&&s.grounded) {
      vy=max(vy,-5)+6.2+min(1,hold*1.7)*5.7;
      s.grounded=false;
    }
    prevDuck=input.duck;
    if (!input.duck || !s.grounded)hold=0;
    s.crouch=mix(s.crouch,hold?min(1,.4+hold):0,rate);
    const radius=imported?10:15;
    across=mix(across,turn*(s.grounded?12:7)-offset*.51,1-Math.exp(-dt*4.7));
    offset=clamp(offset+across*dt,-radius,radius);
    const travel=s.speed*dt/hypot(1,current.slope);
    s.guide='';
    if(!choice) {
      const upcoming=forks.filter(f=>d<=f.start && f.start-d<70);
      if(upcoming.length) s.guide=upcoming[0].side<0?'←  Split':'Split  →';
      const options=upcoming.filter(f=>d+travel>f.start && turn*f.side>.48);
      if (options.length) {
        choice=options[0]; line=choice.alt; d-=choice.start;
        s.routes++;
        s.message='Side line'; s.messageTime=1.2;
      }
    }
    d+=travel;
    if(choice && d>=line.end) {
      d=choice.finish+d-line.end;
      line=main; choice=null;
    }
    const dist=choice?mix(choice.start,choice.finish,d/line.end):d;
    s.progress=clamp(dist/limit);
    const p=coords(line,d,offset);
    if(imported) {
      // Nearby decks sometimes overlap in plan view. A second sample ahead
      // anticipates the rising landing without teleporting up to that deck.
      const ahead=coords(line,d+2.8,offset);
      p.floor=max(p.floor,ahead.floor-3.8);
      p.floor=clamp(p.floor,lastFloor-55*dt,lastFloor+40*dt);
    }
    s.x=p.x;s.z=p.z;s.floor=p.floor;
    const floorV=(p.floor-lastFloor)/dt;
    lastFloor=p.floor;
    const tangent=clamp(floorV,-s.speed*1.15,14);
    if(s.grounded && floorV<vy-4.5 && (vy>2||floorV<-10)) s.grounded=false;
    if(s.grounded) {
      s.y=p.floor;
      vy=mix(vy,tangent,1-Math.exp(-dt*23));
    } else {
      vy-=dt*24;
      s.y+=vy*dt;
      // Ease the free fall towards the line in exceptionally deep chutes.
      const maxHeight=p.y+max(9,14-abs(p.slope));
      if(s.y>maxHeight) s.y=mix(s.y,maxHeight,min(1,dt*5));
      if(imported && s.y<p.y-2.5) {
        s.y=min(p.y-2.5,s.y+min(65*dt,p.y-2.5-s.y));
        vy=max(vy,-s.speed);
      }
      airtime+=dt;
      if(input.grab)grabbing+=dt;
      spin+=turn*dt*PI*1.85;
      if(input.flip)flip+=dt*PI*1.65;
      if(s.y<=p.floor+.008 && vy<=max(0,floorV)) {
        s.y=p.floor; s.grounded=true; vy=tangent;
        if(airtime>.29) {
          const spins=Math.floor(abs(spin)/PI+.23)*180,flips=Math.floor(flip/(2*PI)+.25);
          const clean=abs(angle(flip))<1.38;
          const grab=grabbing>.17;
          const trick=[spins||'',flips?(flips>1?flips+'× flip':'Flip'):'',grab?'Indy':''].filter(Boolean).join(' + ');
          const value=Math.round((spins*1.5+flips*600+(grab?180+grabbing*90:0)+airtime*85)/10)*10;
          s.combo=clean&&trick?min(s.combo+1,5):0;
          const points=clean?value*max(1,s.combo):0;
          s.score+=points;
          if(s.combo) s.boost=1.2+.35*s.combo;
          if(!clean)s.speed*=.54;
          s.message=clean?(trick||'Air')+'  +'+points.toLocaleString('en-US'):'Missed landing';
          s.messageTime=1.65; s.land=1;
        }
        airtime=grabbing=spin=flip=0;
      }
    }
    s.air=mix(s.air,s.grounded?0:1,rate);
    s.grab=mix(s.grab,!s.grounded&&input.grab?1:0,rate);
    s.preview=airtime>.24?[Math.floor(abs(spin)/PI)*180||'',flip>2?'Flip':'',input.grab?'Indy':''].filter(Boolean).join(' + ')||airtime.toFixed(1)+' s':'';
    const look=line.basis(d+4,12);
    s.heading+=angle(look.yaw-s.heading)*(1-Math.exp(-dt*6.5));
    s.yaw+=angle(p.yaw-s.yaw-clamp(across/24,-.5,.5))*(1-Math.exp(-dt*10));
    s.pitch=mix(s.pitch,s.grounded?clamp(Math.asin(clamp(tangent/s.speed,-.95,.8)),-1.08,.66):clamp(vy*.012,-.48,.28),rate);
    s.spin+=angle(spin-s.spin)*(s.grounded?rate:1);
    s.flip+=angle(flip-s.flip)*(s.grounded?rate:1);
    carry=mix(carry,Math.atan(look.slope),1-Math.exp(-dt*4));
    s.grade=clamp(carry,-.94,.22);
    s.finished=s.progress>=1;
  }
  return {state,step,reset,limit};
}
