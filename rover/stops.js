import { Group } from 'three';
import { Parts, palette, decal } from './fabrication.js';
import { bed, bays, camps, depots, blowdowns } from './crossing.js';
import { timberFinish } from './riverbank.js';
import { addFallenTrunk } from './river-ground.js';

// Fixed solid sections of the work yards. Keep the loading lanes clear.
export const yardWalls = [];
export function buildStops(scene) {
  const b=new Parts(palette({
    oxide:[0xac321d,.24,.51], orange:[0xec921f,.18,.51], white:[0xebe6cd,.08,.65],
    steel:[0x565f61,.58,.39], tar:[0x1b2325,.26,.71], silver:[0xacb7ad,.5,.48],
    oil:[0x216079,.39,.36], bark:[0x584332,.01,.93], cut:[0xe0af71,.01,.88],
    timber:[0xa57742,.01,.87], lamp:[0xffecc4,.08,.24,{emissive:0xffda94,emissiveIntensity:2}],
  }));
  timberFinish(b.palette,['bark','cut']);
  // The camera boom must clear a shed even when pointed away from its door.
  // Pad the roofline so the rear rack stays in view along with the cab.
  const roofs=[];
  const canopy=new Group();
  scene.add(canopy);
  const solid=(x,z,hx,hz,top)=>{
    yardWalls.push({x,z,hx,hz});
    roofs.push({x,z,hx,hz,top});
  };
  for (const camp of camps) {
    const {x,z,id}=camp, y=bed(x,z), dir=z<0?1:-1;
    roofs.push({x,z,hx:4.6,hz:3.5,top:y+4.66});
    const p=(a,h,c)=>[x+a,y+h,z+c*dir];
    if(id==='gas') {
      // Petrol canopy, two double-sided dispensers and coiled black hoses.
      const roof=new Parts(b.palette);
      roof.box('oxide',p(0,5.76,6.7),[17.4,.69,7.8]);
      roof.box('white',p(0,5.48,6.7),[17.6,.17,7.91]);
      roof.box('orange',p(0,6.1,6.7),[17.6,.12,7.91]);
      decal(canopy,'G A S',3.65,.48,p(0,5.82,10.61),[0,0,0],'#fff6d8','#a22917');
      for(const s of [-1,1]) {
        const a=s*5.6;
        solid(x+a,z+6.7,1.38,.9,y+2.3);
        b.box('white',p(a,.12,6.7),[2.8,.26,1.8],.09);
        b.box('steel',p(a,2.8,6.42),[.33,5.5,.4]);
        b.box('oxide',p(a,.81,7.08),[1.06,1.42,.58],.06);
        b.box('white',p(a,1.82,7.08),[1.2,.82,.62],.08);
        b.box('tar',p(a,1.9,7.4),[.87,.42,.031]);
        decal(scene,s===1?'02':'01',.42,.23,p(a,1.91,7.43),[0,0,0],'#f3ecc8');
        for(const t of [-1,1]) {
          b.rod('orange',.073,p(a+1.15*t,.15,7.24),p(a+1.15*t,.93,7.24));
          b.pipe('tar',.04,[p(a+.55*t,1.95,7.1),p(a+.92*t,1.68,7.1),p(a+1*t,.5,7.1),
            p(a+.68*t,.45,7.11),p(a+.58*t,1.36,7.26)]);
        }
        roof.box('lamp',p(a,5.36,8.6),[2.95,.08,.32]);
      }
      roof.finish(canopy,'Pump canopy');
    } else if(id==='oil') {
      for (const a of [-3.8,.9]) {
        solid(x+a,z-6.75,2.2,2.2,y+6.58);
        b.rod('oil',2.12,p(a,0,-6.75),p(a,5.7,-6.75),32);
        for(const h of [.34,3.7,5.59]) b.rod('silver',2.16,p(a,h,-6.75),p(a,h+.14,-6.75),32);
        b.rod('steel',2.18,p(a,5.72,-6.75),p(a,6.32,-6.75),32,.42);
        b.pipe('orange',.16,[p(a,6.1,-6.75),p(a,6.67,-6.75),p(a+2.4,6.67,-6.75),p(a+2.4,.28,-6.75)]);
        decal(scene,'OIL',2,.72,p(a,3,-4.6),[0,0,0]);
      }
      for (const dx of [-3,-2.3,-1.6,-.9]) {
        b.rod('oil',.29,p(dx,0,3.5),p(dx,.9,3.5),18);
        b.rod('white',.295,p(dx,.42,3.5),p(dx,.59,3.5),18);
      }
      for(const a of Object.values(bays)) {
        for(const side of [-1,1]) {
          for(const t of [-3,1]) b.box('white',[a+side*2.86,y+.02,depots.oil.z-2+t],[.102,.025,3.4]);
          b.box('orange',[a+side*1.1,y+.085,depots.oil.z-8.9],[1.12,.18,.27],.037);
        }
      }
    } else {
      // Paired lumber stacks with alternating lengths, end grain and binders.
      for(const s of [-1,1]){
        const a=s*8.5;
        if(id==='wood') solid(x+a,z,3.06,2.05,y+2.19);
        for(let j=0;j<6;j++) for(let k=-2;k<=2;k++) {
          const length=5.84-(k+j)%3*.072;
          b.box((j+k)%2?'cut':'timber',p(a,.19+j*.345,k*.71),[length,.326,.68]);
        }
        for(const r of [-1.95,1.95]) b.box('tar',p(a+r,1,0),[.083,2.18,3.64]);
        if(id==='mill') {
          // Open saw bays and roof trusses on both sides of the mill office.
          b.box('steel',p(a,5.06,0),[8.2,.17,6.44],0,[0,0,-s*.095]);
          for(const end of [-1,1]) for(const side of [-1,1]) {
            const dx=a+end*3.48, dz=side*2.81;
            const height=5.06-end*s*.33;
            b.box('oxide',p(dx,height/2,dz),[.23,height,.22]);
            b.rod('oxide',.09,p(dx,3.04,dz),p(dx-end*1.32,4.63,dz),6);
            if(end===1) b.box('oxide',p(a,4.61,dz),[7.12,.2,.22]);
            if(side===1) b.box('steel',p(a+end*1.65,4.5,2.9),[.07,.32,.14]);
          }
          solid(x+a,z,3.62,2.98,y+5.5);
          b.box('tar',p(a,4.36,2.94),[4,.21,.27]);
          b.box('lamp',p(a,4.32,3.09),[3.84,.1,.07]);
          // Stacked roundwood behind the mill bay, ready to saw.
          for(let j=0;j<3;j++) for(let k=0;k<8-j;k++) {
            const at=a+(k-(7-j)/2)*.62, cy=2.46+j*.53;
            b.rod('bark',.304,p(at,cy,-2),p(at,cy,1.83),14);
            b.rod('cut',.261,p(at,cy,1.82),p(at,cy,1.85),14);
            b.rod('timber',.105,p(at,cy,1.85),p(at,cy,1.865),12);
          }
        }
      }
      if(id==='mill'){
        for(const a of [-2.4,2.4]) {
          b.rod('steel',.48,p(a,4,-1.7),p(a,10.5,-1.7),16);
          for(let h=8;h<10;h++)b.rod('oxide',.505,p(a,h,-1.7),p(a,h+.43,-1.7),16);
          b.rod('tar',.64,p(a,10.5,-1.7),p(a,10.9,-1.7),16);
        }
      }
    }
    const stop=depots[id];
    if(id!=='oil') for(const sign of [-1,1]) {
      for(let i=-1;i<=1;i++) b.box('orange',[stop.x+3.96*sign,y+.023,stop.z+i*2.8],[.21,.028,1.96]);
    }
  }
  // The same taper and centreline are used by the tires and the fallen timber.
  for(const [x,z,dx,dz,r] of blowdowns) {
    addFallenTrunk({x,z,r,logX:dx,logZ:dz});
    const radius=t=>r*(1-.88*t);
    const point=t=>[x+t*dx,bed(x+t*dx,z+t*dz)+.36*radius(t),z+t*dz];
    for(let i=0;i<8;i++) b.rod('bark',radius(i/8),point(i/8),point((i+1)/8),10,radius((i+1)/8));
    b.rod('cut',.82*r,point(0),point(-.005),10);
    // Broken limbs fork at different angles and follow the slope. Their
    // thick sections displace the wheels just like a downed live tree.
    for(let j=0; j<5; j++) {
      const root=point(.21+j*.145), [u,h,v]=root;
      const side=j%2 ? 1 : -1, len=1.38+.55*Math.sin(x+j*7);
      const yaw=Math.atan2(dz,dx)+side*(.77+.3*Math.cos(z+j));
      const ax=len*Math.cos(yaw), az=len*Math.sin(yaw);
      const fork=[u+ax*.57,h*.55+bed(u+ax*.57,v+az*.57)*.45+.17,v+az*.57];
      const tip=(a,c)=>[u+a,bed(u+a,v+c)+.035,v+c];
      const w=r*(.38-j*.032);
      if(w>.064) addFallenTrunk({x:u,z:v,r:w,logX:ax,logZ:az});
      b.rod('bark',w,root,fork,7,w*.64);
      b.rod('bark',w*.66,fork,tip(ax,az),6,.018);
      b.rod('bark',w*.47,fork,tip(ax*.93-az*.4,az*.93+ax*.4),6,.012);
    }
  }
  b.finish(scene,'Yard equipment');
  const station=camps.find(c=>c.id==='gas');
  const ceiling=bed(station.x,station.z)+5.32;
  return {
    clearance(x,z) {
      if(Math.abs(z)<120) return 0;
      let h=0;
      for(const r of roofs) {
        const d=Math.max(Math.abs(x-r.x)-r.hx,Math.abs(z-r.z)-r.hz);
        if(d<3) h=Math.max(h,r.top+1.8-2.3*Math.max(0,d));
      }
      return h;
    },
    // The open canopy is drivable underneath. Cut it away only when it
    // lies between a high camera and the vehicle below it.
    sightline(eye,target) {
      canopy.visible=true;
      if(eye.y<ceiling || target.y>=ceiling) return;
      const t=(ceiling-target.y)/(eye.y-target.y);
      const x=target.x+t*(eye.x-target.x), z=target.z+t*(eye.z-target.z);
      if(Math.abs(x-station.x)<11 && Math.abs(z-station.z-6.7)<6.3) canopy.visible=false;
    }
  };
}
