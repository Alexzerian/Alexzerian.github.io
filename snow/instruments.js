// The markers come from the same six race states that decide the result.
// Reuse the nodes, and only touch the text or classes that actually change.
const $=id=>document.getElementById(id);
function label(el,value){
  if(el.textContent!==value)el.textContent=value;
}
export function instruments(sound,formatTime,formatScore){
  const p=$('place'),speed=$('speed'),pts=$('score'),t=$('time'),suffix=$('suffix');
  const letters=[...$('word').children],special=$('window'),hot=$('hot'),word=$('word');
  const track=$('distance'),dots=$('fieldDots'),percent=$('percent'),cursor=$('cursor');
  const meter=$('charge'),energy=meter.closest('.energy');
  const jump=$('airScore'),name=$('trick'),callout=$('callout');
  const badges=['','st','nd','rd','th','th','th'];
  let markers=[],last=0,armed=false,launched=false;
  function reset(race,goal){
    last=0;armed=false;launched=false;
    markers=race.ids.map(()=>document.createElement('i'));
    dots.replaceChildren(...markers);
    p.parentElement.hidden=!markers.length;
    label($('target'),goal?'Goal '+formatScore(goal):'');
    label(name,'');label(jump,'');
    letters.forEach(el=>el.classList.remove('won'));
  }
  function draw(s,rank,race){
    if(rank){
      label(p,String(rank));label(suffix,badges[rank]);
      p.parentElement.classList.toggle('first',rank===1);
      markers.forEach((el,i)=>el.style.bottom=race.progress(i)*100+'%');
    }
    label(pts,formatScore(s.score));
    label(speed,String(Math.round(s.speed*2.236936)));
    speed.parentElement.classList.toggle('boost',!!s.boost);
    label(t,formatTime(s.time));label(percent,Math.floor(s.progress*100)+'%');
    cursor.style.bottom=s.progress*100+'%';
    track.style.transform='scaleY('+s.progress+')';
    meter.style.transform='scaleY('+s.charge+')';
    energy.classList.toggle('active',s.boost);
    const ready=s.specialWindow>0;
    if(ready&&!armed)sound.fx('power',.74,0,1.08);
    if(s.release&&!launched)sound.fx('sweep',.73,0,1.07);
    launched=s.release>0;
    armed=ready;
    hot.classList.toggle('lit',ready);
    word.classList.toggle('armed',ready);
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
    label(jump,s.airScore?'+'+formatScore(s.airScore):'');
    label(name,message);
  }
  return {draw,reset};
}
