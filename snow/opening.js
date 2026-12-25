import {sample} from './motion.js?v=5';
const el=document.getElementById('opening');
const left=el.firstElementChild,right=left.cloneNode(true);
right.classList.add('right');
right.setAttribute('aria-hidden','true');
right.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));
el.prepend(right);

export function titleScreen(action) {
  const play=document.getElementById('play');
  play.onclick=()=>action('play');
  function draw(seconds=-1){
    el.hidden=seconds>.85;
    if(el.hidden)return;
    const gap=sample('title',seconds-.052);
    el.classList.toggle('split',seconds>=0);
    left.style.transform='translate3d('+(-54*gap)+'%,0,0)';
    right.style.transform='translate3d('+(48.5*gap)+'%,0,0)';
    el.inert=seconds>=0;
  }
  function input(key){
    if(key==='accept'||key==='start')play.click();
  }
  return {input,draw};
}
