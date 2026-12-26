import * as T from 'three';
const {PI,cos,sin,abs,min,max,pow}=Math;
const V=T.Vector3;
const carbon=0x131623,midnight=0x1f3054;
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
