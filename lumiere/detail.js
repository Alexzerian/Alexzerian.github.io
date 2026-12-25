import * as T from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {fitTrim} from './trim.js';

const pi = Math.PI, half = pi/2;
const block = (w,h,d,r=.002) => new RoundedBoxGeometry(w,h,d,1,r);
const ring = (r,t) => new T.TorusGeometry(r,t,8,48).rotateY(half);
const turned = (profile,dir) => new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64).rotateZ(-dir*half);

function texture(w,h,draw) {
  const c = document.createElement('canvas');
  c.width=w; c.height=h;
  draw(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

const headGlass = texture(800,228,(g,w,h)=>{
  const strip = g.createLinearGradient(0,0,0,h);
  for(const [y,col] of [[0,'#363d48'],[.08,'#b7cad9'],[.19,'#f2faff'],[.42,'#627388'],[.49,'#f1f5ff'],
    [.51,'#354454'],[.72,'#a4b0c0'],[.86,'#e1e8ec'],[1,'#24334c']]) strip.addColorStop(y,col);
  g.fillStyle=strip; g.fillRect(0,0,w,h);
  g.save();
  g.translate(208,118);
  g.scale(1.66,.85);
  const cup=g.createRadialGradient(0,0,4,0,0,104);
  for(const [stop,col] of [[0,'#101523'],[.15,'#f2f7ff'],[.24,'#687384'],[.42,'#526171'],
    [.62,'#718596'],[.82,'#e0edf9'],[.95,'#758393'],[1,'#121a24']]) cup.addColorStop(stop,col);
  g.fillStyle=cup;g.beginPath();g.arc(0,0,104,0,2*pi);g.fill();
  g.restore();
  for(let i=0;i<24;i++) {
    const x=i*14+35;
    const rib=g.createLinearGradient(x,0,x+14,0);
    rib.addColorStop(0,'#111827bb');rib.addColorStop(.39,'#272b3944');
    rib.addColorStop(.5,'#e7f8ff77');rib.addColorStop(.8,'#ffffff00');
    g.fillStyle=rib;g.fillRect(x,13,14,h-26);
  }
  for (let i=0;i<96;i++) {
    const x=i*8.5, d=Math.sin(i*2.1)*3;
    g.fillStyle='#27334275'; g.fillRect(x,8,2,h-15);
    g.fillStyle='#ffffff80'; g.fillRect(x+3,26+d,3,68);
    g.fillRect(x+3,132+d,3,61);
  }
  for(const x of [361,643,692]){
    g.fillStyle='#1c202dd9';g.fillRect(x,2,6,h-4);
    g.fillStyle='#f7ffffdc';g.fillRect(x+7,3,4,h-6);
  }
  g.strokeStyle='#161b21';g.lineWidth=13;g.strokeRect(1,1,w-2,h-2);
  g.globalCompositeOperation='destination-out';
  const hole=g.createRadialGradient(505,114,78,505,114,117);
  hole.addColorStop(0,'#000f');hole.addColorStop(1,'#0000');
  g.fillStyle=hole;g.fillRect(380,0,250,h);
});

const projectorCore = texture(64,128,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,0,h);
  for(const [stop,col] of [[0,'#03050b'],[.25,'#22344b'],[.4,'#556782'],[.52,'#101827'],[.77,'#172339'],[.88,'#bde7ff'],[.96,'#586c7b'],[1,'#090d17']])
    grad.addColorStop(stop,col);
  g.fillStyle=grad;
  g.fillRect(0,0,w,h);
});

const amber = texture(256,112,(g,w,h)=>{
  const lens=g.createRadialGradient(122,64,3,121,54,109);
  for (const [p,c] of [[0,'#ffd379'],[.24,'#ff9629'],[.68,'#f56b0e'],[1,'#913309']]) lens.addColorStop(p,c);
  g.fillStyle=lens;g.fillRect(0,0,w,h);
  g.fillStyle='#280e0770';g.fillRect(0,58,w,5);g.fillRect(0,89,w,4);
  for(let x=2;x<w;x+=6) {
    g.fillStyle='#5d1d094f';g.fillRect(x,0,2,h);
    g.fillStyle='#ffdfae66';g.fillRect(x+2,7,1,h-15);
  }
  for(let j=0;j<3;j++){
    const y=10+27*j;
    for(let x=3;x<260;x+=12) {
      g.fillStyle=Math.cos(x*.28+j*8)>.2?'#ffefc688':'#63180953';
      g.fillRect(x,y,5,4);
    }
  }
  g.strokeStyle='#211d20';g.lineWidth=8;g.strokeRect(0,0,w,h);
});

