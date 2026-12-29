import { bed, depots, randomSource, routeDistance, softness, HALF, NORTH, SPAN } from './crossing.js';

// North-up survey drawn from the playable height field and actual tree positions.
// Cache the relief and move a window over it as the vehicle travels.
export function createChart(view, forest, rocks, fleet) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  const s = canvas.width / SPAN;
  const px = x => (x+HALF)*s, pz = z => (z-NORTH)*s;
  function draw() {
    const rand = randomSource(93654);
    const n = canvas.width, data = ctx.createImageData(n,n);
    const tint = [130,73,37];
    for (let y=0;y<n;y++) for(let i=0;i<n;i++) {
      const x=i/s-HALF, z=y/s+NORTH;
      const h=bed(x,z), k=(n*y+i)*4;
      const shade = Math.min(1.35,Math.max(.48,1 + .45*(bed(x+1,z+1)-h))) + (rand()-.5)*.063;
      const line = h > 1 && h%2 < .11 ? .78 : 1;
      const f = Math.min(1.25,Math.max(0,-h*.72));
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
      ctx.beginPath();ctx.arc(px(x),pz(z),s*(1.1+4*r),0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle = '#5c5444';
    for(const {x,z,r} of rocks){
      if (routeDistance(x,z)>3) ctx.fillRect(px(x)-s*r,pz(z)-s*r,s*2*r,s*2*r);
    }
    ctx.lineWidth=1;ctx.strokeStyle='rgba(249,241,201,.23)';
    ctx.beginPath();
    for(let i=1;i<8;i++) {
      ctx.moveTo(n*i/8,0);ctx.lineTo(n*i/8,n);
      ctx.moveTo(0,n*i/8);ctx.lineTo(n,n*i/8);
    }
    ctx.stroke();
    function label(x,z,text,fg='#fff3cd',size=28){
      ctx.font='bold '+size+'px "Segoe UI",sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='rgba(18,31,28,.87)';
      const w=ctx.measureText(text).width+26;
      const cx=Math.max(w/2+4,Math.min(n-w/2-4,px(x)));
      ctx.fillRect(cx-w/2,pz(z)-size*.82,w,size*1.64);
      ctx.fillStyle=fg;ctx.fillText(text,cx,pz(z)-1);
    }
    for (const {x,z,name} of Object.values(depots)) {
      ctx.fillStyle='#192920';
      ctx.beginPath();ctx.arc(px(x),pz(z),9,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#ffb75f';
      ctx.beginPath();ctx.arc(px(x),pz(z),5,0,Math.PI*2);ctx.fill();
      label(x,z-17,name.toUpperCase(),'#fff3cd',name.length>12?23:25);
    }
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
    let pose = [x.toFixed(2),z.toFixed(2),state.yaw.toFixed(3),yaw.toFixed(3),overview].join('/');
    // The rescuer can be stationary while the other vehicle is moving.
    for (const {truck} of fleet.values()) {
      const p = truck.state.pos;
      pose += '/' + Math.round(p.x*4) + ',' + Math.round(p.z*4);
    }
    if (pose === last) return;
    last = pose;
    const width = overview ? SPAN : 196;
    const clamp = (v,origin) => Math.min(origin+SPAN-width, Math.max(origin,v-width/2));
    const left = clamp(x,-HALF), top = clamp(z,NORTH);
    g.drawImage(canvas,px(left),pz(top),width*s,width*s,0,0,n,n);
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
    // Leave East Camp's parking lot clear. Match the diamond over the
    // camera's winch target so a driver can find a truck left in the field.
    for (const {truck, name} of fleet.values()) {
      const p = truck.state.pos, camp = depots.oil;
      if (truck.state === state || Math.hypot(p.x-camp.x,p.z-camp.z) < camp.radius) continue;
      const dx = (p.x-x)*n/width, dz = (p.z-z)*n/width;
      g.save();
      g.translate(dx,dz);
      const r = overview ? 9 : 15;
      g.beginPath();
      g.moveTo(0,-r);g.lineTo(r,0);g.lineTo(0,r);g.lineTo(-r,0);g.closePath();
      g.lineWidth = 4; g.strokeStyle = '#172523'; g.stroke();
      g.fillStyle = '#ffcc70'; g.fill();
      if (overview) {
        g.font = '700 16px "Segoe UI",sans-serif';
        g.textBaseline = 'middle';
        g.textAlign = p.x>HALF-68 || (dx<0 && p.x>68-HALF) ? 'right' : 'left';
        const offset = g.textAlign==='right' ? -13 : 13;
        g.lineJoin = 'round';
        g.strokeText(name,offset,0);
        g.fillStyle = '#fff2cf';
        g.fillText(name,offset,0);
      }
      g.restore();
    }
    if(overview) g.scale(.58,.58);
    else g.scale(.81,.81);
    g.rotate(-state.yaw);
    g.beginPath();g.arc(0,0,30,0,Math.PI*2);
    g.fillStyle='rgba(8,24,27,.87)';g.fill();
    g.beginPath();g.moveTo(24,0);g.lineTo(-16,16);g.lineTo(-9,0);g.lineTo(-16,-16);g.closePath();
    g.fillStyle='#ff7321';g.fill();g.lineWidth=4;g.strokeStyle='#fff9ea';g.stroke();g.restore();
  };
}
