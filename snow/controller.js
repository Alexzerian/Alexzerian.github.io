// Standard button positions cover both Xbox and PlayStation pads.
export function connectController(handle) {
  let index=-1,previous=-1,heldDirection='',repeat=0;
  const controls={turn:0,duck:false,brake:false,flip:false,boost:false,grab:false};
  function pads(){
    try{return navigator.getGamepads?.()||[]}catch{return []}
  }
  function connect(){
    const pad=Array.from(pads()).find(p=>p?.connected&&p.mapping==='standard');
    if(!pad||pad.index===index)return;
    index=pad.index;previous=-1;
  }
  addEventListener('gamepadconnected',connect);
  addEventListener('gamepaddisconnected',e=>{
    if(e.gamepad.index!==index)return;
    index=-1;heldDirection='';
    handle('disconnect');connect();
  });
  connect();
  return function read(browse=true){
    if(index===-1)return null;
    const pad=pads()[index];
    if(!pad||document.hidden||!document.hasFocus()){previous=-1;heldDirection='';return null}
    let mask=0;
    for(let i=0;i<pad.buttons.length;i++)if(pad.buttons[i].pressed)mask|=1<<i;
    const held=i=>!!(mask&(1<<i)),pressed=i=>held(i)&&!(previous&(1<<i));
    const stick=pad.axes[0]||0,vertical=pad.axes[1]||0;
    const analog=Math.sign(stick)*Math.max(0,(Math.abs(stick)-.16)/.84);
    const turn=Number(held(15))-Number(held(14))||analog;
    const direction=held(12)||vertical<-.62?'up':held(13)||vertical>.62?'down':
      turn<-.51?'left':turn>.51?'right':'';
    const now=performance.now();
    if(previous<0||!browse){heldDirection=direction;repeat=now+440}
    if(pressed(9))handle('start');
    else if(pressed(0))handle('accept');
    else if(browse&&(pressed(1)||pressed(3)))handle('back');
    else if(browse&&pressed(2))handle('help');
    else if(browse&&direction&&(direction!==heldDirection||now>=repeat)){
      handle(direction);repeat=now+(direction===heldDirection?165:443);
    }
    heldDirection=direction;previous=mask;
    controls.turn=turn;
    controls.duck=held(0);
    const chord=held(6)&&(held(4)&&held(5)?'nuclear':held(7)?'squirrel':'');
    controls.holdType=chord||'';
    controls.grab=!!chord||held(2)||held(4)||held(5);
    controls.flip=held(3);
    controls.brake=(!chord&&held(6))||held(13);
    controls.boost=(!chord&&held(7))||held(1);
    return controls;
  };
}
