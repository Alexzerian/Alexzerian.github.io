import * as T from 'three';

const smooth=T.MathUtils.smoothstep;
const arc=(time,start,peak,release,end)=>smooth(time,start,peak)*(1-smooth(time,release,end));
const bell=(x,y)=>Math.exp(-x*x-y*y);
const {sin,cos}=Math;

// Eyes change fixation before the head catches up. Keep this deterministic
// through pause/resume, offscreen culling, the planar reflections and replay.
function glance(t,start,end){
  return arc(t,start,start+.096,end,end+.118);
}
function lid(t,peak,open=.12){
  const s=t-peak;
  return 1-smooth(Math.abs(s),.021,s<0?.094:open);
}

function sculpt(mesh,name,lift){
  const g=mesh.geometry,{position}=g.attributes;
  const delta=new T.BufferAttribute(new Float32Array(3*position.count),3);
  const p=new T.Vector3(),d=new T.Vector3();
  for(let i=0;i<position.count;i++){
    p.fromBufferAttribute(position,i).multiply(mesh.scale).add(mesh.position);
    lift(p,d).divide(mesh.scale);
    delta.setXYZ(i,d.x,d.y,d.z);
  }
  delta.name=name;
  g.morphAttributes.position.push(delta);
  if(g.morphAttributes.normal){
    // Only add the change in the smoothed normals. This keeps authored
    // split normals intact at the lip seam and inner lid.
    const work=new T.BufferGeometry().setIndex(g.index);
    const base=new T.BufferAttribute(new Float32Array(3*position.count),3);
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      base.setXYZ(i,p.x,p.y,p.z);
    }
    work.setAttribute('position',base);
    work.computeVertexNormals();
    const before=work.attributes.normal.array.slice();
    for(let i=0;i<base.array.length;i++)base.array[i]+=delta.array[i];
    work.computeVertexNormals();
    const normal=work.attributes.normal;
    for(let i=0;i<before.length;i++)normal.array[i]-=before[i];
    g.morphAttributes.normal.push(normal);
    work.dispose();
  }
}
function cheek({x,y,z},out){
  const u=Math.abs(x),s=Math.sign(x);
  const w=(1-smooth(y,-16,-7))*smooth(z,-19,12)*smooth(y,-84,-73);
  const pad=bell((u-39)/18,(y+31)/14),crease=bell((u-28)/8,(y+60)/10);
  const corner=bell((u-22)/9,(y+68)/9);
  return out.set(.5*s*pad+.44*s*corner,2.23*pad+.87*crease+(1.68-.61*s)*corner,
    1.66*pad-1.03*crease-.32*corner).multiplyScalar(w*(1-.09*s));
}
function brow(side){
  return ({x,y,z},out)=>{
    const u=x*side;
    const w=smooth(y,7,16)*(1-smooth(y,29,57))*smooth(z,-13,10);
    const arch=bell((u-28)/21,(y-20)/19);
    const peak=bell((u-15)/11,(y-20)/16);
    return out.set(-side*.46*peak,3.07*arch+1.25*peak,-.47*arch+.33*peak).multiplyScalar(w);
  };
}

export function alexPerformance(skin,stubble,lashes,gaze,face){
  sculpt(skin,'cheekRaise',cheek);
  sculpt(stubble,'cheekRaise',cheek);
  sculpt(skin,'browLeft',brow(1));
  sculpt(skin,'browRight',brow(-1));
  skin.updateMorphTargets();
  stubble.updateMorphTargets();
  const a=skin.morphTargetInfluences,b=stubble.morphTargetInfluences,l=lashes.morphTargetInfluences;
  return t=>{
    const phase=t%12.7,beat=t%25.4;
    const blink=Math.max(lid(phase,3.67,.151),lid(phase,7.9),lid(phase,8.26,.147));
    const smile=arc(beat,4.18,5.68,6.8,8.64);
    const cheekLift=arc(beat,4.49,5.82,6.94,8.53);
    const interest=arc(beat,3.71,4.39,4.84,6.37);
    const thought=arc(beat,15.09,15.79,16.73,18.49);
    const rise=.57*interest-.076*cheekLift+.21*thought+.043*sin(t*1.41)-.053*blink;
    const balance=.115*interest-.23*thought+.034*sin(.92*t);
    a[0]=b[0]=l[0]=smile;
    a[1]=l[1]=blink;
    a[2]=b[1]=cheekLift;
    a[3]=rise+balance;
    a[4]=rise-balance;
    face.set(cheekLift,rise,balance,blink);
    const turn=glance(beat,3.67,7.87),down=glance(beat,13.56,15.29);
    const settle=glance(beat,9.55,11.8)-glance(beat,18.28,21.68);
    const dx=.12*glance(phase,1.28,2.69)-.17*glance(phase,5.94,6.72);
    // Land on the other face, refixate briefly, then let the head take
    // over some of the rotation. Small changes in vergence keep the eyes
    // steady on the target through the nod.
    const track=arc(beat,3.9,4.85,7.65,8.16);
    const refix=glance(beat,4.87,5.68)-.62*glance(beat,6.48,7.34);
    const x=-.46+2.68*turn-.43*track+.155*refix+.63*settle-.42*down+dx+.039*sin(t*2.93);
    const y=-.22-.29*turn-.18*refix-.87*down+.38*settle+.042*cos(t*2.22)
      +.26*arc(beat,5.81,6.29,6.36,6.98);
    gaze.set(x,y,smile,blink);
    return smile;
  };
}

