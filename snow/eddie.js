import {articulate} from './speech.js?v=5';
import {bendSleeve} from './seams.js?v=5';
import * as T from 'three';
import {clothing} from './tailor.js?v=5';
import {colorsFor,riders} from './roster.js?v=5';
import {createHead} from './eddie-head.js?v=5';
import {ease} from './motion.js?v=5';
const {PI,sin,cos,min,max,abs,sqrt}=Math;
const V=T.Vector3, mix=T.MathUtils.lerp;
export function createAthlete(index=0,alternate=0) {
  const profile=colorsFor(riders[index],alternate);
  const rig=clothing(profile,alternate);
  const {root,hips,board,limbs,torso}=rig;
  const head=createHead(index);
  head.name='Head';root.add(head);
  // Riders with uncovered eyes blink independently. The two intervals
  // have different lengths and the upper lid closes faster than it opens.
  const expression=head.children[0].morphTargetInfluences;
  const glance=3.62+.216*((index*7)%8);
  function blink(time){
    if(!index||!expression||!root.visible)return;
    const t=(time+index*3.173)%(glance*1.93);
    const phase=t>glance?t-glance:t;
    expression[0]=phase<.18?ease(phase,0,.068)*(1-ease(phase,.086,.18)):0;
  }
  root.name=profile.name;
  root.scale.setScalar(profile.height);
  // Solve both segments in the local space of the feet or torso. Keeping a
  // preferred pole direction prevents knee pops at full extension.
  const down=new V(0,-1,0),along=new V(),pole=new V(),dir=new V(),mid=new V(),a=new V(),b=new V();
  const frame=new T.Quaternion(),inv=new T.Quaternion(),vertical=new V(0,1,0);
  function segment(mesh,p,q,len) {
    dir.subVectors(q,p);
    mesh.position.copy(p);
    mesh.scale.y=dir.length()/len;
    mesh.quaternion.setFromUnitVectors(down,dir.normalize().applyQuaternion(inv)).premultiply(frame);
  }
  function chain(top,low,l,m,yaw) {
    frame.setFromAxisAngle(vertical,yaw);inv.copy(frame).invert();
    along.subVectors(b,a);
    const d=min(l+m,max(.095,along.length()));
    along.normalize();
    pole.addScaledVector(along,-pole.dot(along)).normalize();
    const forward=(l*l-m*m+d*d)/(2*d);
    mid.copy(a).addScaledVector(along,forward).addScaledVector(pole,sqrt(max(0,l*l-forward*forward)));
    segment(top,a,mid,l);segment(low,mid,b,m);
  }
  const presentHand=new V(),tucked=new V(),offset=new V(),gripPoint=new V();
  const stance=[.273,.214,.165,.256,.36,.235,.153,.263,.282,.164,.25,.29][index];
  function idle(time,focus=1,present=0,portrait=0) {
    board.visible=false;
    board.position.set(0,0,0);board.rotation.set(0,0,0);
    const t=time+index*2.55,a1=sin(t*2.26),a2=cos(t*2.26);
    const groove=sin(t*4.52+.6),beat=.5+.5*groove;
    const sits= [1,4,6].includes(index)?1:0;
    const low= [8,11].includes(index)?1:0;
    const sit=sits*(1-ease(focus,.06,.74))*(1-present);
    const rest=low*(1-ease(focus,.1,.83))*(1-present);
    const bob=(index===0?.057:.025)*mix(beat,.5,.73*portrait);
    const sway=(1-present)*(.04+focus*.07)*a1;
    const turn=(.17*a2-.39)*focus+.14*a1;
    const salute=focus*(1-portrait)*(.5+.5*sin(t*2.08-.5))**4;
    hips.position.set(sway+.04*present,.976-bob-.351*sit-.725*rest,.036+.425*sit+.13*rest);
    hips.rotation.set(0,.42*turn-.45*present,0);
    torso.position.copy(hips.position);
    torso.rotation.set(.03-.14*sit-.15*rest-.045*beat+.265*present,
      turn*.94-.31*present,-.066*a1+.16*present,'ZXY');
    head.position.set(0,.541,-.041).applyQuaternion(torso.quaternion).add(torso.position);
    head.rotation.set(.045+.045*sin(t*4.52)+.047*present,.14*a2+.07*turn+.22*present,.047*sin(t*2.26+.5)-.05*present,'ZXY');
    if(index){
      head.rotation.x-=.052+.022*present;
      head.rotation.y+=.037*sin(t*1.27)*focus;
      blink(time);
    }
    head.scale.setScalar(1.11);
    for(const {s,thigh,calf,boot,upper,lower} of limbs){
      const wide=mix(stance,.285,present);
      const shift=rest?-.3*rest:0;
      boot.position.set(s*(wide-.125*rest),.005,s*.091-.12*sit+shift);
      boot.rotation.set(-sit*.14,-s*.245+s*.032*a1,s*.14*rest);
      a.set(s*.102,-.066,0).applyQuaternion(hips.quaternion).add(hips.position);
      b.copy(boot.position);b.y+=.138;
      pole.set(s*(.34+rest*6),0,-1);
      chain(thigh,calf,.424,.427,-s*.155);
      a.set(s*.159*profile.girth,.403,0).applyQuaternion(torso.quaternion).add(torso.position);
      const wave=max(0,s*a1), side=wave*.19*focus;
      let dx=.116+side,dy=-.502+.12*wave-.012*a2,dz=-.124-.105*wave;
      if(index===0) {
        dx=.125+.133*wave;
        dy=-.457+.232*wave+.058*groove;
        dz=-.184-.135*a2-.196*wave;
        if(s<0) {dy+=.64*salute;dx+=.066*salute;dz-=.08*salute}
      }else if(index===2||index===3||index===9) {
        if(s===1){dx=.055;dy=-.355;dz=-.035}
        else {dx=.192+.136*a2;dy+=.85*salute;dz=-.24}
      }else if(index===7||index===10){
        dx+=.084;dy+=.14*salute;dz=-.152-.15*salute;
      }else if(index===5){dy=-.155+.09*a2;dz=-.354;dx=-.09}
      b.copy(a).add(offset.set(s*dx,dy,dz));
      if(sit)b.lerp(tucked.set(.19*s,.785,-.022),sit);
      if(rest)b.lerp(tucked.set(.26*s,.375,-.285),rest);
      presentHand.copy(a).add(offset.set(s*(s<0?.452:.32),s<0?-.098:-.322,s<0?-.286:.05));
      b.lerp(presentHand,present);
      pole.set(s*.64,-.78,.24);
      chain(upper,lower,.309,.299,torso.rotation.y);
      if(index&&root.visible)bendSleeve(upper,lower);
    }
  }
  function pose({time=0,turn=0,crouch=0,air=0,grab=0,land=0,speed=0,grind=0,
    grabType='Indy',brace=0,fall=0,release=0}={}) {
    blink(time);
    board.visible=true;
    const pace=min(1,speed/23),rock=.016*sin(time*3.6)*pace;
    const toss=ease(release,0,.24)*(1-ease(release,.754,.995));
    const bend=min(1,.78*crouch+.29*air+.8*grab+.84*land+.18*abs(turn)+.25*grind+brace*.65+toss*.71);
    const tail=grabType==='Tail Grab';
    hips.position.set(.074+.083*turn+.077*bend-.14*toss,.942-.268*bend-.129*grab+.015*sin(time*2.6)+.1*toss,
      -.046*pace+rock+.141*grab*(tail?1:-.6));
    hips.rotation.set(0,1.48-.15*turn,0);
    torso.position.copy(hips.position);
    torso.rotation.set(-.12-.13*pace-.28*bend+.12*grab+.29*toss,
      .973-.29*turn-.13*air+.035*sin(time*2.8)-.57*brace+.38*grab,
      .14-.42*turn*(1-grab)+.52*grab+.046*pace+.32*toss,'ZXY');
    head.position.set(0,.54,-.051).applyQuaternion(torso.quaternion).add(torso.position);
    head.rotation.set(-.026-.12*pace+.038*sin(time*1.9)-.36*toss,.13-.55*turn+.67*grab+.91*toss,.052-.19*turn+.28*grab,'ZXY');
    // Boots leave the bindings. The hand tracks a point on the moving deck,
    // so the same motion works under every spin, flip and camera angle.
    const style=index%3,rotation=(index%2?1:-1)*2*PI*ease(release,.191,.814);
    const arc=sin(PI*release);
    const rise=ease(release,.08,.27)*(1-ease(release,.73,.922));
    const roll=style===0?-1.8:style===1?-1.38:-1.55;
    const offsetZ=style===0?-.24-.29*sin(rotation):style===1?-.4:-.2;
    board.rotation.set(style===2?-rotation:rotation,
      (style===0?.115:style===1?.035:-.115)*toss,roll*rise,'YXZ');
    board.position.set(-.671*toss,(.54+arc*.28+(style===1?.11:-.12)*cos(rotation))*rise,offsetZ*toss);
    gripPoint.set(.01,.145,-.004).applyQuaternion(board.quaternion).add(board.position);
    for(const {s,thigh,calf,boot,upper,lower} of limbs){
      const kick=style===0?.313:.235;
      boot.position.set(.012+(.077+.04*s)*toss,.028+(kick-.094*s)*toss,s*(.276+.097*toss));
      boot.rotation.set(-s*.42*toss,PI/2-s*.21-.32*toss,.33*toss);
      a.copy(hips.position);a.z-=s*.11;a.y-=.065;
      b.set(.026+(.077-.04*s)*toss,.167+(kick+.094*s)*toss,-s*(.276+.097*toss));
      pole.set(-1,0,-s*.29);
      chain(thigh,calf,.424,.427,PI/2-s*.19);
      a.set(s*.164*profile.girth,.404,0).applyQuaternion(torso.quaternion).add(torso.position);
      const lift=air*.175+grind*.26+abs(turn)*.09-s*turn*.123;
      b.copy(a).add(offset.set(-.118+s*.116-lift*.55,-.488+lift,-s*(.216+lift*.78)));
      if(grab>0) {
        if((tail&&s<0)||(!tail&&s>0))b.lerp(tucked.set(grabType==='Melon'?.117:-.118,.11,tail?.578:-.33),grab);
        else b.y+=grab*.38;
      }
      if(brace)b.lerp(tucked.set(s*.33,.97,-.615),brace);
      if(toss){
        if(s===1)b.lerp(gripPoint,toss);
        else b.lerp(tucked.set(.141,1.22+.095*arc,.414),toss);
      }
      pole.set(s*.49,-.38,.27-s*.485);
      chain(upper,lower,.309,.297,torso.rotation.y);
      if(index&&root.visible)bendSleeve(upper,lower);
    }
  }
  function dispose(){
    const materials=new Set();
    root.traverse(o=>{if(o.isMesh&&!o.userData.deckShared){o.geometry.dispose();materials.add(o.material)}});
    for(const m of materials)m.dispose();
    root.removeFromParent();
  }
  function talk(clip){if(index===0)articulate(head,clip)}
  idle(0);
  return {...rig,head,idle,pose,talk,dispose};
}
