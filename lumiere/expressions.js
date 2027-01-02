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
export function actingShapes(body,press=false){
  const g=body.geometry,fit=g.attributes.fitting;
  const keys=['mouthSmileLeft','mouthSmileRight','cheekSquintLeft','cheekSquintRight',
    'browInnerUp','browOuterUpLeft','browOuterUpRight','browDownLeft','browDownRight'];
  if(press)keys.push('mouthPressLeft','mouthPressRight');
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

export function companionPerformance(body,gaze,blink,head,face){
  const a=actingShapes(body);
  const local=new T.Matrix4(),line=new T.Vector3(),toward=new T.Vector3(),centre=new T.Vector3();
  return (t,otherEyes)=>{
    const beat=t%25.4;
    // Break eye contact on a blink. Vary the hold and reopening times, and
    // give each lid a short lead rather than mirroring the same keyframes.
    const shut=q=>Math.max(lid(q,1.85,.169),.87*lid(q,3.99,.159),
      lid(q,8.41,.208),lid(q,11.69,.142),lid(q,15.96,.183),.73*lid(q,16.36,.143),
      lid(q,20.91,.165),lid(q,24.24,.138));
    const left=shut(beat),right=shut(beat-.009);
    const lift=arc(beat,4.79,6.18,6.67,9.44);
    const cheek=arc(beat,4.91,6.06,6.53,8.89);
    const response=arc(beat,6.57,7.29,7.34,8.74);
    const cue=arc(beat,3.93,4.47,4.67,5.92);
    const settle=arc(beat,16.4,17.55,17.93,19.64);
    const raise=.331*cue+.068*lift+.176*settle+.041*(1+sin(1.27*t))+.048;
    const split=.078*cue-.098*settle+.024*cos(1.21*t);
    const focus=arc(beat,11.44,12.1,12.9,14.4);
    const soften=arc(beat,19.27,20.11,20.64,22.25);
    // One corner starts the smile, the other follows. It reaches the
    // cheeks before the nod and lingers briefly after looking away.
    const rest=(.57+.28*sin(.96*t)+.15*cos(.67*t))*(1.-lift)*(1.-focus);
    a[0]=.28*arc(beat,5.04,6.39,6.62,9.64)+.062*response+.039*soften+.047*rest;
    a[1]=.337*lift+.044*response+.085*soften+.094*rest;
    a[2]=.256*cheek+.061*response;
    a[3]=.283*cheek+.042*response;
    a[4]=raise*.7;
    a[5]=Math.max(0,raise+split);
    a[6]=Math.max(0,raise-split);
    a[7]=.15*focus;
    a[8]=.104*focus;

    // Aim at a point on the street, then at the other sitter. Bring that
    // direction into the moving head frame so the pupils hold through a nod.
    const shift=glance(beat,3.91,8.33);
    const down=glance(beat,8.34,9.82)+glance(beat,11.63,13.93);
    const drift=glance(beat,1.8,3.91)-glance(beat,15.91,18.29)+.86*glance(beat,20.86,22.74);
    const refix=glance(beat,4.97,5.74)-.78*glance(beat,6.71,7.83);
    line.set(-.065-.052*drift+.082*down,.078-.182*down-.019*drift,1).normalize();
    if(shift && otherEyes){
      centre.set(0,672.8,106.18).applyMatrix4(head.matrixWorld);
      otherEyes.getWorldPosition(toward).sub(centre).normalize();
      line.lerp(toward,shift);
    }
    line.transformDirection(local.copy(head.matrixWorld).invert());
    // Soft limit keeps the iris inside the corner during the large saccade.
    const x=12.35*line.x,y=11.6*line.y;
    const h=x/Math.pow(1+(x/6.12)**4,.25)-.213*refix+.028*sin(2.83*t);
    const v=y+.19*refix+.04*sin(2.61*t)-.32-.35*shift;
    const droop=.097-.027*cue+.045*cheek+.062*focus-.049*(v-1.2);
    const squint=.159+.266*cheek+.062*response+.071*focus;
    const close=(rest,k)=>rest+(1-rest)*k;
    blink.value.set(close(droop,left),close(droop+.023,right),
                    close(squint,left),close(squint+.032*cheek,right));
    gaze.set(h,v,cheek,.5*(blink.value.x+blink.value.y));
    const ease=(.31+.104*sin(1.34*t-.87)+.51*cue+.49*focus+.36*settle)*(1.-lift);
    face.set(cheek,raise-.4*focus,split,ease);
  };
}

const inverse=new T.Quaternion(), angle=new T.Euler(0,0,0,'YXZ'),turn=new T.Quaternion();
const delayed=new T.Euler(0,0,0,'YXZ');
function pose(t,out) {
  const beat=t%25.4;
  const look=arc(beat,4.012,4.91,7.89,8.93);
  const follow=arc(beat,4.63,5.57,6.96,8.45);
  const nod=arc(beat,5.52,5.98,6.07,6.88);
  const pause=arc(beat,11.71,12.61,13.64,14.76);
  const release=arc(beat,8.36,8.91,9.34,10.43);
  const turnBack=arc(beat,16.19,17.34,18.14,19.9);
  out.set(-.027+.019*sin(t*.97)+.063*nod-.037*look+.086*pause+.053*release-.027*turnBack,
    -.357*look-.058*follow+.024*sin(t*.52)+.046*pause+.049*release+.073*turnBack,
    .046*look+.047*follow-.036*pause+.024*sin(t*.68)-.039*release-.043*turnBack);
}
// Sample the same turn a fraction of a second earlier for tip inertia.
// The result is independent of frame rate and doesn't jump after a pause.
export function headMotion(t,bone,orientation,sway,sample=pose) {
  sample(t,angle);
  sample(t-.185,delayed);
  sway.set(53*(delayed.y-angle.y)+59*(delayed.z-angle.z)+.74*sin(1.57*t)+.32*sin(2.86*t),
    68*(angle.x-delayed.x)+.49*sin(2.43*t+.4),
    43*(delayed.z-angle.z)+.28*cos(1.78*t));
  turn.setFromEuler(angle);
  bone.quaternion.multiply(orientation).multiply(turn).multiply(inverse.copy(orientation).invert());
}
