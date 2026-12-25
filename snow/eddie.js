import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deck } from './rider.js?v=4';
import { createHead } from './eddie-head.js';

const V=T.Vector3, {PI,sin,cos,abs,min,max,sqrt}=Math;
const red=0xd42b3d,blue=0x3982c1,navy=0x223564,purple=0x69459c;
const cream=0xfff3c8,plum=0x412659,lemon=0xffd42b;

// The orange print wraps the sleeves and the open camp shirt. Reserve
// a plain white swatch so solid trim can share the same material.
function shirtPrint() {
  const c=document.createElement('canvas');
  c.width=c.height=512;
  const g=c.getContext('2d');
  g.fillStyle='#ffcd67'; g.fillRect(0,0,512,512);
  for(let i=-1;i<=8;i++) for(let j=-1;j<=8;j++) {
    const x=32+i*64, y=32+j*64;
    g.fillStyle=(i+j)%2?'#ffe496':'#ffad2e';
    g.beginPath();g.roundRect(x-31,y-31,62,62,14);g.fill();
    g.fillStyle=(i+j)%2?'#ff9718':'#dc500e';
    g.beginPath();g.arc(x,y,29,0,2*PI);g.fill();
    g.fillStyle=(i+j)%2?'#ed6516':'#f88613';
    g.beginPath();g.arc(x+7,y-6,20,0,2*PI);g.fill();
    g.fillStyle='#fff2af';
    g.beginPath();g.arc(x+11,y-11,7,0,2*PI);g.fill();
  }
  g.fillStyle='white';g.fillRect(0,0,26,26);
  const texture=new T.CanvasTexture(c);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

export function createEddie() {
  const root=new T.Group();
  root.name='Eddie Wachowski';
  const fabric=new T.MeshStandardMaterial({map:shirtPrint(),vertexColors:true,roughness:.78});
  const kit=new T.MeshStandardMaterial({vertexColors:true,roughness:.4});
  let batch=[];
  function add(geo,tint,x=0,y=0,z=0,rx=0,ry=0,rz=0,pattern=false) {
    const g=geo.index?geo.toNonIndexed():geo;
    const n=g.attributes.position.count;
    if(tint!==null) {
      const color=new T.Color(tint), a=new Float32Array(n*3);
      for(let i=0;i<n;i++)color.toArray(a,i*3);
      g.setAttribute('color',new T.BufferAttribute(a,3));
    }
    if(!pattern) {
      const uv=new Float32Array(n*2);
      for(let i=0;i<n;i++){uv[2*i]=.024;uv[2*i+1]=.976}
      g.setAttribute('uv',new T.BufferAttribute(uv,2));
    }
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    batch.push(g);
  }
  const box=(color,x,y,z,w,h,d,r,...ang)=>add(new RoundedBoxGeometry(w,h,d,1,r),color,x,y,z,...ang);
  const puff=(color,x,y,z,w,h,d,...ang)=>add(new T.SphereGeometry(1,16,10).scale(w,h,d),color,x,y,z,...ang);
  const cord=(color,r,points)=>add(new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length*2,r,6,false),color);
  function part(name,mat=fabric) {
    const mesh=new T.Mesh(mergeGeometries(batch),mat);
    mesh.name=name; mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh); batch=[];
    return mesh;
  }
  function shape(rows,tint,repeat=0) {
    const n=24,position=[],uv=[],index=[];
    for(let i=0;i<rows.length;i++) {
      const [y,w,d=w]=rows[i];
      for(let j=0;j<=n;j++) {
        const a=j*2*PI/n;
        const fold=.003*sin(7*a+14*y)*cos(y*7);
        position.push((w+fold)*sin(a),y+.003*sin(a*4+9*y),(d+fold)*cos(a));
        uv.push(j/n*repeat+.06,y*1.35+.12);
        if(j&&i) {
          const b=position.length/3-1;
          index.push(b-n-2,b-n-1,b-1,b-n-1,b,b-1);
        }
      }
    }
    const end=(rows.length-1)*(n+1);
    for(let i=2;i<n;i++)index.push(0,i,i-1,end,end+i-1,end+i);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(index); g.computeVertexNormals();
    add(g,tint,0,0,0,0,0,0,repeat>0);
  }

  add(deck([0x36d5d1,0xef239f,cream,lemon,0x9e309e,0x381547]),null);
  for(const side of [-1,1]) {
    const z=side*.286;
    const foot=(color,x,y,w,h,d,r)=>box(color,x,y,z,w,h,d,r,0,-side*.24);
    foot(plum,-.019,.045,.29,.055,.144,.02);
    foot(cream,-.019,.072,.288,.025,.149,.012);
    foot(navy,-.019,.11,.276,.086,.144,.033);
    foot(red,.028,.159,.16,.145,.125,.034);
    foot(cream,.126,.142,.029,.196,.13,.012);
    for(const x of [-.101,-.022])foot(lemon,x,x<-.05?.13:.161,.035,.065,.156,.012);
    const peaceZ=.528*side;
    add(new T.TorusGeometry(.087,.011,6,26),cream,0,.019,peaceZ,PI/2);
    box(cream,0,.019,peaceZ,.018,.006,.18,.002);
    for(const a of [-1,1])box(cream,a*.03,.019,peaceZ+.03*side,.017,.006,.086,.002,0,a*side*.7854);
  }
  part('Peace deck and bindings',kit);
  puff(blue,0,-.01,0,.183,.123,.125);
  const hips=part('Jeans');

  shape([[-.1,.19,.132],[-.088,.194,.136],[-.056,.183,.128],[.015,.184,.128],
    [.043,.166,.127],[.08,.171,.12],[.159,.158,.11],[.225,.164,.114],[.295,.178,.125],
    [.364,.19,.123],[.408,.201,.118],[.45,.169,.106],[.475,.097,.087]],0xffffff,1.5);
  shape([[.43,.067],[.5,.063],[.615,.065]],0xefaa78);
  puff(purple,0,.413,-.091,.089,.069,.039);
  for(const s of [-1,1]){
    box(0xfda52b,.065*s,.421,-.113,.059,.115,.019,.008,-.17,0,-.42*s);
    box(0xc96714,.073*s,.418,-.119,.007,.105,.007,.002,-.18,0,-.42*s);
    box(0xe76915,.096*s,.298,-.113,.092,.082,.014,.008,-.055,-.29*s);
    box(0xffbd34,.096*s,.315,-.121,.09,.022,.012,.004,-.055,-.29*s);
  }
  const seam=[[-.09,.138],[.01,.131],[.081,.124],[.151,.115],[.22,.118],[.3,.13],[.356,.128]];
  cord(0xef881e,.009,seam.map(([y,z])=>new V(0,y,-z)));
  for(const [y,z] of seam.filter((_,i)=>i%2===0))puff(cream,0,y,-z-.009,.009,.009,.004);
  const torso=part('Printed shirt');
  const head=createHead();
  head.traverse(o=>{if(o.isMesh)o.castShadow=true});
  root.add(head);

  function jeans(rows,s,name) {
    shape(rows,blue);
    for (const t of [-1,1]) {
      const points=rows.map(([y,w])=>new V(t*.018,y,s*(w+.001)));
      cord(t===1?cream:0xafdaf2,.009,points);
    }
    return part(name);
  }
  const limbs=[-1,1].map(s=>{
    const thigh=jeans([[-.47,.069],[-.444,.099],[-.393,.09],[-.321,.1],[-.24,.094],
      [-.15,.105],[-.07,.11],[-.021,.101],[.051,.082]],s,'Trouser leg');
    const calf=jeans([[-.451,.097],[-.442,.116],[-.402,.111],[-.37,.12],[-.343,.103],
      [-.302,.099],[-.238,.081],[-.135,.083],[-.06,.095],[-.035,.089],[.001,.099],[.048,.073]],s,'Flared cuff');
    shape([[-.35,.052],[-.307,.063],[-.28,.056],[-.218,.063],[-.134,.061],[.012,.055]],purple);
    shape([[-.205,.083],[-.195,.085],[-.141,.08],[-.034,.094],[.019,.088],[.055,.068],[.08,.031]],0xffffff,.75);
    shape([[-.208,.084],[-.197,.085]],0xed6c17);
    const sleeve=part('Short sleeve');
    shape([[-.285,.042],[-.255,.051],[-.215,.049],[-.148,.058],[-.071,.064],[-.032,.06],[.026,.057]],purple);
    shape([[-.302,.052],[-.245,.056],[-.218,.051]],red);
    shape([[-.25,.056],[-.24,.057]],cream);
    puff(red,0,-.332,0,.052,.085,.049);
    puff(plum,0,-.381,0,.049,.044,.045);
    puff(red,-.044,-.326,-s*.02,.025,.05,.025,0,0,-.35);
    const glove=part('Glove and undershirt');
    return {s,thigh,calf,sleeve,glove};
  });

  // Solve two links around a preferred bend direction, so the knees stay
  // over the bindings and the hand reaches the edge during a grab.
  const down=new V(0,-1,0),along=new V(),pole=new V(),dir=new V(),mid=new V(),a=new V(),b=new V();
  function segment(o,p,q,len) {
    dir.subVectors(q,p);
    o.position.copy(p);
    o.scale.y=dir.length()/len;
    o.quaternion.setFromUnitVectors(down,dir.normalize());
  }
  function chain(top,low,l,m) {
    along.subVectors(b,a);
    const d=min(l+m,max(.001,along.length()));
    along.normalize();
    pole.addScaledVector(along,-pole.dot(along)).normalize();
    const forward=(l*l-m*m+d*d)/(2*d);
    mid.copy(a).addScaledVector(along,forward).addScaledVector(pole,sqrt(max(0,l*l-forward*forward)));
    segment(top,a,mid,l);segment(low,mid,b,m);
  }
  const edge=new V(-.153,.086,.392);
  function pose({time=0,turn=0,crouch=0,air=0,grab=0,land=0,speed=0,grind=0,menu=false}={}) {
    const pace=min(1,speed/23), rock=.016*sin(time*3.6)*pace;
    const bend=min(1,.78*crouch+.29*air+.8*grab+.84*land+.18*abs(turn)+.25*grind);
    hips.position.set(.084+.083*turn+.036*bend,.887-.251*bend-.134*grab+.01*sin(time*2.6),-.046*pace+rock);
    hips.rotation.y=1.36-.15*turn;
    torso.position.copy(hips.position);
    torso.rotation.set(-.085-.12*pace-.17*bend+.69*grab,
      .97-.3*turn-.13*air+.034*sin(time*2.8), .15-.48*turn*(1-grab)+.56*grab,'ZXY');
    head.position.set(0,.536,-.046).applyQuaternion(torso.quaternion).add(torso.position);
    head.rotation.set(-.023-.13*pace+.045*sin(time*1.9),menu?1.82+.11*sin(time*1.36):.13-.55*turn+.67*grab,.052-.21*turn+.28*grab,'ZXY');
    for(const {s,thigh,calf,sleeve,glove} of limbs) {
      a.copy(hips.position);a.z+=s*.111;
      b.set(.036,.152,s*.285);
      pole.set(-1,0,s*.24);chain(thigh,calf,.439,.427);
      a.set(-s*.183,.409,0).applyQuaternion(torso.quaternion).add(torso.position);
      const lift=air*.19+grind*.28+abs(turn)*.09+s*turn*.115;
      b.copy(a).add(dir.set(-.13-s*.1-lift*.55,-.508+lift,s*(.225+lift*.74)));
      if(s>0)b.lerp(edge,grab);
      pole.set(.21,.04,s*.54); chain(sleeve,glove,.309,.345);
    }
  }
  pose();
  return {root,pose};
}
