// Standard layout, using button positions so Xbox and PlayStation pads agree.
export function connectController(handle) {
  let index=-1, previous=0;
  const controls={turn:0,duck:false,brake:false,flip:false,boost:false,grab:false};
  function find() {
    try {
      for(const pad of navigator.getGamepads?.()||[])
        if(pad?.connected&&pad.mapping==='standard')return pad;
    }catch{} // Gamepad access can be blocked in embedded browsers.
  }
  function connect() {
    const pad=find();
    if(!pad)return;
    index=pad.index;
    previous=0;
  }
  addEventListener('gamepadconnected',connect);
  addEventListener('gamepaddisconnected',e=>{
    if(e.gamepad.index!==index)return;
    index=-1;
    handle('disconnect');
    connect();
  });
  connect();
  return function read() {
    if(index===-1)return null;
    const pad=navigator.getGamepads()[index];
    if(!pad)return null;
    let mask=0;
    for(let i=0;i<pad.buttons.length;i++)if(pad.buttons[i].pressed)mask|=1<<i;
    const held=i=>!!(mask&(1<<i)), pressed=i=>held(i)&&!(previous&(1<<i));
    const stick=pad.axes[0]||0;
    const analog=Math.sign(stick)*Math.max(0,(Math.abs(stick)-.16)/.84);
    const turn=Number(held(15))-Number(held(14))||analog;
    if(pressed(9))handle('start');
    else if(pressed(0))handle('accept');
    else if(pressed(1))handle('back');
    previous=mask;
    controls.turn=turn;
    controls.duck=held(0);
    controls.grab=held(2)||held(4)||held(5);
    controls.flip=held(3);
    controls.brake=held(6)||held(13);
    controls.boost=held(7)||held(1);
    return controls;
  };
}
