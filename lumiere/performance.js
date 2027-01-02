import * as T from 'three';
import {actingShapes} from './expressions.js';
import {anime} from './look.js';

// A common cue sheet keeps the exchange with the other sitter intact.
// Sample absolute time, including the slightly earlier pose for hair inertia.
const {sin,cos,abs,pow}=Math;
const ease=T.MathUtils.smoothstep;
const arc=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const fix=(t,a,b)=>arc(t,a,a+.084,b,b+.106);
const listen=t=>anime?arc(t,4.16,4.85,7.92,8.7):arc(t,4.18,5.52,7.48,9.39);

export function posture(t,out){
  const u=t%25.4, lean=listen(u);
  const phase=t*1.34+.23*sin(.57*t)+.164*sin(.891*t);
  const breath=.704*sin(phase)+.142*sin(phase*2-.5);
  out.x=breath*(anime?.59:1.)*(1-.26*lean);
  out.y=lean+.21*arc(u,11.71,12.84,13.39,15.02)+.118*arc(u,19.4,20.6,21.7,24.);
}

// The illustrated take uses a sustained look with a quick anticipation
// and settle. The portrait has a longer follow-through and a small nod.
export function pose(t,out){
  const u=t%25.4;
  const quiet=arc(u,11.54,12.36,13.52,14.62),back=arc(u,16.2,17.25,18.71,19.84);
  if(anime){
    const look=arc(u,4.04,4.58,7.83,8.47);
    const tip=arc(u,3.86,4.05,4.12,4.5);
    const follow=arc(u,4.34,4.57,4.61,4.97);
    const smile=arc(u,5.29,5.77,6.12,6.86);
    out.set(-.031-.028*look+.059*tip+.102*smile+.092*quiet-.032*back+.012*sin(t*1.4),
      -.524*look+.031*tip-.05*follow+.089*back+.019*sin(t*.55),
      -.068+.122*look+.043*smile-.083*quiet-.061*back+.016*cos(t*.87));
  }else{
    const look=arc(u,3.986,4.81,7.82,8.81);
    const settle=arc(u,4.45,5.57,6.98,8.17);
    const nod=arc(u,5.67,6.06,6.12,6.8);
    const away=arc(u,8.04,8.75,9.61,10.53);
    const inhale=sin(1.34*t+.23*sin(.57*t)-.49);
    const thought=arc(u,19.41,20.82,21.23,23.26);
    const notice=arc(u,1.79,2.32,2.75,3.93);
    out.set(-.017+.021*sin(t*.86)-.012*inhale+.009*look+.063*nod+.078*away+.117*quiet-.026*back+.055*thought+.025*notice,
      -.119-.342*look-.085*settle+.026*sin(t*.65)+.069*away+.125*quiet+.166*back-.041*thought+.063*notice,
      -.087+.083*look+.079*settle+.021*nod+.023*sin(t*.71)-.029*away-.024*quiet+.042*back+.023*notice);
  }
}

// A lid descends faster than it reopens. The far lid trails by a few ms.
function blink(t,at,duration=.158){
  const u=t-at;
  return 1-ease(abs(u),anime?.038:.016,u<0?(anime?.112:.088):duration);
}
function shut(t){
  if(anime)return Math.max(blink(t,2.35),blink(t,4.16),blink(t,8.21,.228),blink(t,12.07,.212),
    blink(t,16.2),blink(t,20.88),blink(t,23.67));
  return Math.max(blink(t,1.76,.19),.78*blink(t,3.98),blink(t,8.24,.209),blink(t,11.79),
    .88*blink(t,15.96,.206),.72*blink(t,16.37,.15),blink(t,20.11),blink(t,23.8,.197));
}
function close(rest,amount){return T.MathUtils.clamp(rest+(1-rest)*amount,0,1)}
function limit(x,r){return x/pow(1+(x/r)**4,.25)}

