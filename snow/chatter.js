// Race dialogue is driven by simulation events, with a single floor for
// the announcer, the player and nearby opponents. Times here are run seconds.
const grabs=[
  ['Skinned Flying Squirrel','skinned'],['Flying Squirrel','squirrel'],
  ['Nuclear Reactor','reactor'],['Nuclear','nuclear'],['Tail Grab','tail'],
  ['Melon','melon'],['Indy','indy']
];
function trickName(label){
  for(const [move,key] of grabs)if(label.includes(move))return key;
  const spin=label.match(/(BS|FS) (\d+)/);
  if(spin&&+spin[2]<=2160)return spin[1].toLowerCase()+spin[2];
  const flip=label.match(/(?:(\d+)× )?flip/i);
  if(flip&&(+flip[1]||1)<=3)return 'flip'+(flip[1]||1);
  return 'stuck';
}

export function raceVoices({say,free,prepare}){
  const recent=new Map();
  let pending,turn=0,crashes=0,landings=0,rides=0,flights=0,boosts=0,tight=0,slow=0;
  // Measured launch points on the main Garibaldi line. Avoid calling a jump
  // when the rider has taken a bypass, braked or left the ground already.
  const lips=[531,731,2019,2197,2887,3365,4081];
  function reset(){
    pending=null;turn=crashes=landings=rides=flights=boosts=tight=slow=0;recent.clear();
  }
  function update(s,prev,rank,id,rival,showoff){
    const now=s.time;
    tight=rival?.close?tight||now:0;
    slow=s.speed<8&&s.grounded&&!s.fall?slow||now:0;
    const ready=(tag,gap)=>now-(recent.get(tag)??-1000)>gap;
    const call=(key,who=null,pan=0,other)=>{
      recent.set(key,now);
      say(key,pan,who,other);
    };
    function later(wait,key,who=null,pan=0,window=1,other){
      prepare(key,who,other);
      pending={at:now+wait,expire:now+wait+window,key,who,pan,other};
    }
    if(now>=4.05&&prev.time<4.05){
      pending=null;call('rahzel');return;
    }
    const impact=s.impact>prev.impact,land=s.land>prev.land;
    if((land||impact)&&s.fall>prev.fall){
      if(!ready('fall',2.35))return;
      recent.set('fall',now);
      const n=++crashes;
      // Keep the entire first collision take, even after the recovery ends.
      const key=impact?(n%4===0?'wipeout':n%3===0?'grunt':'crash'):(n%2?'miss':'wipeout');
      later(.29,key,key==='wipeout'?null:id,0,2.3);
      if(!impact&&now>1.2)call('strain',id);
      return;
    }
    if(land&&!s.fall&&s.bigAir&&ready('big',13)){
      // The short reaction sits between board contact and the PA bonus.
      if(free())call('land',id);
      later(1.61,'big',null,0,1.7);
      return;
    }
    if(pending){
      if(now>=pending.expire)pending=null;
      else{
        if(now>=pending.at&&(free()||pending.key==='crash')){
          const {key,who,pan,other}=pending;
          pending=null;call(key,who,pan,other);
        }
        return;
      }
    }
    if(now<10.8||s.progress>.979||!free())return;
    if(s.letters===6&&prev.letters!==6){call('tricky');return}
    if(s.specialWindow>0&&prev.window<=0&&ready('uber',27)){
      const key=boosts++%2?'maxed':'uber';
      recent.set('uber',now);call(key);return;
    }
    if(land&&!s.fall&&s.score>prev.score&&prev.air>.57&&ready('trick',4.5)){
      recent.set('trick',now);landings++;
      if(s.repeated&&ready('trickrepeat',35))call('trickrepeat');
      else if(s.letters>prev.letters)call('stoked',id);
      else if(s.combo>=2&&ready('combo',15)){
        recent.set('combo',now);call('combo'+Math.min(3,s.combo-1));
      }else if(showoff&&landings%3===1)call('land_trickattack');
      else if(landings%3===0)call('land',id);
      else if(landings%4===0)call('stuck');
      else call(trickName(s.message||''));
      return;
    }
    if(prev.grind>0&&s.grind<=0&&ready('rail',12)){
      call(++rides%2?'rail':'railBonus');return;
    }
    if(rival&&!rival.close&&s.progress<.952&&ready('pair',6.5)){
      recent.set('pair',now);
      const {rider:other,pan,contact,ahead}=rival;
      const overtaking=ahead?other:id,behind=ahead?id:other;
      const side=ahead?pan:0,answer=ahead?0:pan;
      const phase=turn++%5;
      if(contact){
        call(['bump','sorry','bump','bump','sorry'][phase],overtaking,side);
        later(.58,['hit','protest','grudge','hit','protest'][phase],behind,answer,4.2,'hit');
      }else{
        const boast=phase%2?'lead':'pass';
        const key=phase===2?'hey'+behind:phase===4?'challenge':boast;
        call(key,overtaking,side,boast);
        later(.85,phase%2?'respect':'passed',behind,answer,4.55);
      }
      return;
    }
    if(prev.rank&&rank&&rank<prev.rank&&rank<=3&&ready('rank',20)){
      recent.set('rank',now);call(rank!==1&&ready('move',45)?'move':'rank'+rank);return;
    }
    if(s.airtime>1.1&&prev.air<=1.1&&ready('air',12)){
      recent.set('air',now);
      if(s.release)call('risk',id);
      else if(++flights%3===0)call('big_air');
      else call('air',id);
      return;
    }
    if(tight&&now-tight>1.21&&ready('pack',24)&&ready('pair',6)){
      recent.set('pack',now);call(rival.close>1?'positioning':'close');return;
    }
    if(slow&&now-slow>3.2&&ready('slow',48)){call('slow');return}
    if(!s.onBranch&&s.grounded&&s.speed>21&&ready('big_jump',24)){
      const d=s.progress*4607;
      if(lips.some(lip=>prev.dist<lip-72&&d>=lip-72)){call('big_jump');return}
    }
    if(s.grounded&&s.guide&&!prev.guide&&ready('startshortcut',40))call('startshortcut');
  }
  return {update,reset};
}