const garnet = texture(256,256,(g,w,h)=>{
  const lamp=g.createLinearGradient(0,h,0,0);
  for(const [p,c] of [[0,'#3d0306'],[.19,'#791114'],[.3,'#d32724'],[.47,'#ff392c'],
    [.56,'#d61b1b'],[.66,'#7c090a'],[.78,'#500506'],[1,'#941013']]) lamp.addColorStop(p,c);
  g.fillStyle=lamp;g.fillRect(0,0,w,h);
  g.globalCompositeOperation='screen';
  for(const [y,thickness,color] of [[31,2,'#db280f60'],[86,3,'#ff56399a'],[161,1,'#ff846011'],[184,2,'#ff57323a']]){
    g.fillStyle=color; g.fillRect(0,y,w,thickness);
  }
  for(const x of [39,139]) {
    const wash=g.createRadialGradient(x,114,0,x,114,60);
    wash.addColorStop(0,'#ff776377'); wash.addColorStop(.5,'#fc3b2232'); wash.addColorStop(1,'#65000000');
    g.fillStyle=wash; g.fillRect(0,0,w,h);
  }
  g.fillStyle='#ffb09a70';g.beginPath();g.ellipse(59,187,26,7,-.065,0,2*pi);g.fill();
  g.fillStyle='#ffefcec8';g.beginPath();g.ellipse(53,188,9,3,-.065,0,2*pi);g.fill();
  g.fillStyle='#ff85635b';g.beginPath();g.ellipse(185,70,33,5,.04,0,2*pi);g.fill();
});

const rows=18;
const cooling=texture(1536,rows*32,(g,w,h)=>{
  g.fillStyle='#27262a';g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=32){
    g.beginPath();
    for(let x=-4;x<w;x+=8){
      g.moveTo(x,y+30);g.lineTo(x+4,y+3);g.lineTo(x+8,y+30);
    }
    g.strokeStyle='#807e7a';g.lineWidth=1.5;g.stroke();
    const tube=g.createLinearGradient(0,y,0,y+32);
    for(const [s,c] of [[0,'#787672'],[.08,'#fffdf5'],[.21,'#d0ceca'],[.30,'#727171'],
      [.34,'#0d0c0de6'],[.55,'#110e1000'],[.85,'#ffffff0f'],[1,'#1a1718ad']])tube.addColorStop(s,c);
    g.fillStyle=tube;g.fillRect(0,y,w,32);
  }
  g.save();
  g.translate(173,273);
  g.transform(4,0,-1.14,4,0,0);
  g.fillStyle='#100f14de';
  g.fill(new Path2D('M0 40V0H44Q57 0 57 12V40H38V13Q38 10 34 10H19V40Z M64 0H83V40H64Z '+
    'M145 0V10H112Q108 10 108 12Q108 14 113 14L132 16Q147 17 147 28Q147 40 132 40H89V30H123Q128 30 128 28Q128 26 124 26L104 24Q89 23 89 12Q89 0 104 0Z '+
    'M154 40V0H228Q242 0 242 13V40H223V14Q223 10 219 10H207V40H189V10H173V40Z'));
  g.fillStyle='#ad0811d5';
  g.fill(new Path2D('M265 0H292Q309 0 309 15V25Q309 40 292 40H265Q248 40 248 25V15Q248 0 265 0Z '+
    'M273 10Q267 10 267 16V24Q267 30 273 30H284Q290 30 290 24V16Q290 10 284 10Z'),'evenodd');
  g.restore();
  for(let y=0;y<h;y+=32){
    g.fillStyle='#fffce653';g.fillRect(0,y+1,w,2);
    g.fillStyle='#211b2063';g.fillRect(0,y+11,w,4);
  }
  const fade=g.createLinearGradient(0,0,w,0);
  for(const [t,c] of [[0,'#080709a0'],[.08,'#130e0b1c'],[.55,'#130e0b00'],[.94,'#100d0c22'],[1,'#09080ab0']])fade.addColorStop(t,c);
  g.fillStyle=fade;g.fillRect(0,0,w,h);
  const shade=g.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,'#090811c2');shade.addColorStop(.35,'#09081100');
  shade.addColorStop(.87,'#09081100');shade.addColorStop(1,'#0908119e');
  g.fillStyle=shade;g.fillRect(0,0,w,h);
});