export function act(body,gaze,lids,head,face){
  const shape=actingShapes(body,!anime);
  const local=new T.Matrix4(),direction=new T.Vector3(),target=new T.Vector3(),centre=new T.Vector3();
  return (t,otherEyes)=>{
    const u=t%25.4;
    const eyeTurn=anime?fix(u,4.09,8.08):fix(u,3.88,8.14);
    const laugh=anime?arc(u,5.43,5.59,6.09,6.36):0;
    const left=Math.max(shut(u),laugh),right=anime?left:shut(u-.008);
    const cue=arc(u,3.87,4.42,4.64,5.77);
    const smile=anime?arc(u,4.96,5.74,7.27,8.79):arc(u,4.87,6.17,6.84,9.43);
    const echo=arc(u,6.61,7.14,7.28,8.09);
    const welcome=anime?0:.109*arc(u,.33,2.02,2.53,4.53)+.045;
    const cheek=anime?smile:arc(u,5.02,5.95,6.64,8.72);
    const reflect=arc(u,11.53,12.28,13.27,14.33);
    const second=arc(u,16.26,17.31,18.1,19.74);
    const soften=arc(u,19.89,20.82,21.47,22.88);
    const easeMouth=(.54+.26*sin(t*1.29)+.155*cos(t*.74))*(1-smile);
    const raise=.046+.219*cue+.123*second+.032*smile+.031*sin(1.49*t);
    const split=.094*cue-.096*second+.026*cos(.93*t);
    const press=arc(u,8.95,9.32,9.47,10.11)+arc(u,16.,16.44,16.78,17.54);
    shape[0]=.029*easeMouth+.063*echo+.044*soften+(anime?.33*smile:.347*arc(u,5.09,6.29,6.72,9.22));
    shape[1]=.049*easeMouth+.047*echo+.083*soften+(anime?.33:.383)*smile;
    shape[0]+=.88*welcome;
    shape[1]+=welcome;
    shape[2]=.286*cheek+.063*echo+.88*welcome;
    shape[3]=.317*cheek+.035*echo+.76*welcome;
    shape[4]=.82*raise;
    shape[5]=Math.max(0,raise+split);
    shape[6]=Math.max(0,raise-split);
    shape[7]=.102*reflect;
    shape[8]=.084*reflect;
    if(!anime){shape[9]=.211*press;shape[10]=.238*press}

    // Fixate in street space. The eyes arrive before the shoulders.
    // Small changes of target happen between holds, never a constant scan.
    const away=fix(u,8.16,9.85)+fix(u,11.7,13.91);
    const near=fix(u,1.72,2.76)+fix(u,14.84,15.84)+.84*fix(u,20.09,21.61);
    const interest=fix(u,10.02,11.71)-fix(u,15.89,18.73);
    const shift=fix(u,4.92,5.79)-.81*fix(u,6.94,7.42);
    const settle=fix(u,2.76,3.93)+fix(u,21.58,23.84);
    direction.set(-.204+.135*near+.088*interest+.147*away-.061*settle-(anime?0:.087)*(1-near),
      -.028-.137*away+.019*near-.039*interest-.093*settle,1).normalize();
    if(eyeTurn&&otherEyes){
      centre.set(0,672.8,106.18).applyMatrix4(head.matrixWorld);
      otherEyes.getWorldPosition(target).sub(centre).normalize();
      direction.lerp(target,eyeTurn);
    }
    direction.transformDirection(local.copy(head.matrixWorld).invert());
    const h=limit(12.46*direction.x,anime?5.92:4.43)-.173*shift;
    const v=limit(11.82*direction.y,3.06)+.157*shift-.132*eyeTurn+(anime?0:.36);
    const top=anime?.079+.022*reflect-.03*cue:.159-.063*cue+.059*cheek+.088*reflect-.05*v;
    const bottom=anime?.035+.16*cheek:.081+.305*cheek+.041*echo+.037*reflect+.438*welcome;
    lids.value.set(close(top,left),close(top+(anime?0:.021),right),
       close(bottom,left),close(bottom+.021*cheek,right));
    gaze.set(h,v,cheek,.5*(lids.value.x+lids.value.y));
    const jaw=anime?0:(.17+.33*easeMouth+.5*cue+.16*reflect+.27*second)*(1-smile)*(1-press);
    face.set(cheek+.59*welcome,raise-.31*reflect,split,anime?laugh:jaw);
  };
}
