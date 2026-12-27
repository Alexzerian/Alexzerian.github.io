import {play} from './70b/play.js';

const $ = id => document.getElementById(id);
const lobby = $('lobby'), session = $('session'), guide = $('guide');
const course = $('course'), open = $('open'), remake = $('remake'), input = $('disc');
const hint = $('hint'), problem = $('problem'), drop = $('drop');
const choices = [course, open, remake];
let current = course;
function select(item) {
  current = item;
  for (const choice of choices) {
    if (choice === current) choice.setAttribute('aria-current', 'true');
    else choice.removeAttribute('aria-current');
  }
  hint.textContent = current === remake ? 'Garibaldi · No disc needed' :
    open.disabled ? 'Preparing player…' :
    current === course ? 'Garibaldi · 445 MB first download' : 'US ISO · Stays on this device';
}
function notice(message) {
  problem.textContent = message;
  problem.hidden = !message;
}
function exit(message) {
  lobby.hidden = false;
  session.hidden = true;
  notice(message);
  current.focus({preventScroll:true});
}
function begin(file) {
  if (file === undefined || open.disabled || lobby.hidden || guide.open) return;
  if (file && file.size !== 2902425600) {
    notice('Choose an unmodified US SSX Tricky PS2 ISO (SLUS-20326).');
    return;
  }
  select(file ? open : course);
  notice('');
  lobby.hidden = true;
  session.hidden = false;
  try {
    play(file, exit);
  } catch {
    exit('Chrome could not start the player. Reload the page and try again.');
  }
}
$('help').onclick = () => guide.showModal();
course.onclick = () => begin(null);
open.onclick = () => input.click();
input.onchange = () => {
  const file = input.files[0];
  input.value = '';
  begin(file);
};
for (const item of choices) {
  item.onpointerenter = item.onfocus = () => select(item);
}
select(course);

document.addEventListener('keydown', e => {
  if (lobby.hidden || guide.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (['ArrowUp','ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const available = choices.filter(item => !item.disabled);
    const direction = e.key === 'ArrowUp' ? -1 : 1;
    available[(available.indexOf(current) + direction + available.length) % available.length].focus();
  } else if (e.key === 'Enter' && e.target === document.body && !e.repeat) {
    e.preventDefault();
    current.click();
  } else if (e.key === 'Escape') {
    notice('');
  }
});
window.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  drop.hidden = open.disabled || lobby.hidden || guide.open;
  e.dataTransfer.dropEffect = drop.hidden ? 'none' : 'copy';
});
window.addEventListener('dragleave', e => {if (!e.relatedTarget) drop.hidden = true});
window.addEventListener('drop', e => {
  e.preventDefault();
  drop.hidden = true;
  begin(e.dataTransfer.files[0]);
});

// A new service worker cannot isolate an already loaded document. Navigate
// once after activation. Keep a guard on this history entry even if storage
// is disabled so a blocked worker never causes a reload loop.
async function prepare() {
  if (!isSecureContext || !('serviceWorker' in navigator) ||
      !window.DecompressionStream || !window.WebAssembly?.compileStreaming) {
    throw Error('Open this page in Chrome over HTTPS to use the PS2 player.');
  }
  const url = new URL(location.href);
  const attempted = url.searchParams.has('threads');
  if (attempted) {
    url.searchParams.delete('threads');
    history.replaceState(null, '', url);
  }
  if (crossOriginIsolated && window.SharedArrayBuffer) {
    course.disabled = open.disabled = false;
    select(current);
    navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(()=>{});
    return;
  }
  if (attempted) {
    throw Error('Enable site data for Snowboarding and reload Chrome to use the PS2 player.');
  }
  await navigator.serviceWorker.register('./isolate.js', {updateViaCache: 'none'});
  await navigator.serviceWorker.ready;
  if (lobby.hidden) return;
  url.searchParams.set('threads','1');
  location.replace(url);
}
prepare().catch(e => {
  select(remake);
  notice(e.message.startsWith('Open this') || e.message.startsWith('Enable site') ?
    e.message : 'Chrome needs permission to run a service worker. Allow site data and reload to use the PS2 player.');
});