const reverseGlass=texture(96,128,(g,w,h)=>{
  const lens=g.createLinearGradient(0,0,w,h);
  lens.addColorStop(0,'#42444f');lens.addColorStop(.46,'#f4f7ff');lens.addColorStop(1,'#53505a');
  g.fillStyle=lens;g.fillRect(0,0,w,h);
  g.fillStyle='#2429378c';
  for(let y=0;y<h;y+=8) g.fillRect(0,y,w,3);
  for(let x=0;x<w;x+=5) g.fillRect(x,0,1,h);
});

function finishTrim(root,paint) {
  const backing=root.getObjectByName('Cube001_2'),trim=root.getObjectByName('Cube001_7');
  const rim=new Set(),vertex=new T.Vector3();
  const posKey=({x,y,z})=>[x,y,z].map(n=>Math.round(n*1e5)).join('/');
  function recess(mesh){
    const geo=mesh.geometry=mesh.geometry.clone(),pos=geo.attributes.position;
    const local=mesh.matrixWorld.clone().invert(),slot=[];
    for(let i=0;i<pos.count;i++){
      const {x,y,z}=vertex.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      const width=Math.abs(z);
      if(x>2.06&&width<.378&&y>.247&&y<.430){
        const key=posKey(vertex);
        if(mesh===backing)rim.add(key);
        if(rim.has(key)){
          vertex.x=2.015;
          vertex.applyMatrix4(local);
          pos.setXYZ(i,vertex.x,vertex.y,vertex.z);
        }
      }
      if(x>2.20&&width<.18&&y>.428&&y<.474)slot.push(-1);
      else slot.push(+(x>1.59&&y<.244||Math.abs(x)<1.02&&width>.75&&y<.275));
    }
    return slot;
  }
  recess(backing);
  const slot=recess(trim),geo=trim.geometry,ids=geo.index.array;
  const bins=[[],[]];
  for(let i=0;i<ids.length;i+=3){
    const a=ids[i], b=ids[i+1], c=ids[i+2];
    if(slot[a]===-1&&slot[b]===-1&&slot[c]===-1)continue;
    bins[+(slot[a]+slot[b]+slot[c]===3)].push(a,b,c);
  }
  geo.setIndex(bins.flat());
  geo.clearGroups();
  let start=0;
  bins.forEach((group,i)=>{
    geo.addGroup(start,group.length,i);
    start+=group.length;
  });
  trim.material=[trim.material,paint];
}

function trunkEmblems(put, chrome, backing, enamel) {
  const shape=(outline,hole)=>{
    const points=path=>path.map(([x,y])=>new T.Vector2(x,y));
    const face=new T.Shape(points(outline));
    if(hole) face.holes.push(new T.Path(points(hole)));
    return face;
  };
  const n=shape([[0,0],[4,0],[4,13],[15,0],[20,0],[20,19],[16,19],[16,6],[5,19],[0,19]]);
  const i=shape([[0,0],[4,0],[4,19],[0,19]]);
  const s=shape([[0,0],[16,0],[19,3],[19,9],[17,11],[4,12],[4,15.5],[18.5,15.5],[18.5,19],
    [3,19],[0,16],[0,10.5],[2,8.5],[15,7.5],[15,3.5],[0,3.5]]);
  const a=shape([[0,0],[4.5,0],[6.3,4],[16,4],[17.8,0],[22.3,0],[14,19],[8.3,19]],
    [[7.5,7.5],[11.15,16],[14.8,7.5]]);
  function mount(outline,u,mat,base,depth,bevel) {
    const geo=new T.ExtrudeGeometry(outline,{depth,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1});
    const p=geo.attributes.position;
    for(let k=0;k<p.count;k++) {
      const z=u+p.getX(k), y=843+p.getY(k)*.89;
      const panel=-2148.2+(y-847.91)*(y>847.91 ? .566 : .37)-(z+528.67)*(z < -528.67 ? .131 : .0965);
      p.setXYZ(k,(panel-base-p.getZ(k))*.001,y*.001,z*.001);
    }
    geo.computeVertexNormals();
    put(mat,geo,0,0,0);
  }
  for(const [letter,start] of [[n,0],[i,23],[s,30],[s,52],[a,73],[n,98]]) {
    mount(letter,-587+start,backing,-1.2,2.4,.74);
    mount(letter,-587+start,chrome,1.55,1.8,.52);
  }
  gtBadge(put,chrome,enamel);
}

