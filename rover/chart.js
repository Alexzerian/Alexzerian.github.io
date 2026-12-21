import { bed, tracks, randomSource, routeDistance, softness } from './crossing.js';

// North-up survey drawn from the playable height field and actual tree positions.
// Cache the relief and move a window over it as the vehicle travels.
export function createChart(view, forest, rocks) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  const s = canvas.width / 360;
  const px = v => (v+180)*s;
  const colors = ['#ffd173','#ed8d5c','#d5e7b6'];
  function draw() {
    const rand = randomSource(93654);
    const n = canvas.width, data = ctx.createImageData(n,n);
    const tint = [130,73,37];
    for (let y=0;y<n;y++) for(let i=0;i<n;i++) {
      const x=i/s-180, z=y/s-180;
      const h=bed(x,z), k=(n*y+i)*4;
      const shade = Math.min(1.35,Math.max(.48,1 + .45*(bed(x+1,z+1)-h))) + (rand()-.5)*.063;
      const line = h > 1 && h%2 < .11 ? .78 : 1;
      const f = Math.min(1,Math.max(0,-h));
      const upland = Math.min(1,Math.max(0,h*.28));
      const base = h<0 ? [75-50*f,150-80*f,154-65*f] :
        [199-82*upland,181-48*upland,134-39*upland];
      const clay = h > 0 ? Math.min(1,Math.max(0,(softness(x,z)-.31)*2.3)) : 0;
      for(let j=0;j<3;j++) data.data[k+j]=(base[j]+(tint[j]-base[j])*clay)*line*shade;
      data.data[k+3]=255;
    }
    ctx.putImageData(data,0,0);
    ctx.fillStyle = 'rgba(26,54,40,.45)';
    for(const {x,z,r} of forest.trunks){
      ctx.beginPath();ctx.arc(px(x),px(z),s*(1.1+4*r),0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle = '#5c5444';
    for(const {x,z,r} of rocks){
      if (routeDistance(x,z)>3) ctx.fillRect(px(x)-s*r,px(z)-s*r,s*2*r,s*2*r);
    }
    ctx.lineWidth=1;ctx.strokeStyle='rgba(249,241,201,.23)';
    ctx.beginPath();
    for(let i=1;i<8;i++) {
      ctx.moveTo(n*i/8,0);ctx.lineTo(n*i/8,n);
      ctx.moveTo(0,n*i/8);ctx.lineTo(n,n*i/8);
    }
    ctx.stroke();
    ctx.lineJoin='round';ctx.lineCap='round';
    for(const i of [3,4,2,1,0]){
      ctx.beginPath();
      for (const [x,z] of tracks[i]) ctx.lineTo(px(x),px(z));
      ctx.lineWidth=i<3?9:6;
      ctx.strokeStyle='rgba(35,37,29,.71)';ctx.stroke();
      ctx.lineWidth=i<3?5.8:3.7;
      ctx.strokeStyle=colors[i]||'#d4c69c';ctx.stroke();
    }
    function label(x,z,text,fg='#fff3cd',size=28){
      ctx.font='bold '+size+'px "Segoe UI",sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='rgba(18,31,28,.87)';
      const w=ctx.measureText(text).width+26;
      ctx.fillRect(px(x)-w/2,px(z)-size*.82,w,size*1.64);
      ctx.fillStyle=fg;ctx.fillText(text,px(x),px(z)-1);
    }
    label(-18,-96,'NORTH MILL');
    label(-26,99,'SOUTH YARD');
    label(0,51,'MUD','#ffbe83',22);
    label(68,-92,'EAST CAMP','#f6efd6',24);

  }
  draw();
  const g = view.getContext('2d'), n = view.width;
  const spread = g.createRadialGradient(0,0,10,0,0,147);
  spread.addColorStop(0,'rgba(255,255,241,.85)');
  spread.addColorStop(.74,'rgba(245,255,251,.31)');
  spread.addColorStop(1,'rgba(245,255,251,.04)');
  let last = '';
  return function drawPosition(state, dir, overview) {
    const {x,z} = state.pos;
    const yaw = Math.atan2(dir.z,dir.x);
    const pose = [x.toFixed(2),z.toFixed(2),state.yaw.toFixed(3),yaw.toFixed(3),overview].join('/');
    if (pose === last) return;
    last = pose;
    const width = overview ? 360 : 196;
    const clamp = v => Math.min(180-width, Math.max(-180,v-width/2));
    const left = clamp(x), top = clamp(z);
    g.drawImage(canvas,px(left),px(top),width*s,width*s,0,0,n,n);
    g.save();
    g.translate((x-left)*n/width,(z-top)*n/width);
    // World X goes right and world Z goes down. Vehicle yaw uses the
    // opposite sign, whereas the camera comes straight from its view vector.
    g.save();g.rotate(yaw);
    g.beginPath();g.moveTo(0,0);g.arc(0,0,147,-.48,.48);g.closePath();
    g.fillStyle=spread;g.fill();
    g.strokeStyle='rgba(255,255,253,.62)';g.lineWidth=2.8;g.stroke();
    g.beginPath();g.moveTo(0,0);g.lineTo(126,0);g.lineWidth=4;
    g.strokeStyle='#f5fcfc';g.stroke();
    g.restore();
    g.rotate(-state.yaw);
    g.beginPath();g.arc(0,0,30,0,Math.PI*2);
    g.fillStyle='rgba(8,24,27,.87)';g.fill();
    g.beginPath();g.moveTo(24,0);g.lineTo(-16,16);g.lineTo(-9,0);g.lineTo(-16,-16);g.closePath();
    g.fillStyle='#ff7321';g.fill();g.lineWidth=4;g.strokeStyle='#fff9ea';g.stroke();g.restore();
  };
}
