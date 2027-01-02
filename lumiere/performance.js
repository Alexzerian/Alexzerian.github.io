import * as T from 'three';
import {actingShapes} from './expressions.js';

// Time the exchange with the other sitter in street space.
// Sample absolute time, including the slightly earlier pose for hair inertia.
const {sin,cos,abs,pow}=Math;
const ease=T.MathUtils.smoothstep;
const arc=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
const fix=(t,a,b)=>arc(t,a,a+.084,b,b+.106);
const listen=t=>arc(t,4.18,5.52,7.48,9.39);

export function posture(t,out){
  const u=t%25.4, lean=listen(u);
  const phase=t*1.34+.23*sin(.57*t)+.164*sin(.891*t);
  const breath=.704*sin(phase)+.142*sin(phase*2-.5);
  out.x=breath*(1-.26*lean);
  out.y=lean+.21*arc(u,11.71,12.84,13.39,15.02)+.118*arc(u,19.4,20.6,21.7,24.);
}

// The eyes lead the turn. The chin and shoulders settle afterwards.
export function pose(t,out){
  const u=t%25.4;
  const quiet=arc(u,11.54,12.36,13.52,14.62),back=arc(u,16.2,17.25,18.71,19.84);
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

// A lid descends faster than it reopens. The far lid trails by a few ms.
function blink(t,at,duration=.158){
  const u=t-at;
  return 1-ease(abs(u), .016,u<0?.088:duration);
}
function shut(t){
  return Math.max(blink(t,1.76,.19),.78*blink(t,3.98),blink(t,8.24,.209),blink(t,11.79),
    .88*blink(t,15.96,.206),.72*blink(t,16.37,.15),blink(t,20.11),blink(t,23.8,.197));
}
function close(rest,amount){return T.MathUtils.clamp(rest+(1-rest)*amount,0,1)}
function limit(x,r){return x/pow(1+(x/r)**4,.25)}

export function act(body,gaze,lids,head,face){
  const shape=actingShapes(body,true);
  const local=new T.Matrix4(),direction=new T.Vector3(),target=new T.Vector3(),centre=new T.Vector3();
  return (t,otherEyes)=>{
    const u=t%25.4;
    const eyeTurn=fix(u,3.88,8.14);
    const left=shut(u),right=shut(u-.008);
    const cue=arc(u,3.87,4.42,4.64,5.77);
    const smile=arc(u,4.87,6.17,6.84,9.43);
    const echo=arc(u,6.61,7.14,7.28,8.09);
    const welcome=.109*arc(u,.33,2.02,2.53,4.53)+.045;
    const cheek=arc(u,5.02,5.95,6.64,8.72);
    const reflect=arc(u,11.53,12.28,13.27,14.33);
    const second=arc(u,16.26,17.31,18.1,19.74);
    const soften=arc(u,19.89,20.82,21.47,22.88);
    const easeMouth=(.54+.26*sin(t*1.29)+.155*cos(t*.74))*(1-smile);
    const raise=.046+.219*cue+.123*second+.032*smile+.031*sin(1.49*t);
    const split=.094*cue-.096*second+.026*cos(.93*t);
    const press=arc(u,8.95,9.32,9.47,10.11)+arc(u,16.,16.44,16.78,17.54);
    shape[0]=.029*easeMouth+.063*echo+.044*soften+.347*arc(u,5.09,6.29,6.72,9.22);
    shape[1]=.049*easeMouth+.047*echo+.083*soften+.383*smile;
    shape[0]+=.88*welcome;
    shape[1]+=welcome;
    shape[2]=.286*cheek+.063*echo+.88*welcome;
    shape[3]=.317*cheek+.035*echo+.76*welcome;
    shape[4]=.82*raise;
    shape[5]=Math.max(0,raise+split);
    shape[6]=Math.max(0,raise-split);
    shape[7]=.102*reflect;
    shape[8]=.084*reflect;
    shape[9]=.211*press;
    shape[10]=.238*press;

    // Fixate in street space. The eyes arrive before the shoulders.
    // Small changes of target happen between holds, never a constant scan.
    const away=fix(u,8.16,9.85)+fix(u,11.7,13.91);
    const near=fix(u,1.72,2.76)+fix(u,14.84,15.84)+.84*fix(u,20.09,21.61);
    const interest=fix(u,10.02,11.71)-fix(u,15.89,18.73);
    const shift=fix(u,4.92,5.79)-.81*fix(u,6.94,7.42);
    const settle=fix(u,2.76,3.93)+fix(u,21.58,23.84);
    direction.set(-.204+.135*near+.088*interest+.147*away-.061*settle-.087*(1-near),
      -.028-.137*away+.019*near-.039*interest-.093*settle,1).normalize();
    if(eyeTurn&&otherEyes){
      centre.set(0,672.8,106.18).applyMatrix4(head.matrixWorld);
      otherEyes.getWorldPosition(target).sub(centre).normalize();
      direction.lerp(target,eyeTurn);
    }
    direction.transformDirection(local.copy(head.matrixWorld).invert());
    const h=limit(12.46*direction.x,4.43)-.173*shift;
    const v=limit(11.82*direction.y,3.06)+.157*shift-.132*eyeTurn+.36;
    const top=.159-.063*cue+.059*cheek+.088*reflect-.05*v;
    const bottom=.081+.305*cheek+.041*echo+.037*reflect+.438*welcome;
    lids.value.set(close(top,left),close(top+.021,right),
       close(bottom,left),close(bottom+.021*cheek,right));
    gaze.set(h,v,cheek,.5*(lids.value.x+lids.value.y));
    const jaw=(.17+.33*easeMouth+.5*cue+.16*reflect+.27*second)*(1-smile)*(1-press);
    face.set(cheek+.59*welcome,raise-.31*reflect,split,jaw);
  };
}