function gtBadge(put,chrome,enamel) {
  // Trace in the reference photo's coordinates, then fit the 89 mm badge to the boot lid.
  const point=([x,y])=>new T.Vector2(244+(x-968)*.071,735+(1140-y)*.071);
  function mount(mat,geo,crease=.54) {
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i), z=p.getX(i);
      const panel=-2195.45+.163*(y-760)+.0514*(z-245);
      p.setXYZ(i,panel-p.getZ(i),y,z);
    }
    // Smooth the round ends in millimeters so the normal weld keeps both rims distinct.
    put(mat,toCreasedNormals(geo,crease).scale(.001,.001,.001),0,0,0);
  }
  function cast(mat,outline,base,height,bevel,hole) {
    const face=new T.Shape(outline.map(point));
    if(hole)face.holes.push(new T.Path(hole.map(point).reverse()));
    const geo=new T.ExtrudeGeometry(face,{depth:height-base,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2});
    // Preserve the broad, flat faces of the GT and round the narrower chrome rims.
    mount(mat,geo.translate(0,0,base),hole ? .54 : .28);
  }

  // Both letters stand on one thin red plate, which meets the top of the R.
  cast(enamel,[[503,683],[503,632],[439,632],[406,628],[381,618],[362,602],[350,579],
    [345,551],[344,490],[348,444],[355,416],[368,393],[388,375],[412,364],[446,358],
    [487,356],[1570,356],[1582,359],[1589,370],[1590,437],[1363,437],[1363,683]],-1.6,2.14,.38);
  cast(chrome,[[954,374],[954,416],[511,416],[485,419],[469,426],[461,439],
    [457,460],[456,525],[460,542],[470,553],[488,558],[513,559],[865,559],[865,504],
    [695,504],[695,462],[959,462],[959,604],[452,604],[419,602],[394,595],[378,582],
    [369,565],[365,541],[364,489],[367,446],[374,420],[385,401],[403,388],[425,380],
    [456,376],[503,374]],2.32,4.65,.37);
  cast(chrome,[[1000,374],[1574,374],[1574,415],[1340,415],[1340,598],[1246,598],
    [1246,415],[1000,415]],2.32,4.65,.37);

  // The two chrome lips surround a V-shaped channel. Corresponding points on the
  // outer edge, valley and slot follow the same curve around the bowl of the R.
  const bowl=[[437,700],[1286,700],[1330,701],[1367,705],[1396,713],[1416,727],
    [1429,747],[1436,772],[1438,809],[1436,854],[1431,881],[1419,901],[1401,914],
    [1375,923],[1336,929],[1276,933]];
  const valley=[[595,738],[1250,738],[1276,739],[1298,742],[1315,748],[1327,758],
    [1335,771],[1340,789],[1342,813],[1341,844],[1336,865],[1327,879],[1315,888],
    [1298,894],[1276,898],[1250,899]];
  const slot=[[692,778],[1205,778],[1218,779],[1228,781],[1236,785],[1242,790],
    [1246,797],[1249,805],[1250,816],[1249,829],[1246,838],[1242,845],[1236,851],
    [1228,855],[1218,857],[1205,858],[692,858]];
  const leg=[[1448,1038],[1472,1050],[1498,1058],[1539,1063],[1539,1113],[1344,1113],
    [1308,1112],[1272,1107],[1238,1094],[1014,953],[985,942],[955,938],[692,938]];
  const stem=[[691,1051],[689,1075],[683,1090],[671,1099],[648,1104],[438,1105],
    [438,1065],[478,1056],[489,1050],[493,1039],[493,778],[490,766],[480,759],[437,750]];
  const frame=[[419,679],[1290,679],[1342,681],[1386,688],[1415,699],[1436,716],[1450,740],
    [1457,770],[1459,810],[1457,854],[1450,888],[1439,909],[1421,925],[1398,936],[1371,943],
    [1330,949],[1459,1021],[1483,1032],[1506,1039],[1556,1045],[1556,1132],[1342,1133],
    [1303,1132],[1260,1126],[1224,1111],[1003,974],[981,963],[955,959],[712,959],[712,1058],
    [709,1086],[700,1104],[683,1117],[655,1123],[419,1124],[419,1047],[474,1037],
    [474,778],[419,766]];
  const slit=[[710,796],[1205,796],[1220,797],[1228,803],[1232,816],[1229,831],
    [1220,838],[1205,840],[710,840]];
  cast(chrome,frame,-1.6,4.9,.25,[...bowl,...leg,...stem]);
  cast(chrome,slot,1.25,4.9,.24,slit);
  cast(enamel,slot,-1.6,2.18,.15);

  // Each pair of rails forms one side of the recess. Keep vertices split at the
  // folds so the red facets pick up different reflections as the camera moves.
  const vertices=[],uv=[];
  function facet(a,b,c,ha,hb,hc) {
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(!area)return;
    if(area>0){[b,c]=[c,b];[hb,hc]=[hc,hb];}
    for(const [p,h] of [[a,ha],[b,hb],[c,hc]]){
      const v=point(p);
      vertices.push(v.x,v.y,h);
      uv.push(v.x*.01,v.y*.01);
    }
  }
  function fold(edge,crease){
    const high=4.62, low=2.33;
    for(let i=1;i<edge.length;i++){
      facet(edge[i-1],edge[i],crease[i],high,high,low);
      facet(edge[i-1],crease[i],crease[i-1],high,low,low);
    }
  }
  const shoulder=valley[0],joint=[595,899],heel=[595,1059];
  const fork=[1062,899],knee=[1337,1074],toe=[1396,1084],tip=[1510,1086];
  fold(bowl,valley);
  // Repeat a point on one rail where several facets converge on the other.
  fold([...slot,slot.at(-1),slot[0]],[...valley,fork,joint,shoulder]);
  fold([bowl.at(-1),bowl.at(-1),...leg],[valley.at(-1),fork,knee,toe,tip,tip,tip,
    toe,knee,knee,knee,fork,fork,fork,joint]);
  fold([leg.at(-1),...stem.slice(0,10),...stem.slice(9),bowl[0]],
    [joint,...Array(10).fill(heel),joint,...Array(5).fill(shoulder)]);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mount(enamel,geo);
}

