import {riders,modes,boards} from './roster.js?v=7';

const $=id=>document.getElementById(id);
const modeName=sel=>modes[sel.mode].name;
const pilot=player=>player==='Player 1'?'PLAYER1':player.toUpperCase();
function node(tag,text){
  const el=document.createElement(tag);el.textContent=text;return el;
}

// The ten positions belong to one continuous flip. Each cell uses a
// different pose from the game rig, in a single shared silhouette strip.
const flips=Array.from({length:10},(_,i)=>{
  const el=node('i','');
  el.style.setProperty('--frame',100*i/9+'%');
  return el;
});
$('pulse').replaceChildren(...flips);
let lit=-1;
export function loading(fraction){
  const frames=Math.min(10,Math.floor(fraction*11));
  if(lit===frames)return;
  lit=frames;
  flips.forEach((el,i)=>el.classList.toggle('lit',i<lit));
}

export function prepareEvent({selection,track,race,heat,round,event,medal,goal,score,reduced}){
  const {player,rider,board,circuit,showoff,solo}=selection;
  const r=riders[rider],mode=modeName(selection);
  $('type').textContent=mode.replace(' ','\n');
  const tag=$('raceTag');
  tag.lastElementChild.textContent=event.toLowerCase();
  tag.dataset.event=event;
  const art=$('passArt');
  art.style.setProperty('--portrait-x',(rider%4)*100/3+'%');
  art.style.setProperty('--portrait-y',Math.floor(rider/4)*50+'%');
  art.style.setProperty('--tint','#'+r.accent.toString(16).padStart(6,'0'));
  art.lastElementChild.textContent=r.name.toLowerCase();
  let best=0;
  try{best=Number(localStorage.getItem('sx.'+(circuit?'circuit.':'single.')+event+'.'+heat))}catch{}
  const drop=track.path[0].y-track.path.at(-1).y;
  const values=[
    solo&&!showoff?['mode',mode]:['current medal',medal(best)||'None'],
    ['location','Canada'],['vertical drop',Math.round(drop)+' m'],['course length',Math.round(track.length)+' m'],
    ['rider',r.name],['board',boards[board].name],['style',r.style],
    showoff?['score target',score(goal)]:circuit?['round',round]:['player',pilot(player)]
  ];
  $('passStats').replaceChildren(...values.map(([k,v],i)=>{
    const d=node('div','');d.append(node('span',k),node('span',v));
    d.style.animationDelay=(reduced?0:i*.094)+'s';
    return d;
  }));
  const label=circuit?['Quarter Final','Semi Final','Final'][heat]:'';
  $('heat').textContent=[mode,mode!==event?event:'',label].filter(Boolean).join(' ');
  const field=$('field');
  field.replaceChildren();
  if(solo){
    field.append(node('b','rider'),node('b',showoff?'score target':'style'),
      node('span',r.name),node('em',showoff?score(goal):r.style),
      node('b','board'),node('b','type'),node('span',boards[board].name),node('em',boards[board].style));
  }else{
    field.append(node('b','riders'),node('b','aggression'),node('small','vs. '+pilot(player)));
    for(const [i,id] of race.ids.entries()){
      const pace=race.aggression(i);
      field.append(node('span',riders[id].name),node('em',pace>.73?'Aggressive':pace<.3?'Relaxed':'Neutral'));
    }
  }
  $('mission').textContent=showoff?'Link tricks and grinds for '+score(goal)+' points'+(circuit&&heat<2?' to qualify.':'.'):
    solo?'Ride at your own pace. Look for the split arrows to find the alternate lines.':
    circuit&&heat<2?'Place in the top three to advance to the '+(heat?'final.':'semi finals.'):
      'Race against five other riders. Cross the finish line first to win gold.';
  loading(0);
}

let staged='';
export function showGrid(stage){
  if(staged===stage)return;
  staged=stage;
  $('prelude').dataset.phase=stage;
  $('eventCard').hidden=stage!=='field';
  $('skip').hidden=stage==='count';
  $('skip').lastElementChild.textContent=stage==='field'?'continue':'skip';
  $('hud').hidden=stage!=='count';
}
