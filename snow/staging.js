import {meetings} from './disc/cues.js?v=9';
import {clamp,ease} from './motion.js?v=5';

// A conversation is indivisible. Pick a complete take for two people in
// this heat and keep the recording's speaker order, even if the user replies.
export function createDirector(camera,sound){
  const rounds=new Map(),results=new Map();
  let partner=null;
  function partners(id){
    const cast=new Set();
    for(const [a,b] of meetings){
      if(a===id||b===id)cast.add(a===id?b:a);
    }
    return cast;
  }
  function sequence(lines,mood,call=null){
    let end=.31;
    const parts=lines.map(([key,id])=>{
      const at=end,length=sound.duration(key,id);
      end+=length+.16;
      sound.anticipate(key,id);
      return {key,id,at,length};
    });
    return {parts,mood,call,end:end+.31,extra:Math.max(0,end+.31-4.82),started:0};
  }
  function arrival({rider,solo,showoff,circuit},heat,field){
    partner=null;
    if(circuit&&!heat&&!solo)return null;
    const round=heat===2?'finals':heat?'semis':null;
    const key=rider+':'+field.join('/');
    const n=rounds.get(key)||0;
    rounds.set(key,n+1);
    if(!solo){
      const valid=[];
      for(let i=0;i<meetings.length;i++){
        const [a,b]=meetings[i];
        if(a===rider&&field.includes(b)||b===rider&&field.includes(a))valid.push(i);
      }
      // Rotate partners before repeating the same matchup's second take.
      if(valid.length){
        const priority=new Map(),takes=new Map();
        for(const i of valid){
          const [a,b]=meetings[i],other=a===rider?b:a;
          const seen=takes.get(other)||0;
          priority.set(i,seen*field.length+field.indexOf(other));
          takes.set(other,seen+1);
        }
        const sorted=valid.sort((i,j)=>priority.get(i)-priority.get(j));
        const pick=sorted[n%sorted.length],[a,b,foe]=meetings[pick];
        partner={id:a===rider?b:a,foe};
        return sequence([['call'+pick,a],['reply'+pick,b]],foe?'foe':'friend',round||(foe?'foe':'friendly'));
      }
    }
    return sequence([[(n%2?'salute':'venueCall')+rider,rider]],'intro',showoff?'points':round);
  }
  function result({rider,solo,showoff},place,rival){
    if(!solo&&rival>=0){
      return sequence([['confront'+rival,rival],['comeback'+rider,rider]],'foe');
    }
    if(solo&&!showoff)return null;
    const won=place===1,placed=place<=3;
    const name=won?'victory':placed?'salute':'defeat';
    const take=results.get(name+rider)||0;
    results.set(name+rider,take+1);
    // The per-rider banks are loaded during the race. If unavailable,
    // the indexed cutscene still works with sound off or a slow connection.
    const extra=won?'won':!placed?'lost':null;
    const lead=extra&&take%2&&sound.duration(extra,rider)?extra:name+rider;
    const lines=[[lead,rider]];
    if(won&&!solo&&partner){
      const reply=partner.foe?'envy':'praise';
      if(sound.duration(reply,partner.id))lines.push([reply,partner.id]);
    }
    const shot=sequence(lines,placed?'win':'lose');
    if(shot.parts.length>1)shot.parts[1].mood=partner.foe?'foe':'friend';
    return shot;
  }
  function draw(cut,t,player,athlete,race,ground,anchor,finish=false){
    const {parts,mood,end}=cut;
    const pair=parts.length>1;
    const one=parts[0],two=parts[1];
    const reverse=pair&&t>=two.at-.06;
    const who=reverse?two:one;
    const other=pair?(one.id===player?two.id:one.id):-1;
    const co=race.isolate(other);
    while(cut.started<parts.length&&parts[cut.started].at<=t){
      const part=parts[cut.started++];
      sound.say(part.key,pair?(part===one?-.24:.24):0,part.id);
    }
    const clip=sound.speech();
    const ang=anchor.heading,dx=Math.sin(ang),dz=Math.cos(ang);
    const step=finish?0:-4.4;
    const originX=anchor.x+dx*step,originZ=anchor.z+dz*step;
    const base=ground(originX,originZ,anchor.y);
    const floor=Number.isFinite(base)&&Math.abs(base-anchor.y)<6?base:anchor.y;
    const x=(u,v)=>originX+dz*u+dx*v,z=(u,v)=>originZ-dx*u+dz*v;
    const bob=clamp((t-who.at)/who.length);
    const stance=pair?.67:0;
    let eye=1.43;
    for(const actor of parts){
      const rig=actor.id===player?athlete:co;
      const side=pair?(actor===one?1:-1):0;
      const active=actor===who,turn=side*.83;
      const u=stance*side,v=side*.04;
      const weight=ease(t,actor.at-.16,actor.at+.27)*(1-ease(t,actor.at+actor.length-.19,actor.at+actor.length+.26));
      const y=ground(x(u,v),z(u,v),floor);
      const delta=Number.isFinite(y)&&Math.abs(y-floor)<.4?y-floor:0;
      rig.root.position.set(x(u,v),floor+delta+.023,z(u,v));
      rig.root.rotation.set(0,ang+turn,0,'YXZ');
      rig.root.visible=true;
      rig.perform(t,side,actor.mood||mood,active?bob:0,weight,clip);
      if(active)eye=delta+rig.root.scale.y*(mood==='lose'?1.345:1.45);
    }
    // Cross the edit on the reply, keeping both riders on the same side
    // of the picture. A narrow phone gets a tighter single instead.
    const mobile=camera.aspect<.83;
    const wide=pair&&!mobile&&t<.86;
    const side=reverse?-1:1;
    const move=ease(t,0,end);
    const range=wide?3.18:pair?(mobile?2.68:1.97)-bob*.23:
      (mobile?3.42:2.58)-move*.59+(mood==='win'?.43:0);
    const u=pair?(wide?.17:-side*(.58+.14*bob)):.51-.96*move;
    const focus=pair&&!wide?side*(mobile?.6:.55):0;
    const lens=mobile?37:pair&&!wide?31:34;
    if(camera.fov!==lens){camera.fov=lens;camera.updateProjectionMatrix()}
    camera.position.set(x(u,-range),floor+1.22+.19*Math.sin(t*.69),z(u,-range));
    camera.userData.focus=Math.hypot(range,u-focus);
    camera.lookAt(x(focus,0),floor+(wide?1.25:eye+(mobile?-.08:.01)),z(focus,0));
  }
  function restore(){
    camera.userData.focus=0;
    camera.fov=camera.aspect<.9?69:59;
    camera.updateProjectionMatrix();
  }
  return {partners,arrival,result,draw,restore};
}