function trunkLock(put,rubber,alloy,chrome){
  const fit=(material,geometry)=>put(material,geometry.scale(.001,.001,.001).rotateZ(-.295),-2.1942,.807,0);
  fit(rubber,turned([[17.4,-3],[17.4,.5],[17.1,1.6],[16.3,2.2],[15,2.35],
    [14.6,2.05],[13,2.05],[13,.3],[0,.3]],-1));
  fit(alloy,turned([[13.6,1.8],[13.5,2.6],[13.1,2.9],[12.5,2.9],[11.8,2.55],
    [9,1.1],[7.65,.96],[7.25,.85],[7.25,.26]],-1));
  const barrel=new T.Shape();
  barrel.absarc(0,0,6.58,0,2*pi,false);
  barrel.holes.push(new T.Path([[-1.2,-5.3],[-1.2,5.3],[1.2,5.3],[1.2,-5.3]].map(p=>new T.Vector2(...p))));
  fit(chrome,new T.ExtrudeGeometry(barrel,{depth:1.12,bevelThickness:.24,bevelSize:.26,
    bevelSegments:1,curveSegments:20}).rotateY(-half).translate(-.46,0,0));
}

function finishMirror(mesh,material,heated,put,rubber){
  const geo=mesh.geometry.clone(),p=geo.attributes.position;
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
  const point=new T.Vector3();
  const rims=[[],[]];
  for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    rims[Number(point.z>0)].push(point.clone());
    uv.setXY(i,point.z>0?(point.z-.781)/.167:(point.z+.948)/.167,(point.y-.872)/.106);
  }
  for(const rim of rims){
    const center=rim.reduce((c,p)=>c.add(p),new T.Vector3()).divideScalar(rim.length);
    const angle=p=>Math.atan2(p.y-center.y,p.z-center.z);
    rim.sort((a,b)=>angle(a)-angle(b));
    for(const p of rim)p.x-=.0007;
    put(rubber,new T.TubeGeometry(new T.CatmullRomCurve3(rim,true,'catmullrom',.27),60,.0032,6,true),0,0,0);
  }
  geo.setAttribute('uv',uv);
  mesh.geometry=geo;
  const w=384,h=240,rgba=new Uint8Array(w*h*4);
  let seed=5711;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const mist=(u,v)=>{
    const x=u*2-1,y=v*2-1;
    const rim=Math.hypot(x,y)+.044*Math.sin(17*x+2*y)+.026*Math.cos(31*y-6*x);
    return heated?T.MathUtils.smoothstep(rim,.62,1.24):.24+.76*T.MathUtils.smoothstep(rim,.41,1.2);
  };
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(x+y*w),fog=mist(x/w,y/h)*(.8+rand()*.2);
    rgba[i+1]=17+fog*97;
    rgba[i+2]=252-fog*74;
    rgba[i+3]=255;
  }
  for(let k=0;k<720;k++){
    const cx=rand()*w,cy=rand()*h;
    if(rand()>.12+mist(cx/w,cy/h))continue;
    const radius=.76+3.6*rand()**4;
    for(let y=Math.max(0,Math.floor(cy-radius));y<=Math.min(h-1,cy+radius);y++)
      for(let x=Math.max(0,Math.floor(cx-radius));x<=Math.min(w-1,cx+radius);x++){
        const height=1-((x-cx)**2+(y-cy)**2)/(radius*radius);
        if(height<=0)continue;
        const i=4*(y*w+x);
        rgba[i]=Math.max(rgba[i],Math.round(57*radius*Math.sqrt(height)));
        rgba[i+1]+=height*(25-rgba[i+1]);
        rgba[i+2]+=height*(237-rgba[i+2]);
      }
  }
  const map=new T.DataTexture(rgba,w,h);
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  Object.assign(material,{roughness:1,roughnessMap:map,metalnessMap:map,bumpMap:map,bumpScale:.0011});
  mesh.material=material;
}