// Keep only the controls used in this scene. The custom lid motion and
// lash geometry own the rim itself, so cheek and brow poses taper off there.
function actingShapes(body){
  const g=body.geometry,fit=g.attributes.fitting;
  const keys=['mouthSmileLeft','mouthSmileRight','cheekSquintLeft','cheekSquintRight',
    'browInnerUp','browOuterUpLeft','browOuterUpRight','browDownLeft','browDownRight'];
  const indices=keys.map(name=>body.morphTargetDictionary[name]);
  for(const arr of Object.keys(g.morphAttributes)){
    const attrs=g.morphAttributes[arr];
    g.morphAttributes[arr]=indices.map((source,j)=>{
      const a=attrs[source].clone();
      a.name=keys[j];
      for(let i=0;i<fit.count;i++){
        const x=Math.abs(fit.getX(i)),y=fit.getY(i),z=fit.getZ(i);
        const rim=smooth(z,90,116)*(1-smooth(Math.abs(x-30),12,20));
        const weight=1-rim*(1-smooth(Math.abs(y-672.3),5.8,16.));
        a.setXYZ(i,a.getX(i)*weight,a.getY(i)*weight,a.getZ(i)*weight);
      }
      return a;
    });
  }
  body.updateMorphTargets();
  return body.morphTargetInfluences;
}

export function companionPerformance(body,gaze,blink,moveLashes,face){
  const a=actingShapes(body);
  return t=>{
    const phase=t%13.4,beat=t%25.4;
    const shut=Math.max(lid(phase,1.85,.164),lid(phase,5.63),lid(phase,6.08),lid(phase,10.71,.162));
    const lift=arc(beat,5.07,6.58,7.77,9.82);
    const cheekLift=arc(beat,5.31,6.78,7.93,9.46);
    const cue=arc(beat,4.06,4.64,5.12,6.72);
    const settle=arc(beat,16.4,17.55,17.93,19.64);
    const browRaise=.32*cue+.095*lift+.16*settle+.042*(1+sin(1.27*t));
    const split=.094*cue-.13*settle+.027*cos(1.21*t);
    const focus=arc(beat,11.44,12.1,12.9,14.4);
    // Offset the two corners, then engage the lower eyelids as the
    // expression spreads across the cheeks.
    a[0]=.248*arc(beat,5.33,6.72,7.6,9.69);
    a[1]=.286*lift;
    a[2]=.184*cheekLift;
    a[3]=.214*cheekLift;
    a[4]=browRaise*.7;
    a[5]=Math.max(0,browRaise+split);
    a[6]=Math.max(0,browRaise-split);
    a[7]=.171*focus;
    a[8]=.126*focus;
    const k=.101+.899*shut+.07*cheekLift*(1-shut);
    blink.value=k;
    const shift=glance(beat,3.94,8.43);
    const drift=glance(phase,1.82,3.91)-glance(phase,10.65,12.18);
    const track=arc(beat,4.07,4.69,8.09,9.14);
    const refix=glance(beat,4.59,5.31)-.64*glance(beat,6.71,7.87);
    gaze.set(.84-3.22*shift+.38*track-.21*refix-.4*drift+.039*sin(2.83*t),
      .59+.26*shift+.14*refix-.27*drift-.68*focus+.04*sin(2.61*t)
        +.41*arc(beat,5.51,5.97,6.16,7.04),lift,k);
    face.set(cheekLift,browRaise-.4*focus,split,shut);
    moveLashes(k);
  };
}

const inverse=new T.Quaternion(), angle=new T.Euler(0,0,0,'YXZ'),turn=new T.Quaternion();
const delayed=new T.Euler(0,0,0,'YXZ');
function pose(t,out) {
  const beat=t%25.4;
  const look=arc(beat,4.07,4.69,8.09,9.14);
  const nod=arc(beat,5.51,5.97,6.16,7.04);
  const pause=arc(beat,11.71,12.61,13.64,14.76);
  const release=arc(beat,8.62,9.23,9.36,10.36);
  out.set(.013*sin(t*.97)+.072*nod-.045*look+.052*pause,
    -.196*look+.025*sin(t*.52)+.043*pause+.018*release,
    .073*look-.021*pause+.013*sin(t*.68)-.021*release);
}
// Sample the same turn a fraction of a second earlier for tip inertia.
// The result is independent of frame rate and doesn't jump after a pause.
export function headMotion(t,bone,orientation,sway) {
  pose(t,angle);
  pose(t-.185,delayed);
  sway.set(53*(delayed.y-angle.y)+59*(delayed.z-angle.z)+.74*sin(1.57*t)+.32*sin(2.86*t),
    68*(angle.x-delayed.x)+.49*sin(2.43*t+.4),
    43*(delayed.z-angle.z)+.28*cos(1.78*t));
  turn.setFromEuler(angle);
  bone.quaternion.multiply(orientation).multiply(turn).multiply(inverse.copy(orientation).invert());
}
