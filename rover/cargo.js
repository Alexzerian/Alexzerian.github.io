import * as T from 'three';
import { Parts, palette, decal } from './fabrication.js';
import { capacity, goods } from './haul.js';

const paint=palette({
  frame:[0x353e40,.64,.54], zinc:[0x859091,.68,.37], belt:[0xff9d21,.04,.72],
  band:[0xfff0ce,.17,.46], oil:[0x195574,.37,.31], gas:[0xcd3924,.41,.34],
  spruce:[0xc38950,.02,.9], pine:[0xdda868,.02,.88], end:[0xf0c28b,0,.89],
  tail:[0xe33313,.2,.39,{emissive:0x8d1003,emissiveIntensity:.56}],
});
const templates=new Map();
function freight(type) {
  if(templates.has(type)) return templates.get(type);
  const b=new Parts(paint), group=new T.Group();
  group.name=goods[type].name;
  if(type==='wood') {
    for(let j=0;j<3;j++) for(let i=0;i<4;i++) {
      const x=(i-1.5)*.148,y=.055+j*.112,w=2.74-.017*((j+i)%3);
      b.box((i+j)%2?'pine':'spruce',[x,y,0],[.145,.107,w],.005);
      for(const sign of [-1,1]) b.box('end',[x,y,sign*w/2],[.137,.099,.005]);
    }
    for(const z of [-.94,.94]){
      b.box('frame',[0,.17,z],[.605,.35,.044],.005);
      b.box('belt',[-.307,.20,z],[.018,.091,.073]);
    }
  }else{
    const cylinder=(key,r,a,c)=>b.rod(key,r,[0,a,0],[0,c,0],24);
    cylinder(type,.282,0,.86);
    for(const y of [.013,.24,.61,.849]) cylinder('zinc',.293,y-.012,y+.012);
    cylinder('band',.284,.35,.51);
    cylinder(type,.258,.86,.866);
    b.rod('zinc',.047,[0,.865,.18],[0,.89,.18],10);
    b.rod('frame',.03,[0,.889,.18],[0,.897,.18],8);
    decal(group,type.toUpperCase(),.244,.103,[-.286,.43,0],[0,-Math.PI/2,0],'#19242b');
    // Independent webbing keeps partly filled racks secured.
    for(const z of [-.286,.286]) b.box('belt',[0,.43,z],[.046,.87,.018]);
    b.box('belt',[0,.873,0],[.046,.016,.578]);
  }
  b.finish(group,'Freight');
  templates.set(type,group);
  return group;
}

// Local X points toward the nose. The crossmember is tied to the chassis,
// below the turret sweep and clear of the K-700's articulated front half.
export const rear = {rover:2.62, k700:3.09, abrams:4.04, amx:3.39};
export function fitCarrier(root,vehicle) {
  const id=vehicle.spec.id, b=new Parts(paint), platform=new T.Group();
  const top={rover:1.2,k700:1.41,abrams:1.10,amx:1.12}[id];
  platform.position.set(-rear[id]-.68,top-vehicle.spec.rideHeight,0);
  root.add(platform);
  platform.name='Cargo rack';
  b.box('frame',[0,-.075,0],[1.38,.15,2.26],.025);
  for(let i=-4;i<=4;i++) b.box('zinc',[i*.144,.001,0],[.058,.013,2.12]);
  for(const side of [-1,1]) {
    const z=side*.77;
    b.box('frame',[.45,-.21,z],[2.25,.14,.115]);
    b.rod('zinc',.06,[.96,-.51,z],[-.36,-.16,z],6);
    b.box('tail',[-.701,-.075,side*.948],[.044,.085,.23],.014);
    b.box('belt',[-.696,-.075,side*.57],[.025,.076,.34]);
    for(const x of [-.66,.66]) b.rod('frame',.033,[x,0,side*1.06],[x,.29,side*1.06]);
    b.rod('zinc',.031,[side*.66,.28,-1.06],[side*.66,.28,1.06]);
  }
  b.finish(platform,'Carrier');
  const payload=new T.Group();
  payload.name='Payload';
  platform.add(payload);
  return ({type,count})=>{
    payload.clear();
    vehicle.setPayload(type?goods[type].kg*count:0);
    for(let i=0;i<count;i++){
      const obj=freight(type).clone();
      if(type==='wood'){
        const pair=count%2 && i===count-1 ? 0 : (i%2 ? .31:-.31);
        obj.position.set(pair,.014+.36*Math.floor(i/2),0);
      }else{
        const cols=capacity[id][type]>4?3:2;
        const row=Math.floor(i/cols), width=Math.min(cols,count-row*cols);
        obj.position.set(count<=cols?0:row ? .32 : -.32,.015,(i%cols-(width-1)/2)*.642);
      }
      payload.add(obj);
    }
  };
}