function hoodEmblem(put,chrome,backing){
  const stroke=[[-14.6,2.7],[-8,9.9],[0,17],[10.7,6.9],[8.1,4.4],[0,11.7],[-7.5,4.8],[0,2.3]];
  function mount(points,mat,depth,offset){
    const shape=new T.Shape(points.map(p=>new T.Vector2(...p)));
    const geo=new T.ExtrudeGeometry(shape,{depth,bevelThickness:.32,bevelSize:.3,bevelSegments:1});
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i),v=p.getY(i),d=p.getZ(i)+offset;
      const y=v*(v>0?.56:.76)+d*.72;
      const x=2121.5+Math.min(-1.48*y,-1.05*y,1.1-.75*y)-.03*Math.abs(u)+d*1.52;
      p.setXYZ(i,x*.001,.68+y*.001,-u*.001);
    }
    geo.computeVertexNormals();
    put(mat,geo,0,0,0);
  }
  mount([[0,16],[14,2],[14,-2],[0,-16],[-14,-2],[-14,2]],backing,2.55,-1.2);
  mount([...stroke,...stroke.map(([x,y])=>[-x,-y])],chrome,1.25,1.45);
}

function intercooler(put,core,paint,tank,edge,rubber){
  const opening=new T.Shape();
  opening.moveTo(-178,429).lineTo(-178,456).quadraticCurveTo(-178,472,-159,472)
    .lineTo(159,472).quadraticCurveTo(178,472,178,456).lineTo(178,429)
    .lineTo(148,429).lineTo(148,448).quadraticCurveTo(148,457,139,457)
    .lineTo(-139,457).quadraticCurveTo(-148,457,-148,448).lineTo(-148,429).closePath();
  const frame=new T.ExtrudeGeometry(opening,{depth:15,bevelThickness:1.2,bevelSize:1,bevelSegments:2});
  const p=frame.attributes.position;
  for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)-5*(p.getX(i)/178)**2);
  put(paint,frame.scale(.001,.001,.001).rotateY(half),2.231,0,0);
  put(rubber,block(.207,.008,.36),2.125,.461,0);
  const profile=[[0,.001],[3,.003],[7,.003],[10,0],[13,-.001],[30,-.001]];
  const count=rows*profile.length;
  const mesh=new T.PlaneGeometry(.62,.23,1,count),{position,uv}=mesh.attributes;
  for(let i=0;i<=count;i++){
    const [dy,depth]=profile[i%profile.length];
    const v=1-(Math.floor(i/profile.length)+dy/32)/rows;
    for(const k of [2*i,2*i+1]){
      position.setY(k,(v-.5)*.23);
      position.setZ(k,depth);
      uv.setY(k,v);
    }
  }
  mesh.computeVertexNormals();
  put(core,mesh.rotateY(half),2.089,.352,0);
  for(const s of [-1,1]){
    put(tank,block(.077,.218,.066,.014),2.05,.35,s*.343);
    put(edge,block(.012,.228,.007,.002),2.089,.352,s*.312);
    put(rubber,block(.11,.033,.023,.005),2.169,.444,s*.161);
    put(tank,block(.021,.036,.003,.001).rotateY(-s*.45),2.022,.205,s*.539);
  }
}

function grilleHorns(put,metal,edge,rubber){
  for(const s of [-1,1]){
    const horn=(mat,geo,offset=0)=>put(mat,geo.translate(offset,0,0).rotateZ(.38),2.121,.606,s*.121);
    horn(metal,new T.BoxGeometry(.003,.058,.016).translate(0,.032,0),-.005);
    horn(rubber,new T.CylinderGeometry(.042,.042,.009,32).rotateZ(half));
    horn(metal,new T.LatheGeometry([[.041,.004],[.039,.007],[.034,.006],[.029,.003],
      [.022,.004],[.016,.007],[.010,.0075],[.006,.006],[0,.006]].map(p=>new T.Vector2(...p)),32).rotateZ(-half));
    horn(edge,new T.TorusGeometry(.039,.0011,5,32).rotateY(half),.006);
    horn(rubber,new T.TorusGeometry(.018,.0016,5,24).rotateY(half),.006);
    horn(metal,new T.CylinderGeometry(.007,.007,.004,6).rotateZ(half),.009);
    horn(edge,new T.CylinderGeometry(.003,.003,.003,10).rotateZ(half),.012);
  }
}

