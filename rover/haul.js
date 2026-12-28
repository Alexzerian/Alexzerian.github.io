// One rack holds one kind of freight. Different beds and axles give each
// vehicle a specialty. The starter Rover can finish the whole chain solo.
export const capacity = {
  rover:  { oil:4, gas:2, wood:1 },
  k700:   { oil:1, gas:0, wood:4 },
  abrams: { oil:6, gas:2, wood:0 },
  amx:    { oil:2, gas:6, wood:0 },
};
export const goods = {
  oil:  { name:'Oil', kg:190, destination:'gas' },
  gas:  { name:'Gas', kg:155, destination:'wood' },
  wood: { name:'Lumber', kg:520, destination:'mill' },
};

export const specialty = Object.fromEntries(Object.entries(capacity).map(([id,limits])=>
  [id, Object.keys(limits).reduce((a,b)=>limits[a]>limits[b]?a:b)]));
export const stopped = state => Math.hypot(state.vel.x,state.vel.z) <= .85;

export function createRun(depots) {
  const stock = { gas:0, wood:0, mill:0, remainder:0 };
  const cargo = Object.fromEntries(Object.keys(capacity).map(id=>[id,{type:null,count:0}]));
  const yards = Object.entries(depots);
  function here(pos) {
    return yards.find(([,d]) => Math.hypot(pos.x-d.x,pos.z-d.z) <= d.radius)?.[0];
  }
  function task(id,pos) {
    const {type,count}=cargo[id], stop=here(pos);
    const limits=capacity[id];
    const source = stop==='oil' || (limits[stop] && stock[stop]>0) ? stop : null;
    // At the parking lot, show a specialist where its stock is ready.
    // A truck can still carry a load of oil if the player prefers.
    const role=specialty[id];
    const available=stock[role] ? role : stock.wood && limits.wood ? 'wood' :
      stock.gas && limits.gas ? 'gas' : 'oil';
    const target = type ? goods[type].destination :
      source && source!=='oil' ? source : available;
    const unload = !!type && target===stop;
    const load = source && (!type || type===source) && count<limits[source];
    const qty = unload ? count : load ? Math.min(limits[source]-count,
      source==='gas' ? Math.min(2,stock.gas) : 1) : 0;
    return {stop,target,qty,unload,type: type || source,count};
  }
  function transfer(id,state) {
    const {stop,qty,unload,type} = task(id,state.pos);
    if (!qty || !stopped(state)) return null;
    const rack=cargo[id];
    if (!unload) {
      if(type!=='oil') stock[type]-=qty;
      rack.type=type;
      rack.count+=qty;
      return {loaded:true,qty,type};
    }
    // The station makes pairs. A partial pair stays at the yard until the
    // next delivery, never earning credit for a whole bundle early.
    const made = type==='oil' ? qty*2 : type==='gas' ? Math.floor((stock.remainder+qty)/2) : qty;
    if(type==='gas') stock.remainder=(stock.remainder+qty)%2;
    stock[stop]+=made;
    rack.type=null;
    rack.count=0;
    return {loaded:false,type,qty,made,stop};
  }
  function recover(id) {
    const rack=cargo[id];
    if(rack.type && rack.type!=='oil') stock[rack.type]+=rack.count;
    rack.type=null;
    rack.count=0;
  }
  return {stock,cargo,task,transfer,recover};
}
