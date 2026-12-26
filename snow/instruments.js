// The player stays in the middle of the race rail. Red flags show the
// signed separation from the other five riders, including on side routes.
const $=id=>document.getElementById(id);
function label(el,value){
  if(el.textContent!==value)el.textContent=value;
}
export function instruments(sound,formatTime,formatScore){
  const p=$('place'),speed=$('speed'),pts=$('score'),t=$('time'),suffix=$('suffix');
  const letters=[...$('word').children],special=$('window'),hot=$('hot'),word=$('word');
  const track=$('distance'),dots=$('fieldDots'),percent=$('percent'),cursor=$('cursor');
  const meter=$('charge'),energy=meter.closest('.energy');
  const jump=$('airScore'),name=$('trick'),callout=$('callout'),award=$('award');
  const badges=['','st','nd','rd','th','th','th'];
  const rings=Array.from({length:15},(_,i)=>{
    const ring=document.createElement('i');
    ring.style.bottom=(100*i/14)+'%';
    return ring;
  });
  meter.replaceChildren(...rings);
  let markers=[],last=0,armed=false,launched=false,previousScore=0,showUntil=0;
  let banked=-1,preview=-1,amount=-1;
  function charge(value,possible){
    const next=Math.floor(100*value);
    if(next!==amount){
      meter.parentElement.setAttribute('aria-valuenow',String(next));
      amount=next;
    }
    const gold=Math.round(value*rings.length);
    const silver=Math.min(rings.length,Math.round((value+possible)*rings.length));
    if(gold===banked&&silver===preview)return;
    rings.forEach((el,i)=>{
      el.className=i<gold?'bank':i<silver?'pending':'';
    });
    banked=gold;preview=silver;
  }
  function reset(race,goal){
    last=previousScore=showUntil=0;armed=launched=false;
    markers=race.ids.map(()=>document.createElement('i'));
    dots.replaceChildren(...markers);
    p.parentElement.hidden=!markers.length;
    cursor.hidden=!markers.length;
    label($('target'),goal?'goal '+formatScore(goal):'');
    label(p,'1');label(suffix,'st');label(speed,'0');label(t,'0:00.00');
    label(pts,'0');label(percent,'0%');label(name,'');label(jump,'');label(special,'');label(award,'');
    track.style.transform='scaleY(0)';
    p.parentElement.classList.add('first');
    pts.parentElement.classList.remove('earned','long');
    speed.parentElement.classList.remove('boost','hundreds');
    letters.forEach(el=>el.classList.remove('won'));
    hot.classList.remove('lit');word.classList.remove('armed');
    energy.classList.remove('active');
    charge(0,0);
  }
  function draw(s,rank,race){
    if(rank){
      label(p,String(rank));label(suffix,badges[rank]);
      p.parentElement.classList.toggle('first',rank===1);
      markers.forEach((el,i)=>{
        // Keep distant opponents on the scale without losing close passes.
        const delta=race.progress(i)-s.progress;
        el.style.bottom=(50+48*Math.tanh(delta*14)).toFixed(2)+'%';
      });
    }
    if(s.score!==previousScore){
      previousScore=s.score;showUntil=s.time+(s.bigAir?1.78:.84);
      label(pts,String(s.score));
      pts.parentElement.classList.toggle('long',s.score>=100000);
      label(award,s.bigAir?'Big Air Bonus\n+'+s.bigAir:'');
    }
    pts.parentElement.classList.toggle('earned',s.time<showUntil);
    if(s.time>=showUntil&&award.textContent)label(award,'');
    const mph=Math.round(s.speed*2.236936);
    label(speed,String(mph));
    speed.parentElement.classList.toggle('hundreds',mph>=100);
    speed.parentElement.classList.toggle('boost',!!s.boost);
    label(t,formatTime(s.time));label(percent,Math.floor(s.progress*100)+'%');
    track.style.transform='scaleY('+s.progress.toFixed(4)+')';
    charge(s.charge,s.trickCharge);
    energy.classList.toggle('active',s.boost);
    const ready=s.specialWindow>0;
    if(ready&&!armed)sound.fx('power',.74,0,1.08);
    if(s.release&&!launched)sound.fx('sweep',.73,0,1.07);
    launched=s.release>0;
    armed=ready;
    hot.classList.toggle('lit',ready);
    word.classList.toggle('armed',ready);
    special.classList.toggle('unlimited',s.letters===6);
    label(special,ready?(s.letters===6?'∞':String(Math.ceil(s.specialWindow))):'');
    if(s.letters!==last){
      letters.forEach((el,i)=>el.classList.toggle('won',i<s.letters));
      sound.fx('power',.82,0,.94+s.letters*.075);
      if(s.letters===6){sound.fx('pyro');sound.crowd(.84)}
      last=s.letters;
    }
    const hint=ready&&s.letters===0&&!s.release?'Grab + Boost in the air':'';
    const message=s.time<.89?'GO!':s.preview||(s.messageTime?s.message+(s.combo>1?'  ×'+s.combo:''):s.guide||hint);
    callout.classList.toggle('launch',s.time<.89);
    callout.classList.toggle('miss',s.fall>0);
    callout.classList.toggle('signature',launched||!!s.specials&&s.messageTime>0&&s.message.startsWith(s.signature));
    const readout=s.airScore||(s.messageTime&&s.banked);
    const tone=readout>4000?'amber':readout>=2000?'gold':'ice';
    if(jump.dataset.tone!==tone)jump.dataset.tone=tone;
    label(jump,readout?String(readout):'');
    label(name,message);
  }
  return {draw,reset};
}
