import {riders,modes,boards,outfits,showGoals,statsFor} from './roster.js?v=8';
import {ease,sample,length,clamp} from './motion.js?v=5';
import {boothTake} from './takes.js?v=10';
import {titleScreen} from './opening.js?v=5';

const $=id=>document.getElementById(id),intro=$('intro');
const wrap=(x,m)=>(x%m+m)%m;
const menu=['Continue','Outfit','Board','Rider Profile','Trick Book','User Name'];
const events=['Race','Showoff'];
const eddieOutfits=['Retro Thunder','Electric Jelly'];
const setupCalls=[null,'outfit','chooseBoard','profile','book'];
const venues=['Garibaldi','Snowdream'];
const options=[
  'Continue to venue selection.','Change rider outfit.','Change board and rider ratings.',
  'View your rider up close and rotate the model.','Learn the grabs, spins and signature tricks.','Change the name on your pass.'
];
const alphabet=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789').concat([' ','!','[',']','◀','End']);
const labels=['Edging','Speed','Stability','Tricks'];
const values=['left','right','up','down'];
const drawerPages=['name','setup','event'];
const curtainTime=length('visor');
function el(tag,text='',className=''){
  const node=document.createElement(tag);
  node.textContent=text;node.className=className;
  return node;
}
function playerName(){
  try{return localStorage.getItem('sx.player')?.slice(0,12)||'Player 1'}catch{return 'Player 1'}
}
function ratings(stats) {
  $('stats').replaceChildren(...stats.map((s,i)=>{
    const row=el('div'),bar=el('div'),fill=el('b');
    fill.style.width=s*5+'%';
    fill.style.setProperty('--cell',100/s+'%');
    bar.append(fill);row.append(el('span',labels[i]),bar,el('span',s+'/20'));
    return row;
  }));
}
// Keep selection separate from presentation. Skipping footage or dropping a
// frame cannot advance a choice, use up a button press, or miss a camera key.
export function createLobby({sound,reduced,enter,help,setMode,whenReady,ready,rosterReady}){
  let page='title',scene='mode',transition,cycle,queued=0,act;
  const takes=new Uint8Array(riders.length);
  let pending=null,portrait=0,angle=0,target=0;
  let mode=0,rider=0,kit=0,board=0,event=0,venue=0,option=0,letter=38;
  let player=playerName(),introTime=20,detail=0,present=0,zoom=0,custom='',announce=null;
  let beforeKit=0,beforeBoard=0,fromName=false,pointer=null;
  const title=titleScreen(()=>input('accept'));
  const handle=$('handle');
  const model={room:'mode',elapsed:15,position:0,kit:0,board:0,present:0,zoom:0,detail:0,release:0,custom:'',burst:0};
  const ui={start:$('start'),fast:$('fast'),black:$('blackout'),slide:intro.style};
  const outfitName=()=>!rider&&eddieOutfits[kit]||outfits[kit];
  function say(what,delay=0){
    announce=null;
    if(delay)announce={what,delay};
    else sound.say(what);
  }
  function current(){
    return {rider,board,kit,player,mode,event:mode===2?0:event,solo:mode===2||event===1,
      circuit:mode===1,showoff:mode!==2&&event===1};
  }
  function highlight(host,selected){
    for(const [i,b] of [...host.children].entries()){
      b.classList.toggle('selected',i===selected);
      b.setAttribute('aria-pressed',String(i===selected));
    }
  }
  function highlightList(index){
    if(transition||cycle)return;
    if(page==='event'){
      if(event!==index)say(index?'showoff':'race',.31);
      event=index;
    }
    else if(option!==index){
      option=index;
      // Only read a row the player lingers on. Moving on, opening the
      // row or leaving this panel cancels its pending announcement.
      const call=setupCalls[index];
      if(call)say(call,.34);
      else announce=null;
    }
    sound.fx('click',.44);
    highlight($('options'),index);description();
  }
  function description(){
    const r=riders[rider];
    let introText='',tag='',bar=false;
    switch(page){
      case 'mode':introText=modes[mode].description;break;
      case 'rider':case 'board':
        bar=true;tag=page==='board'?boards[board].style:r.style;break;
      case 'name':introText='Select END to save your name.';break;
      case 'prompt':introText='Continue to character setup.';break;
      case 'setup':introText=options[option];break;
      case 'outfit':introText='Choose an outfit for '+r.name+'.';break;
      case 'profile':tag=[r.style,outfitName(),boards[board].name].join('   /   ');introText=r.bio;break;
      case 'event':
        introText=event?(mode===1?'Hit the score target each round to advance.':'Build a big score with grabs, spins, flips and rails.'):
          (mode===1?'Finish in the top three to qualify for the next round.':'Beat five other riders to the finish line.');
        break;
      case 'venue':
        tag=venue?'Closed':'';
        introText=venue?'Only Garibaldi is open. Move left to return.':
          'Garibaldi opens with a steep drop. Take the high lines for big air or cut through the trees to shave seconds off your time.';
        break;
    }
    $('styleTag').textContent=tag;$('objective').textContent=introText;
    $('stats').hidden=!bar;
    if(bar)ratings(statsFor(r,board));
  }
  function update(){
    intro.hidden=page==='title';
    if(intro.hidden)return;
    const r=riders[rider];
    const list=drawerPages.includes(page);
    const who=player==='Player 1'?'Player1':player;
    const [step,name,size=0]=({
      mode:['Select Mode',modes[mode].name,modes.length],
      rider:[who+' Select Character',r.name,riders.length],
      name:['Enter Your Name',''],prompt:[who+' Setup Character','Continue'],
      setup:[who+' Setup Character',''],profile:['Rider Profile',r.name],
      outfit:['Customize Outfit',outfitName(),outfits.length],
      board:['Customize Board',boards[board].name,boards.length],
      event:['Select Event',''],venue:['Select Venue',venues[venue],venues.length]
    })[page];
    intro.dataset.list=String(list);intro.dataset.page=page;
    const caption=$('step');
    // A full player name can take the whole nameplate in portrait.
    const split=(page==='rider'||page==='setup'||page==='prompt')&&who.length>7;
    caption.classList.toggle('long',split);
    if(split)caption.replaceChildren(el('span',who),step.slice(who.length));
    else caption.textContent=step;
    $('choice').textContent=name;
    $('marks').replaceChildren();
    const closeup=page==='profile';
    $('left').hidden=$('right').hidden=!size&&!closeup;
    $('left').setAttribute('aria-label',closeup?'Turn rider left':'Previous choice');
    $('right').setAttribute('aria-label',closeup?'Turn rider right':'Next choice');
    if(closeup)$('marks').append(el('span','Drag to rotate'));
    $('drawer').hidden=!list;
    $('entry').hidden=page!=='name';
    const items=page==='setup'?menu:page==='event'?events:[];
    $('options').replaceChildren(...items.map((s,i)=>{
      const b=el('button',s);
      b.onpointerenter=e=>{if(e.pointerType==='mouse')highlightList(i)};
      b.onclick=()=>{highlightList(i);input('accept')};
      return b;
    }));
    if(list)highlight($('options'),page==='event'?event:option);
    if(page==='name'){
      handle.placeholder='PLAYER1';
      handle.value=player==='Player 1'?'':player;
      letter=alphabet.length-1;
      highlight($('letters'),letter);
    }
    $('notice').textContent='';
    ui.start.disabled=page==='venue'&&!!venue;
    $('label').textContent=ui.start.disabled?'Closed':
      page==='venue'?'Start':page==='name'?'End':page==='profile'?'Back':'Select';
    description();
  }
  function change(next){
    page=next;update();
    if(next==='rider'){sound.focus(rider);if(!act?.leaving)act=null}
    if(next==='event'||next==='venue')sound.previewGrid(current());
    if(['mode','rider','venue'].includes(page))scene=page;
  }
  function fade(a=0){
    ui.black.hidden=a<=.001;ui.black.style.opacity=String(a);
  }
  function slides(y=0){
    ui.slide.setProperty('--slide',String(y));
  }
  function idle(){
    transition=null;intro.classList.remove('sliding');
    ui.fast.hidden=true;slides();fade();
  }
  function animate(duration,draw,done,skip=false){
    document.activeElement?.blur();
    intro.classList.add('sliding');
    transition={duration,time:0,draw,done,skip};
    ui.fast.hidden=!skip||reduced;
    if(reduced)finish();else draw(0);
  }
  function finish(){
    if(!transition)return;
    const {duration,draw,done}=transition;
    draw(duration);idle();done?.();
  }
  function swap(next,call=null,under=null){
    announce=null;
    const delay=under?length('outfit')+.102:0;
    sound.fx('panel',.71);
    let moved=false;
    animate(curtainTime*2+delay,t=>{
      if(t>=curtainTime&&!moved){
        moved=true;change(next);
        if(call)say(call);
      }
      if(under)under(sample('outfit',t-curtainTime-.05));
      slides(t<curtainTime?sample('visor',t):1-sample('visor',t-curtainTime-delay));
    });
  }
  function start(){
    sound.unlock();
    if(!whenReady())return;
    sound.opening(true);
    setMode('menu');
    scene='mode';introTime=0;
    let moved=false;
    animate(3.723,t=>{
      introTime=t;
      title.draw(t);
      if(t>=3.23&&!moved){
        // Enter on the pickup before the mode prompt, even after a long title hold.
        moved=true;sound.start('mode');change('mode');say('modePick',reduced?0:.89);
      }
      slides(1-sample('visor',t-3.23));
    },null,true);
  }
  function flight(next){
    const arrival=next==='mode'?.36:next==='rider'?2.155:3.95;
    let moved=false;
    const call=next==='mode'?'modePick':next==='rider'?'chooseRider':next==='event'?'event':'venue';
    sound.fx('sweep',.94);sound.fx('visor',.77);
    animate(.577+arrival+curtainTime,t=>{
      if(t>=.577&&!moved){
        moved=true;scene=next==='event'?'venue':next;
        if(next==='rider')sound.start('menu',24.34);
        else if(next==='mode')sound.start('mode');
        else sound.start('event');
        if(next==='rider')present=zoom=detail=0;
        if(next==='event'||next==='venue')venue=0;
        change(next);if(next==='mode')introTime=4;
        say(call,next==='mode'?0:Math.max(.05,arrival-.421));
      }
      if(moved&&next!=='mode')introTime=t-.577;
      slides(t<.577?sample('visor',t):1-sample('visor',t-.577-arrival));
      fade(ease(t,.25,.561)*(1-ease(t,.59,.968)));
    },()=>{if(announce?.what===call){say(call)}},true);
  }
  function choose(){
    const take=takes[rider]++%4;
    const clip=boothTake(rider,2+take),span=clip?.duration??6.15;
    const speechAt=clip?.cue??1.43;
    act={rider,take,time:0,weight:1};
    say(speechAt>.5?riders[rider].id:null);sound.fx('confirm',.85);
    sound.anticipate('pick'+rider,rider);
    option=0;custom='';fromName=false;
    const next=mode===1?'name':'setup';
    let moved=false,boardSound=false,greeted=false;
    animate(span+curtainTime,t=>{
      act.time=t;
      if(!greeted&&t>=speechAt&&t<span){
        greeted=true;sound.say('pick'+rider,0,rider,null,take);
      }
      if(t>=span&&!moved){
        moved=true;change(next);
        const tail=sound.speech()?.remaining||0;
        if(next==='setup')say('setup',tail);
        else if(!tail)say(null);
      }
      zoom=sample('closeup',t*6.15/span-1.03);
      present=ease(t,span*.49,span*.86);
      if(t>span-.62&&!boardSound){boardSound=true;sound.fx('scratch',.48)}
      slides(t<span?sample('visor',t):1-sample('visor',t-span));
    },null,true);
  }
  function waitFor(ready,run,label){
    pending={ready,run};
    $('notice').textContent=label;
  }
  let keyTimer;
  function strike(k){
    const arrow=$(k<0?'left':'right');
    clearTimeout(keyTimer);
    $(k>0?'left':'right').classList.remove('strike');
    arrow.classList.add('strike');
    keyTimer=setTimeout(()=>arrow.classList.remove('strike'),155);
  }
  function move(k){
    if(cycle){queued=k;return}
    const type=page;
    if(!drawerPages.includes(type))strike(k);
    const from=type==='mode'?mode:type==='rider'?rider:type==='venue'?venue:0;
    if(type==='profile'){
      target+=k*Math.PI/4;
      sound.fx('turn',.43,k*.2);
      return;
    }
    if(type==='mode')mode=wrap(mode+k,modes.length);
    else if(type==='rider'){
      const next=wrap(rider+k,riders.length);
      if(!rosterReady(next))return waitFor(()=>rosterReady(next),()=>move(k),'Loading '+riders[next].name+'…');
      rider=next;kit=0;board=0;sound.focus(rider);
    }
    else if(type==='venue'){
      if(venue+k<0||venue+k>=venues.length){sound.fx('click',.36,0,.62);return}
      venue+=k;
    }else if(type==='outfit')kit=wrap(kit+k,outfits.length);
    else if(type==='board')board=wrap(board+k,boards.length);
    else if(type==='setup'||type==='event'){
      const eventList=type==='event';
      highlightList(wrap((eventList?event:option)+k,eventList?events.length:menu.length));
      return;
    }else return;
    update();
    sound.fx(type==='board'||type==='outfit'?'scratch':'turn',.62,k*.35);
    if(type==='mode'||type==='rider'||type==='venue'){
      cycle=reduced?null:{type,from,k,time:0};
      if(type==='rider')say(riders[rider].id,.27);
      if(type==='mode')say(modes[mode].call,.22);
      if(type==='venue')say(venue?'snowdream':'garibaldi',.41);
    }
  }
  function menuBack(){
    sound.fx('turn',.49,-.16,.79);say(null);
    if(page==='mode'){
      showTitle();
    }else if(page==='rider')flight('mode');
    else if(page==='outfit'||page==='board'){
      board=beforeBoard;kit=beforeKit;swap('setup',null,k=>{detail=1-k});
    }else if(page==='profile')returnFromProfile();
    else if(page==='prompt'||page==='name'&&fromName){
      swap('setup');
    }else if(page==='setup'||page==='name'){
      if(act)act.leaving=true;
      swap('rider',null,k=>{
        present=zoom=1-k;
        if(act)act.weight=1-k;
        if(k>=1)act=null;
      });
    }else if(page==='venue'&&mode!==2)swap('event','event');
    else if(page==='event'||page==='venue'){
      option=0;present=zoom=detail=0;flight('rider');
    }
  }
  function returnFromProfile(){
    pointer=null;
    target=angle-Math.atan2(Math.sin(angle),Math.cos(angle));
    swap('setup',null,k=>{portrait=1-k});
  }
  function confirm(){
    if(ui.start.disabled&&page==='venue'){sound.fx('click',.34,0,.6);return}
    sound.fx('select',.86);
    switch(page){
      case 'mode':
        if(!rosterReady())return waitFor(rosterReady,confirm,'Loading riders…');
        say(modes[mode].call);flight('rider');break;
      case 'rider':choose();break;
      case 'name':saveName();break;
      case 'profile':returnFromProfile();break;
      case 'prompt':swap('setup','setup');break;
      case 'setup':{
        if(option===0){flight(mode===2?'venue':'event')}
        else if(option===1||option===2){
          beforeKit=kit;beforeBoard=board;
          custom=option===1?'outfit':'board';
          swap(custom,option===1?'outfit':'chooseBoard',k=>{detail=k});
        }else if(option===3){
          target=angle=0;
          swap('profile','profile',k=>{portrait=k});
        }
        else if(option===4)help(true,rider);
        else {fromName=true;swap('name')}
        break;
      }
      case 'outfit':case 'board':say(null);swap('setup',null,k=>{detail=1-k});break;
      case 'event':venue=0;swap('venue','venue');break;
      case 'venue':
        if(!ready())return waitFor(ready,confirm,'Loading Garibaldi…');
        say('garibaldi');sound.fx('pyro');
        animate(1.19,t=>{
          model.burst=t;slides(sample('visor',t));fade(ease(t,.702,1.028));
        },()=>{intro.hidden=true;model.burst=0;enter(current())});
        break;
    }
  }
  function saveName(){
    player=handle.value.trim().slice(0,12)||'Player 1';
    try{localStorage.setItem('sx.player',player)}catch{}
    option=0;swap(fromName?'setup':'prompt');
  }
  function typeLetter(i){
    if(transition)return;
    const l=alphabet[i];letter=i;highlight($('letters'),letter);
    if(l==='End')saveName();
    else if(l==='◀')handle.value=handle.value.slice(0,-1);
    else if(handle.value.length<handle.maxLength)handle.value+=l;
    sound.fx('click',.52);
  }
  $('letters').replaceChildren(...alphabet.map((l,i)=>{
    const b=el('button',l===' '?'–':l);
    if(l==='◀'||l===' ')b.setAttribute('aria-label',l===' '?'Space':'Backspace');
    b.onclick=()=>typeLetter(i);
    return b;
  }));
  handle.onfocus=()=>handle.select();
  function showTitle(){
    $('prompt').innerHTML='Press <b>START</b> button';
    idle();cycle=null;queued=0;mode=0;page='title';event=0;kit=board=rider=0;
    zoom=present=detail=0;model.burst=0;
    announce=null;sound.reset();intro.hidden=true;title.draw(-1);setMode('title');
  }
  function returnToRider(){
    idle();cycle=null;queued=0;present=zoom=detail=0;introTime=15;model.burst=0;
    setMode('menu');sound.reset();sound.start('menu');change('rider');
  }
  function input(key){
    if(pending){
      if(key==='accept'||key==='start')return;
      pending=null;$('notice').textContent='';
    }
    if(transition){
      if((key==='accept'||key==='start'||key==='back')&&transition.skip)finish();
      return;
    }
    if(page==='title'){if(key==='accept'||key==='start')start();return}
    if(key==='back'){cycle=null;queued=0;menuBack();return}
    if(key==='help'){help();return}
    if(key==='start'||key==='accept'){
      cycle=null;queued=0;
      if(page==='name'&&key==='accept'&&document.activeElement!==handle)typeLetter(letter);
      else confirm();
    }else if(values.includes(key)){
      const direction=key==='left'||key==='up'?-1:1;
      if(page==='name'){
        const cols=getComputedStyle($('letters')).gridTemplateColumns.split(' ').length;
        letter=wrap(letter+direction*(['up','down'].includes(key)?cols:1),alphabet.length);
        highlight($('letters'),letter);sound.fx('click',.47);
      }else move(direction);
    }
  }
  $('left').onclick=()=>input('left');$('right').onclick=()=>input('right');
  $('back').onclick=()=>input('back');ui.start.onclick=()=>input('start');
  $('help').onclick=()=>help();ui.fast.onclick=finish;
  // After a mouse click on an arrow, Enter should select the new rider.
  // Keep native focus when the button was reached with Tab.
  intro.addEventListener('click',e=>{
    if(e.detail>0)e.target.closest('button')?.blur();
  });
  intro.onpointerdown=e=>{
    if(e.target.closest('button,input')||!e.isPrimary)return;
    pointer={x:e.clientX,y:e.clientY,id:e.pointerId,angle};
    if(page==='profile'&&!transition)intro.setPointerCapture(e.pointerId);
  };
  intro.onpointermove=e=>{
    if(page!=='profile'||transition||pointer?.id!==e.pointerId)return;
    angle=target=pointer.angle+(e.clientX-pointer.x)*Math.PI*2/Math.min(innerWidth,800);
  };
  intro.onpointercancel=()=>{pointer=null};
  intro.onpointerup=e=>{
    if(pointer?.id!==e.pointerId)return;
    const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
    pointer=null;
    if(page==='profile')return;
    if(Math.max(Math.abs(dx),Math.abs(dy))>27){
      if(Math.abs(dx)>Math.abs(dy))input(dx>0?'left':'right');
      else input(dy>0?'up':'down');
    }else if(!drawerPages.includes(page)&&e.target===intro){
      input(e.clientX<innerWidth*.225?'left':e.clientX>innerWidth*.775?'right':'accept');
    }
  };
  function step(dt){
    if(pending?.ready()){
      const next=pending.run;
      pending=null;$('notice').textContent='';
      next();
    }
    if(announce&&(announce.delay-=dt)<=0)say(announce.what);
    if(cycle){
      cycle.time+=dt;
      if(cycle.time>=length(cycle.type)){
        cycle=null;
        if(queued){const dir=queued;queued=0;move(dir)}
      }
    }
    if(act&&page!=='rider'&&!reduced)act.time+=dt;
    if(transition){
      transition.time+=dt;
      if(transition.time>=transition.duration)finish();
      else transition.draw(transition.time);
    }
    let position=scene==='mode'?mode:scene==='rider'?rider:venue;
    if(cycle)position=cycle.from+cycle.k*sample(cycle.type,cycle.time);
    if(portrait)angle=reduced?target:angle+(target-angle)*(1-Math.exp(-13*dt));
    return Object.assign(model,{position,room:scene,elapsed:introTime,kit,board,zoom,present,detail,custom,
      act,portrait,speech:sound.speech(),angle:Math.atan2(Math.sin(angle),Math.cos(angle))});
  }
  title.draw(-1);
  return {input,step,returnToRider,get page(){return page},get busy(){return !!(cycle||transition)}};
}
