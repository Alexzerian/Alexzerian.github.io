// In button order L1 R1 L2 R2. Grab ids are the bit positions from
// tutorial input recordings. Only advertise observed combinations.
// During a roll across triggers, keep the last supported subset active.
const order=[1,2,4,8,3,5,6,9,10,12,7,11,13,14,15];
const names=["Canadian","Chicken Salad","Crail","","Experiment","Flying Squirrel","Iguana","Indy","Japan","Lein","Melon","Method","Mute","Nose Grab","Nuclear","Roast Beef","Rocket","Seatbelt Air","","Slob Air","Spaghetti","Stiffy","Stalefish","Stalemasky","Swiss Cheese","Tail Grab"];
const moves=[
  [6,12,22,11,9,25,8,14,13,5,-1,2,-1,0,4],
  [6,12,22,11,-1,25,8,16,13,7,9,2,15,-1,4],
  [12,6,11,22,21,13,8,14,25,5,-1,9,-1,-1,4],
  [6,12,22,11,21,25,10,14,13,5,-1,0,-1,8,4],
  [12,6,11,22,21,13,9,14,25,5,-1,2,-1,-1,4],
  [6,12,22,11,21,-1,9,15,13,5,7,2,-1,-1,19],
  [12,6,11,22,-1,13,10,15,25,5,8,2,-1,-1,4],
  [6,12,22,11,-1,25,23,1,13,5,2,-1,-1,-1,4],
  [12,6,11,22,21,13,23,24,25,5,-1,-1,-1,19,4],
  [12,6,11,22,21,13,10,14,25,5,-1,-1,-1,8,4],
  [12,6,11,22,-1,13,-1,17,25,5,8,24,-1,-1,4],
  [12,6,11,22,21,13,8,14,-1,5,-1,9,-1,-1,4]
];
function lookup(rider,chord){
  return names[moves[rider][order.indexOf(chord)]];
}
export function padGrab(rider,buttons){
  const move=lookup(rider,buttons);
  if(move||!buttons)return move;
  for(let i=order.length-1;i>=0;i--){
    const subset=order[i];
    if((buttons&subset)===subset&&lookup(rider,subset))return lookup(rider,subset);
  }
}
export function showGrabs(dl,rider){
  dl.replaceChildren();
  for(const chord of order){
    const move=lookup(rider,chord);
    if(!move)continue;
    const row=document.createElement('div'),key=document.createElement('dt'),buttons=document.createElement('dd');
    key.textContent=move;
    buttons.textContent=['L1','R1','L2','R2'].filter((b,i)=>chord&(1<<i)).join(' + ');
    row.append(key,buttons);
    dl.append(row);
  }
}
