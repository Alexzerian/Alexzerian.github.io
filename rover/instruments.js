const dial = document.getElementById('instruments');
const options = document.querySelectorAll('[data-dash]');
const needle = document.getElementById('needle');
const ticks = document.getElementById('ticks');
const gauge = document.querySelector('#gauge div');
const key = 'driving.dashboard';

function select(style) {
  dial.dataset.style = style;
  for (const button of options) button.setAttribute('aria-pressed', button.dataset.dash === style);
}

let preferred;
try { preferred = localStorage.getItem(key); } catch {}
select(Array.from(options).some(button => button.dataset.dash === preferred) ? preferred : 'analog');
for (const button of options) button.addEventListener('click', () => {
  select(button.dataset.dash);
  try { localStorage.setItem(key, button.dataset.dash); } catch {}
});

// Label the actual scale for this vehicle. Build the SVG once per dial change.
function markScale(limit) {
  const step = limit <= 40 ? 5 : 10;
  const divisions = limit / step * 5;
  const parts = [];
  for (let i = 0; i <= divisions; i++) {
    const deg = -122 + i / divisions * 244;
    const major = i % 5 === 0;
    const ink = i >= divisions - 5 ? '#ff9451' : major ? '#fff9df' : '#b6c4b9';
    parts.push('<path transform="rotate('+deg+')" d="M0 -80V-'+(major ? 70 : 75)+'" stroke="'+ink+'" stroke-width="'+(major ? 2.5 : 1.25)+'"/>');
    if (major) {
      const rad = deg * Math.PI / 180;
      parts.push('<text x="'+60*Math.sin(rad)+'" y="'+(-60*Math.cos(rad)+4)+'" fill="'+ink+'">'+i/5*step+'</text>');
    }
  }
  ticks.innerHTML = parts.join('');
}

let scale = 0, lastAngle = null;
export function speedGauge(kph, maxKph) {
  const limit = 10 * Math.ceil(maxKph / 10);
  if (scale !== limit) {
    scale = limit;
    markScale(scale);
  }
  const angle = Math.min(244, Math.round(kph / scale * 244));
  if (angle === lastAngle) return;
  lastAngle = angle;
  needle.setAttribute('transform', 'rotate(' + (angle-122) + ')');
  gauge.style.transform = 'scaleX(' + angle/244 + ')';
}
