import * as T from 'three';
const {PI,cos,sin,abs,min,max,pow}=Math;
const V=T.Vector3;
const carbon=0x131623,midnight=0x1f3054,ink=0x10111c;
const cream=0xe9dcc2,suede=0x354974,lace=0xffbf22;
function loft(nx,ny,point){
  const positions=[],indices=[];
  for(let j=0;j<=ny;j++)for(let k=0;k<=nx;k++) {
    const p=point(k/nx,j/ny,j,k);
    positions.push(p.x,p.y,p.z);
    const h=positions.length/3-1;
    if(j*k)indices.push(h-nx-2,h-nx-1,h,h-nx-2,h,h-1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
function tube(pts,radii,n=10){
  const path=new T.CatmullRomCurve3(pts.map(p=>new V(...p)));
  const m=(pts.length-1)*2;
  const {normals,binormals}=path.computeFrenetFrames(m,false);
  return loft(n,m,(u,v,j)=>{
    const a=-PI*2*u,r=T.MathUtils.lerp(radii[j>>1],radii[min(radii.length-1,(j>>1)+1)],(j%2)/2);
    return path.getPoint(v).addScaledVector(normals[j],r*cos(a)).addScaledVector(binormals[j],r*sin(a));
  });
}
export function gloveParts({add,box,puff,cord},s,glove) {
  // Local -Z is the thumb edge. Individual bent finger pads follow the
  // different knuckle heights instead of sharing a flat row of fingertips.
  const c=(v)=>new T.Color(glove).multiplyScalar(v);
  const path=(color,r,points)=>cord(color,r,points.map(([x,y,z])=>[x*s,y,z]));
  add(new T.CylinderGeometry(.053,.046,.069,18).scale(.96,1,1),ink,0,-.266,0);
  add(new T.CylinderGeometry(.049,.048,.056,18),glove,0,-.273,0);
  add(new T.CylinderGeometry(.051,.049,.035,18),carbon,0,-.274,0);
  box(ink,s*.044,-.272,0,.018,.041,.065,.007);
  box(c(1.17),s*.054,-.272,0,.004,.035,.055,.002);
  box(0x282934,s*.057,-.272,0,.005,.029,.049,.002);
  path(0x797a82,.0012,[[.06,-.285,-.018],[.06,-.284,.016],[.06,-.26,.016]]);
  puff(carbon,0,-.336,.001,.033,.064,.05);
  puff(glove,s*.012,-.335,0,.027,.058,.05);
  puff(c(.82),s*.023,-.331,-.006,.017,.04,.042);
  path(ink,.002,[[.03,-.302,-.019],[.035,-.322,-.027],[.03,-.355,-.042]]);
  path(0xb4a7a5,.0009,[[.03,-.306,.02],[.035,-.33,.019],[.028,-.367,.036]]);
  const thumb=[[-.006*s,-.309,-.024],[-.016*s,-.326,-.041],[-.033*s,-.348,-.052],[-.054*s,-.358,-.052],[-.062*s,-.363,-.047]];
  add(tube(thumb,[.022,.023,.018,.016,.007]),ink);
  add(tube(thumb.map(([x,y,z])=>[x+s*.004,y+.001,z-.005]),[.017,.02,.016,.011,.002]),glove);
  puff(carbon,s*-.06,-.363,-.047,.012,.012,.013);
  for(let j=0;j<4;j++){
    const z=(j-1.5)*.0245,base=-.358+.009*max(0,j-1);
    const l=[.075,.083,.078,.065][j],bend=[.36,.46,.52,.56][j];
    const r=[.013,.0135,.0126,.0117][j];
    const p0=[.008*s,base+.008,z],p1=[.004*s,base-l*.31,z];
    const p2=[-s*bend*.045,base-l*.641,z+.002],p3=[-s*(.02+bend*.063),base-l*.75,z+.003];
    const p4=[p3[0]-s*.009,base-l*.713,z+.003],p5=[p4[0]-s*.004,p4[1]+.003,z+.003];
    add(tube([p0,p1,p2,p3,p4,p5],[r*1.18,r*1.07,r,r*.93,r*.72,.0015]),carbon);
    puff(ink,.021*s,base-.003,z,.014,.019,r*1.05);
    add(tube([[s*.022,base+.014,z],[s*.021,base-.002,z],[s*.016,base-l*.28,z],
      [p2[0]+s*.01,p2[1]-.007,p2[2]]],[r*.78,r*.94,r*.57,.004],8),j===3?c(.58):glove);
    path(0x3d3e48,.0016,[[.014,base-.022,z-.008],[.019,base-.023,z],[.014,base-.022,z+.008]]);
    path(c(.81),.0017,[[.019,base-.011,z],[.012,base-.035,z],[p2[0]*s+.006,p2[1]-.011,p2[2]]]);
  }
}

// Boot sections run from heel to toe. The sole rises toward both ends.
// The upper, welt and tread all use the same last.
const last=[
  [.116,0,.135,.009],[.112,.032,.171,.005],[.102,.052,.192,.002],[.075,.064,.205,0],
  [.018,.067,.209,0],[-.024,.068,.194,0],[-.067,.069,.172,0],[-.108,.073,.136,.001],
  [-.147,.075,.109,.005],[-.173,.067,.101,.009],[-.193,.05,.092,.013],[-.205,.023,.074,.018],[-.207,0,.064,.021]
];
const superellipse=x=>Math.sign(x)*pow(abs(x),.66);
export function bootParts({add,box,puff,cord},s,accent=lace,bootLeather=midnight) {
  const form=(color,y0,h,w,upper=false)=>{
    add(loft(22,last.length-1,(u,v,j)=>{
      const [z,half,top,lift]=last[j],a=2*PI*u;
      const q=superellipse(cos(a)),r=superellipse(sin(a));
      const depth=upper?(top-y0):h;
      return new V(w*half*q-s*.007*max(0,-z/.207),lift+y0+depth*(.5+.5*r),z);
    }),color);
  };
  form(carbon,.006,.023,1.04);
  form(cream,.022,.034,1.045);
  form(0x958978,.034,.004,1.06);
  form(bootLeather,.052,0,.98,true);
  for(const side of [-1,1]){
    for(let j=0;j<9;j++){
      const [z,w,,lift]=last[j+2];
      box(0x171820,side*w*.72,lift+.009,z,w*.64,.016,.022,.004,0,side*.21);
    }
    cord(0x101522,.005,last.slice(1,-1).map(([z,w,,lift])=>[side*w-s*.007*max(0,-z/.207),.057+lift,z]));
    cord(0xd4b989,.0015,last.slice(2,-1).map(([z,w,,lift])=>[side*w-s*.007*max(0,-z/.207),.047+lift,z]));
    cord(suede,.012,[[side*.058,.132,.086],[side*.061,.107,.031],[side*.068,.08,-.044],[side*.067,.08,-.086]]);
    cord(accent,.006,[[side*.059,.155,.076],[side*.066,.127,.017],[side*.07,.091,-.04],[side*.069,.079,-.117]]);
    cord(0xebe4d6,.0014,[[side*.066,.139,.074],[side*.069,.121,.015],[side*.075,.083,-.04]]);
  }
  box(0x17223c,0,.157,.028,.136,.15,.162,.034);
  box(0x152032,0,.126,.094,.109,.133,.048,.017,-.07);
  box(suede,0,.129,.119,.048,.053,.008,.004,-.08);
  for(let j=0;j<3;j++)box(carbon,0,.109+j*.016,.124,.041,.003,.005,.001);
  puff(0x111c36,0,.158,-.063,.051,.09,.032,-.47);
  for(let j=0;j<5;j++){
    const z=-.15+.0195*j, y=[.119,.134,.152,.174,.197][j];
    for(const q of [-1,1]){
      puff(0xabb3b7,.043*q,y-.008,z,.008,.008,.006);
      puff(carbon,.043*q,y-.008,z-.004,.005,.005,.004);
      cord(accent,.0034,[[q*.045,y-.008,z-.006],[q*.019,y+.006,z-.007],
        [-q*.024,y+.016,z+.005],[-q*.044,y+.012,z+.013]]);
    }
  }
  cord(0x131824,.004,[[-.076,.086,-.149],[-.054,.104,-.169],[-.006,.113,-.177],[.044,.104,-.169],[.071,.086,-.149]]);
  cord(cream,.0016,[[-.077,.08,-.15],[-.055,.103,-.176],[-.006,.111,-.186],[.045,.103,-.176],[.072,.08,-.15]]);
}