export function detailSkyline(root,M,lit,envMap) {
  const bins=new Map();
  const metal=(color,metalness,roughness,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,envMap,...extra});
  const put=(mat,geo,x,y,z)=>{
    if(!bins.has(mat)) bins.set(mat,[]);
    bins.get(mat).push((geo.index?geo.toNonIndexed():geo).translate(x,y,z));
  };
  const alloy=metal(0xbac3cf,.8,.23,{envMapIntensity:1.7,emissive:0x181c25});
  const gunmetal=metal(0x232633,.54,.29,{envMapIntensity:1.3});
  const chin=metal(0x343846,.28,.325,{envMapIntensity:1.6});
  const rubber=metal(0x07070b,.03,.54);
  const optic=metal(0x8396b4,.36,.077,{map:projectorCore,envMapIntensity:3.25,emissive:0xe8f2ff,emissiveMap:projectorCore,emissiveIntensity:lit ? 17 : .73});
  const tail=new T.MeshPhysicalMaterial({color:0xe54346,map:garnet,emissive:0xffd8ce,emissiveMap:garnet,
    emissiveIntensity:lit ? 3.6 : .30,roughness:.135,clearcoat:1,clearcoatRoughness:.061,envMap,envMapIntensity:2.65});
  const signal=metal(0xf7a834,.17,.12,{map:amber,emissiveMap:reverseGlass,emissive:0xffae36,emissiveIntensity:lit ? .51 : .13});
  const reverse=metal(0xe1e3e4,.38,.19,{map:reverseGlass,emissive:0xbec2c8,emissiveMap:reverseGlass,emissiveIntensity:.5});

  Object.assign(M.lens,{map:headGlass,emissiveMap:headGlass,bumpMap:headGlass,bumpScale:.00052,metalness:.48,roughness:.09,envMapIntensity:2.15,
    transparent:true,opacity:.63,depthWrite:false,emissiveIntensity:lit ? 6 : .56});
  M.lens.emissive.setHex(0xe2eafa);
  Object.assign(M.orange,{map:amber,emissiveMap:amber,bumpMap:amber,bumpScale:.00028,roughness:.125,metalness:.19,envMapIntensity:1.8,emissiveIntensity:lit ? .94 : .34});
  M.orange.color.setHex(0xffffff);
  M.orange.emissive.setHex(0xffdcc6);
  const mirror=metal(0x8e95a0,.94,.075,{envMapIntensity:3.7,emissive:0x141820});
  M.detailMaterials=[mirror,chin,tail,optic,signal,reverse,alloy,gunmetal,M.orange];
  const emboss=metal(M.paint.color,.44,.22,{emissive:lit?0x081c17:0x072868,envMapIntensity:1.8});
  finishTrim(root,M.paint);
  root.traverse(o=>{
    if(!o.isMesh) return;
    if(o.material===M.tail||o.material===M.tailDark||o.parent.name==='Plane'||o.name==='Cube003'||
      o.name==='Cube001_12') o.visible=false;
    if(o.name==='Plane002') o.material=emboss;
    if(o.name==='Cube001_13') finishMirror(o,mirror,lit,put,rubber);
  });

  const tailShape=[[.069,-.009],[.0695,-.002],[.068,.002],[.064,.0055],[.056,.0085],
    [.049,.009],[.043,.008],[.039,.006],[.036,.004],[.030,.003],[.015,.0035],[0,.004]];
  const projector=[[.034,-.005],[.033,.0001],[.029,.006],[.022,.010],[.012,.012],[0,.013]];
  for(const s of [-1,1]) {
    function seam(points) {
      const path = new T.CurvePath();
      let last;
      for(const [x,y,z] of points) {
        const point=new T.Vector3(x,y,s*z);
        if(last) path.add(new T.LineCurve3(last,point));
        last=point;
      }
      put(rubber,new T.TubeGeometry(path,points.length*4,.00235,5),0,0,0);
    }
    seam([[.740,.859,.702],[.782,.851,.719],[1.116,.824,.72],[1.33,.800,.717],
      [1.54,.766,.710],[1.784,.718,.698],[1.927,.681,.689],[1.952,.670,.687]]);
    seam([[.627,.834,.76],[.665,.782,.807],[.686,.732,.839],[.687,.720,.841],
      [.696,.632,.841],[.697,.576,.840],[.696,.516,.835],[.690,.438,.826],
      [.688,.426,.835],[.684,.414,.832],[.674,.355,.831],[.667,.319,.826],[.662,.300,.819]]);
    seam([[-.600,.824,.803],[-.611,.779,.831],[-.613,.765,.833],[-.619,.662,.833],
      [-.620,.609,.832],[-.618,.538,.826],[-.612,.454,.818],[-.607,.441,.832],
      [-.602,.43,.823],[-.566,.356,.816],[-.513,.307,.813]]);
    put(rubber,block(.119,.017,.007,.003),-.416,.742,s*.830);
    put(rubber,block(.002,.010,.003),-.509,.748,s*.834);
    const yaw=-s*.33;
    const head=(mat,geo,x,y,z)=>put(mat,geo.rotateZ(.31).rotateY(yaw),x,y,s*z);
    head(gunmetal,ring(.048,.004),2.039,.610,.541);
    head(alloy,ring(.042,.005),2.044,.610,.541);
    head(gunmetal,ring(.036,.003),2.048,.610,.541);
    head(alloy,ring(.033,.001),2.050,.610,.541);
    head(optic,turned(projector,1),2.049,.610,.541);
    head(alloy,block(.011,.081,.121,.005),2.09,.609,.411);
    head(alloy,block(.007,.058,.088,.003),2.103,.608,.407);
    head(gunmetal,ring(.032,.0018).scale(1,.83,1.48),2.107,.608,.407);
    head(alloy,ring(.029,.003).scale(1,.82,1.51),2.109,.608,.407);
    head(alloy,ring(.010,.003),2.114,.608,.407);
    head(alloy,new T.SphereGeometry(.007,12,8).scale(.82,.78,1.63),2.118,.608,.407);
    for(let j=0;j<9;j++) head(gunmetal,block(.003,.057,.001),2.122-.005*j,.609,.357+.014*j);

    for(const [x,z,angle] of [[-2.183,.415,.085],[-2.164,.646,.135]]) {
      const lamp=(mat,geo)=>put(mat,geo.rotateZ(-.063).rotateY(s*angle),x,.723,s*z);
      lamp(rubber,ring(.069,.0046));
      lamp(tail,turned(tailShape,-1));
    }
    put(rubber,block(.019,.082,.054,.005).rotateY(.082*s),-2.178,.723,s*.527);
    put(signal,block(.015,.066,.043,.003).rotateY(.082*s),-2.185,.723,s*.527);
    put(gunmetal,block(.020,.123,.082,.005).rotateZ(-.314),-2.229,.478,s*.208);
    put(reverse,block(.012,.101,.066,.005).rotateZ(-.314),-2.239,.478,s*.208);
    put(alloy,new T.CylinderGeometry(.005,.005,.005,10).rotateZ(half),-2.234,.503,s*.097);
  }
  put(gunmetal,block(.016,.166,.335,.006).rotateZ(-.347),-2.234,.452,-.002);

  put(alloy,new T.CylinderGeometry(.058,.057,.177,48,1,true).rotateZ(half),-2.193,.305,-.501);
  put(alloy,ring(.055,.004),-2.282,.305,-.501);
  put(rubber,new T.CircleGeometry(.052,48).rotateY(-half),-2.271,.305,-.501);

  grilleHorns(put,gunmetal,chin,rubber);
  fitTrim(put,rubber,gunmetal);
  for(const z of [-.201,-.105,0,.105,.201])
    put(gunmetal,block(.007,.090,.004).rotateZ(.392),2.114,.605,z);
  if(lit)for(const s of [-1,1]){
    put(gunmetal,block(.017,.026,.027,.004),2.249,.448,.119*s);
    put(alloy,ring(.0042,.00115),2.258,.448,.119*s);
  }
  const cooler=metal(0xcfcfce,.54,.43,{map:cooling,emissiveMap:cooling,emissive:0xb5b6b8});
  const nameplate=metal(0xe8ecf2,.74,.195,{envMapIntensity:2.55,emissive:0x555963});
  const enamel=metal(0xbd1220,.38,.19,{envMapIntensity:1.9,emissive:0x52050b});
  M.detailMaterials.push(cooler,emboss,nameplate,enamel);
  trunkEmblems(put,nameplate,rubber,enamel);
  trunkLock(put,rubber,alloy,nameplate);
  hoodEmblem(put,nameplate,gunmetal);
  intercooler(put,cooler,M.paint,gunmetal,chin,rubber);
  for(const [mat,parts] of bins) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.receiveShadow=true;
    root.add(mesh);
  }
}
