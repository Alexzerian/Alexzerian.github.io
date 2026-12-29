import { capacity, goods, specialty, stopped } from './haul.js';

const text=(element,value)=>{ if(element.textContent!==value) element.textContent=value; };
const find=id=>document.getElementById(id);
const compass=['N','NE','E','SE','S','SW','W','NW'];

export function createDispatch(run,depots,transfer){
  const dock=find('freight'), label=find('manifest'), trip=find('destination');
  const action=find('transfer'), hint=find('cargo-action'), status=find('receipt');
  const store=find('inventory'), total=find('delivered'), sheet=find('load-sheet');
  const delivery=find('delivery'), destinationLabel=find('delivery-label'), bearing=find('bearing');
  const tabs=Array.from(document.querySelectorAll('[data-vehicle]'));
  action.addEventListener('click',transfer);
  let timer,lastId;
  return {
    receipt({loaded,qty,type,made,stop}){
      if(loaded) { status.hidden=true; return; }
      const detail=stop==='mill' ? 'Run complete · '+qty+' lumber delivered' :
        qty+' '+goods[type].name.toLowerCase()+' delivered · '+made+' '+goods[stop].name.toLowerCase()+' ready';
      text(status,detail);
      status.hidden=false;
      clearTimeout(timer);
      timer=setTimeout(()=>{status.hidden=true;},3600);
    },
    refresh(id,vehicle,overview,view){
      const {state}=vehicle, {pos}=state;
      const {stock,cargo}=run;
      const {stop,target,qty,unload,count,type}=run.task(id,pos);
      const next=depots[target],dx=next.x-pos.x,dz=next.z-pos.z;
      const distance=Math.round(Math.hypot(dx,dz));
      const direction=compass[Math.round(Math.atan2(dx,-dz)*4/Math.PI)&7];
      const near=target===stop;
      const moving=!stopped(state);
      const name=goods[type]?.name;
      // A rack holds one commodity. Parked vehicles keep their own destinations.
      if (delivery.hidden !== !count) delivery.hidden = !count;
      if (count) {
        text(destinationLabel, 'Deliver '+name);
        delivery.classList.toggle('arrived', !!unload);
        if (!unload) {
          // Resolve the depot onto the camera's horizontal right/forward axes.
          // Orbiting the truck should turn the arrow, even at a standstill.
          const angle = Math.atan2(view.x*dz-view.z*dx, view.x*dx+view.z*dz);
          bearing.style.transform = 'rotate('+Math.round(angle*180/Math.PI)+'deg)';
        }
      }
      text(label, count ? name+' '+count+'/'+capacity[id][type]+' · '+vehicle.payload+' kg' :
        stop ? depots[stop].name : 'Empty rack');
      let aim=near ? 'Pick up '+name.toLowerCase() : next.name+' · '+direction+' '+distance+' m';
      if(unload) aim='Deliver to '+next.name;
      if(!count && stock[stop] && capacity[id][stop]===0)
        aim=stop==='wood' ? 'Bring the K-700 for lumber' : 'Bring the AMX for gas';
      if(state.stuck) aim=state.lowRange ? 'Stuck · try the winch' : 'Stuck · try low range';
      if(qty && moving) aim='Stop to '+(unload?'deliver':'load');
      text(trip,aim);
      if(action.hidden!==!qty) action.hidden=!qty;
      if(action.disabled!==moving) action.disabled=moving;
      if(qty) text(hint,unload?'Deliver '+qty:'Load '+qty+' '+name.toLowerCase());
      text(total,stock.mill+' delivered');
      if(lastId!==id){
        lastId=id;
        text(sheet,'Rack capacity · '+Object.keys(goods).filter(key=>capacity[id][key])
          .map(key=>capacity[id][key]+' '+goods[key].name.toLowerCase()).join(' / '));
      }
      text(store,'Stock · '+stock.gas+' gas · '+stock.wood+' lumber');
      dock.classList.toggle('expanded',overview);
      for(const tab of tabs) {
        const key=tab.dataset.vehicle, rack=cargo[key];
        const best=specialty[key];
        text(tab.querySelector('small'),rack.count ? rack.count+' '+goods[rack.type].name :
          goods[best].name+' ×'+capacity[key][best]);
      }
    }
  };
}
