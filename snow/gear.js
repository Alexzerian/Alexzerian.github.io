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

// Top of the slider, bottom of its pull and centre line on the original
// garment atlas. These stations stay above the flexible waist panels.
const sliders={
  1:[410.6,169,184],2:[408.5,169,184],4:[397,242,277],
  6:[401.7,206,224],9:[402.7,206,218]
};
export function zipper(geom,i,{box,cord}){
  if(!sliders[i])return;
  const [column,start,end]=sliders[i],{position,uv}=geom.attributes;
  // The centre vertex of each ring is on the zipper. Interpolate between
  // adjacent stations so the pull follows the actual slope of the collar.
  function center(y){
    const row=k=>{
      const du=column-1536*uv.getX(k),j=k-Math.sign(du);
      const t=du/((uv.getX(j)-uv.getX(k))*1536||1);
      return new V().fromBufferAttribute(position,k).lerp(new V().fromBufferAttribute(position,j),t);
    };
    for(let k=34;k<position.count/2;k+=23){
      const b=(1-uv.getY(k))*1024,a=(1-uv.getY(k-23))*1024;
      if(a>=y&&b<=y)return row(k-23).lerp(row(k),(a-y)/(a-b));
    }
  }
  const a=center(start),b=center(end);
  if(!a||!b)return;
  const scale=i===4?1.63:1;
  const chrome=i===4?0xebaa23:0xc7ced6;
  const angle=Math.atan2(a.z-b.z,a.y-b.y);
  box(chrome,a.x,a.y,a.z-.001,.015*scale,.015*scale,.009,.002,angle);
  box(0x232433,a.x,a.y,a.z-.005,.006*scale,.009*scale,.003,.001,angle);
  const loop=[[-.003,.08],[-.004,.47],[-.007,.76],[-.005,.96],[0,1],
    [.005,.96],[.007,.76],[.004,.47],[.003,.08],[0,.045],[-.003,.08]];
  cord(chrome,.00188*scale,loop.map(([x,t])=>{
    const p=a.clone().lerp(b,t);
    return [p.x+x*scale,p.y,p.z-.005-.002*t];
  }));
}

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
    // Layer the side panels on the same cross sections as the upper. The
    // heel counter is wider than the toe, so the braid follows both skins.
    function braid(width,h,raise,tint){
      add(loft(6,2,(u,v,j,k)=>{
        const [z,w,top,lift]=last[k+2];
        const y=[.133,.128,.111,.092,.083,.077,.072][k]+h+(v-.5)*width;
        const r=2*(y-lift-.052)/(top-.052)-1;
        const q=pow(1-pow(abs(r),2/.66),.33);
        const x=.98*w*q-side*s*.007*max(0,-z/.207);
        return new V(side*(max(x,k<4?.068:0)+raise+.001*(1-abs(j-1))),y,z);
      }),tint);
    }
    braid(.029,0,.001,suede);
    braid(.011,.004,.0024,accent);
    braid(.002,-.008,.0029,cream);
  }
  // A continuous welt bends around the toe instead of stopping at each side.
  const rim=[
    ...last.slice(1,-1).map(([z,w,,lift])=>[z,w,lift]),
    [-.207,0,.021],
    ...last.slice(1,-1).reverse().map(([z,w,,lift])=>[z,-w,lift])
  ];
  cord(0x101522,.0048,rim.map(([z,w,lift])=>[w-s*.007*max(0,-z/.207),.057+lift,z]));
  cord(0xd4b989,.00145,rim.map(([z,w,lift])=>[1.026*w-s*.007*max(0,-z/.207),.047+lift,z]));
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
  // Armoured toe cap and its raised piping. Matching the eleven existing
  // arcs keeps the panel flush through the steep upturn at the toe.
  const toe=(u,k,raise)=>{
    const q=superellipse(cos(PI*u)),r=superellipse(sin(PI*u));
    function station(j){
      const [z,w,top,lift]=last[j];
      return new V((.98*w+raise)*q+s*.007*z/.207,
        .052+lift+(top-.052)*(.5+.5*r)+r*raise,z-.3*raise);
    }
    const j=Math.floor(k);
    return k===j?station(j):station(j).lerp(station(j+1),k-j);
  };
  add(loft(11,4,(u,v,j)=>toe(u,j===0?8.29:j+8,.0018)),
    new T.Color(bootLeather).lerp(new T.Color(carbon),.39));
  const arc=Array.from({length:12},(_,k)=>k/11);
  cord(0x131824,.0033,arc.map(u=>toe(u,8.31,.0023).toArray()));
  cord(cream,.0012,arc.map(u=>toe(u,8.59,.0026).toArray()));
}
