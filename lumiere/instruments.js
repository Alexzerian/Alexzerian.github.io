import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const rad=Math.PI/180;
const cluster=[[-57,0,49],[57,0,49],[-126,27,22],[-151,-18,23],[126,27,22],[151,-18,23]];
const consoleDials=[-60,0,60];
const width=400,height=288;

function meterSheet(lit) {
  const canvas=document.createElement('canvas');
  canvas.width=width*3;
  canvas.height=height*3;
  const g=canvas.getContext('2d');
  g.scale(3,3);
  g.textAlign='center';
  g.textBaseline='middle';
  const ink=lit?'#dcffe8':'#f1f0ea', red='#f0523c';
  function box(x,y,w,h,color) {
    g.fillStyle=color;
    g.fillRect(x-w/2,y-h/2,w,h);
  }
  function label(text,x,y,size,color=ink,maxWidth=100) {
    g.font='bold '+size+'px Arial, sans-serif';
    g.fillStyle=color;
    g.fillText(text,x,y,maxWidth);
  }
  function disc(r,color) {
    g.beginPath();
    g.arc(0,0,r,0,Math.PI*2);
    g.fillStyle=color;
    g.fill();
  }
  function dial(x,y,r) {
    g.save();
    g.translate(x,y);
    g.scale(r/50,r/50);
    const shade=g.createRadialGradient(0,4,16,0,0,50);
    for(const [t,c] of [[0,'#32333a'],[.76,'#282a31'],[.95,'#0e1015'],[1,'#040408']])
      shade.addColorStop(t,c);
    disc(50,shade);
  }
  function scale(numbers,start,end,steps,size,limit=Infinity,maxWidth=100) {
    const count=steps*(numbers.length-1);
    for(let i=0;i<=count;i++) {
      const a=(start+(end-start)*i/count)*rad;
      const major=i%steps===0;
      const color=i>=limit*steps?red:ink;
      g.save();
      g.rotate(a);
      box(major?41:43,0,major?9:5,major?2.7:1.2,color);
      g.restore();
      if(major) {
        const y=i===0 ? size*(count>30 ? .7 : -.65) : 30*Math.sin(a);
        label(numbers[i/steps],30*Math.cos(a),y,size,color,maxWidth);
      }
    }
  }
  function needle(angle) {
    g.save();
    g.rotate(angle*rad);
    g.shadowColor='#000c';g.shadowOffsetY=3;g.shadowBlur=3;
    g.fillStyle=lit?'#ff773a':'#ff6327';
    g.beginPath();
    g.moveTo(-9.5,-2.3);g.lineTo(43,-.85);g.lineTo(43,.85);g.lineTo(-9.5,2.3);
    g.fill();
    g.restore();
    disc(7,'#0a0b10');
    disc(5.6,'#424349');
    disc(4.7,'#22232a');
    g.restore();
  }
  function counter(digits,y) {
    const w=digits.length*4.7;
    box(0,y,w+2,8,'#0b0c11');
    for(let i=0;i<digits.length;i++) {
      const x=(i+.5)*4.7-w/2, fraction=digits.length===4&&i===3;
      box(x,y,4.3,6.1,fraction?ink:'#2b2b2c');
      label(digits[i],x,y+.25,5.6,fraction?'#17181c':ink);
    }
  }

  box(200,144,400,288,'#12141a');
  box(200,75,386,148,'#1d1e24');
  const meter=i=>{
    const [x,y,r]=cluster[i];
    dial(200+x,77-y,r);
  };
  meter(0);
  scale([0,20,40,60,80,100,120,140,160,180],180,360,4,7.6,Infinity,8.9);
  counter('089632',-14);
  label('km/h',0,12,6.7);
  counter('3286',24);
  needle(lit?215:180);
  meter(1);
  g.beginPath();
  g.arc(0,0,40,340*rad,380*rad);
  g.lineWidth=10;
  g.strokeStyle='#b82422';
  g.stroke();
  scale([0,1,2,3,4,5,6,7,8,9,10],180,380,5,9,8);
  label('×1000r/min',0,-14,5.2);
  label('GT',0,18,7.5);
  label('R',0,26,13,red);
  needle(lit?225:180);

  const minor=[
    [['E','','½','','F'],'FUEL','',281],
    [[0,10,20,30,40,50],'FRONT TORQUE','kg-m',180],
    [['C','','','H'],'TEMP','',267],
    [[0,2,4,6,8],'OIL','kg/cm²',250]
  ];
  minor.forEach(([numbers,title,unit,running],i)=>{
    meter(i+2);
    scale(numbers,180,360,i===1?2:1,11);
    label(title,0,16,i===1?8:11);
    if(unit)label(unit,0,28,8.5);
    needle(lit?running:180);
  });
  box(200,105,34,13,'#08090e');
  box(200,105,31,10,'#192328');
  if(lit)label('21:32',200,105,9.5,'#9bffdc');
  for(const d of [-1,1]) {
    const x=200+d*114;
    for(let i=0;i<3;i++)box(x,85+i*12,10,8,'#101115');
    box(200+d*151,122,34,4,'#111217');
  }

  for(const d of [-1,1]) {
    box(104+d*47,180,89,34,'#090b10');
    for(let i=-2;i<=2;i++)box(104+d*47,180+5.7*i,85,2,'#373945');
    box(104+d*47,180,11,4,'#55575e');
  }
  const secondary=[
    [[8,12,16],'VOLT','V',303],
    [[70,90,110,130,150],'OIL TEMP','°C',244],
    [[-7,0,7],'BOOST','×100 mmHg',232]
  ];
  secondary.forEach(([numbers,title,unit,running],i)=>{
    dial(104+consoleDials[i],239,26);
    scale(numbers,180,360,4,10.5);
    label(title,0,15,10);
    label(unit,0,28,8);
    needle(lit?running:i===2?270:180);
  });
  for(const [i,c] of ['#15161d','#272936','#393a45','#555761'].entries())
    box(239+i*45,185,44,44,c);
  box(300,251,76,68,'#242631');
  label('NISSAN',300,251,10,'#676872');
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function instrumentGeometry() {
  const parts=[];
  function mount(frame,geometry,x,y,z,finish) {
    const geo=geometry.index?geometry.toNonIndexed():geometry;
    const {position:p,uv}=geo.attributes;
    for(let i=0;i<p.count;i++) {
      const u=Array.isArray(finish)?finish[0]+p.getX(i):239+45*finish;
      const v=Array.isArray(finish)?finish[1]-p.getY(i):185;
      uv.setXY(i,u/width,1-v/height);
    }
    parts.push(geo.translate(x,y,z).applyMatrix4(frame));
  }
  const basis=(x,y,z,tilt,yaw=0)=>new T.Matrix4().makeRotationY(-Math.PI/2)
    .premultiply(new T.Matrix4().makeRotationZ(-tilt))
    .premultiply(new T.Matrix4().makeRotationY(yaw))
    .setPosition(x,y,z);
  const pad=(w,h,d,r)=>new RoundedBoxGeometry(w,h,d,1,r);
  const relief=(shape,depth,r)=>new T.ExtrudeGeometry(shape,{
    depth,bevelThickness:r,bevelSize:r,bevelSegments:2,curveSegments:5
  });
  const rim=r=>new T.LatheGeometry([[r+2.6,0],[r+1.5,2.8],[r,2.6],[r-1,0]]
    .map(([a,b])=>new T.Vector2(a,b)),32).rotateX(Math.PI/2);
  const dash=basis(354,857,346,.37);
  const outline=new T.Shape();
  outline.moveTo(-178,-55);
  outline.quadraticCurveTo(-192,-55,-189,-31);
  outline.bezierCurveTo(-174,55,-122,64,-78,64);
  outline.lineTo(78,64);
  outline.bezierCurveTo(122,64,174,55,189,-31);
  outline.quadraticCurveTo(192,-55,178,-55);
  outline.closePath();
  const hood=relief(outline,150,5);
  const p=hood.attributes.position;
  for(let i=0;i<p.count;i++){
    const t=1-p.getZ(i)/150;
    p.setY(i,p.getY(i)*(1-.22*t)+12*t);
  }
  hood.computeVertexNormals();
  mount(dash,hood,0,0,-150,1);
  mount(dash,new T.ShapeGeometry(outline,9),0,0,5.4,[200,77]);
  for(const [x,y,r] of cluster)mount(dash,rim(r),x,y,5.4,0);

  const consoleFrame=basis(313,714,0,.24,.14);
  mount(consoleFrame,pad(211,129,246,9),0,20,-124,1);
  mount(consoleFrame,new T.PlaneGeometry(194,111),0,19,0,[104,220]);
  for(const x of consoleDials)mount(consoleFrame,rim(26),x,0,0,0);

  const wheel=basis(264.1,801.2,346.3,.384);
  const hub=(r,d)=>new T.CylinderGeometry(r,r,d,36).rotateX(Math.PI/2);
  mount(wheel,hub(45,36),0,-21,-6,0);
  mount(wheel,hub(42,13),0,-21,11,1);
  mount(wheel,hub(35,8),0,-21,18,2);
  mount(wheel,new T.CircleGeometry(30,36),0,-21,22.5,[300,251]);
  return mergeGeometries(parts).scale(.001,.001,.001);
}

let assembly;
export function fitInstruments(root,M,lit,envMap) {
  const map=meterSheet(lit);
  const material=new T.MeshStandardMaterial({
    map,roughness:.59,envMap,envMapIntensity:.78,
    ...(lit?{emissiveMap:map,emissive:0xffffff,emissiveIntensity:.76}:{})
  });
  M.detailMaterials.push(material);
  const instruments=new T.Mesh(assembly??=instrumentGeometry(),material);
  instruments.name='R32 instruments';
  root.add(instruments);
}
