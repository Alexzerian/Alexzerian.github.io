import * as T from 'three';
const {PI,cos,sin,abs,min,max,pow}=Math;
const V=T.Vector3;
// One shared page of native boot panels in roster order. Zoe's shell
// and Seeiah's extra panel come from the helmet materials in Body3000.
let atlas,loading;
export function loadBoots(){
  return loading??=new T.TextureLoader().loadAsync('/snow/uppers.webp').then(tex=>{
    tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;atlas=tex;
  }).catch(()=>console.warn('Boot panel artwork unavailable'));
}
export const bootAtlas=()=>atlas||null;

const carbon=0x131623;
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

// Side panels on the original 128 px material, then shell, cuff,
// welt, closures, piping and fastening. U runs from toe to heel.
const boots=[
  [[3,14,39,63],0x446c36,0xa52127,0xdedac4,0x30352c,0xbccc38,'gaiter'],
  [[35,43,114,110],0x426587,0x35557a,0x252f41,0xdee9ed,0xaabccc,'ratchet'],
  [[34,95,53,110],0xb33d60,0xe9dce2,0x493d4e,0x443942,0xd9c8c6,'lace'],
  [[113,82,125,111],0x54254c,0x824075,0x332b40,0xa96399,0xdfbddc,'buckle'],
  [[105,75,124,98],0xc3551b,0x25212b,0x383137,0x433c37,0x967054,'double'],
  [[33,70,52,88],0x22252a,0x272630,0x343334,0x151926,0xdddfdb,'zip'],
  [[68,56,120,111],0x25232b,0x1d1b24,0x151822,0x363540,0xaeb4b9,'buckle'],
  [[42,35,121,108],0x936e39,0x3d475c,0x392f20,0xe6c665,0x454965,'lace'],
  [[59,108,87,112],0x34343b,0x2a2d32,0xcbc9be,0x26272a,0xb1b5ab,'disc'],
  [[4,82,28,108],0x28232c,0x442436,0xa51f58,0xf5e1e4,0xe7357a,'gaiter'],
  [[5,81,71,113],0x29292a,0x3c3836,0x3d4044,0x35353a,0xb5b6b7,'buckle'],
  [[37,86,92,108],0x375271,0x324155,0x313239,0x1f242b,0x94a0af,'zip']
];
// Geometry is combined with the tread and metal parts in the usual
// boot draw call. Untagged hardware samples a blank area of the page.
export function finishBoot(mesh){
  if(!atlas)return;
  const uv=mesh.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i);
    if(u>=2)uv.setX(i,u-2);else uv.setXY(i,.8,.125);
  }
}
function panel(g,tex,rect,nx,ny){
  const [x,y,w,h]=rect;
  const tx=128*(tex%4),ty=128*Math.floor(tex/4);
  for(let j=0;j<=ny;j++)for(let k=0;k<=nx;k++){
    const u=tex===0?1-j/ny:k/nx,v=tex===0?1-k/nx:j/ny;
    g.attributes.uv.setXY(j*(nx+1)+k,2+(tx+x+(w-x)*u)/512,1-(ty+h+(y-h)*v)/512);
  }
  return g;
}

export function bootParts({add,box,puff,cord},s,i){
  const [art,bootLeather,cuff,welt,accent,trim,style]=boots[i];
  const silver=0xcbd5e1,steel=0x8d98ae,eyelet=0xabb3b7;
  const tall=style==='ratchet',brace=style==='double'||style==='buckle';
  const form=(color,y0,h,w,upper=false)=>{
    add(loft(22,last.length-1,(u,v,j)=>{
      const [z,half,top,lift]=last[j],a=2*PI*u;
      const q=superellipse(cos(a)),r=superellipse(sin(a));
      const depth=upper?(top-y0):h;
      return new V(w*half*q-s*.007*max(0,-z/.207),lift+y0+depth*(.5+.5*r),z);
    }),color);
  };
  // Fixed contact geometry for all board and binding variants.
  form(carbon,.006,.023,1.04);
  form(welt,.022,.034,1.045);
  form(trim,.034,.004,1.06);
  form(bootLeather,.052,0,.98,true);
  for(const side of [-1,1])for(let j=0;j<9;j++){
    const [z,w,,lift]=last[j+2];
    box(0x171820,side*w*.72,lift+.009,z,w*.64,.016,.022,.004,0,side*.21);
  }
  // Contoured quarter panels wrap the instep. Use the material patches
  // in both boots, mirrored around the toe rather than the ankle.
  for(const side of [-1,1]){
    const surface=(j,v,raise=0)=>{
      const [z,w,top,lift]=last[8-j],y=.064+lift+v*[.027,.04,.079,.106,.12,.121,.101][j];
      const r=2*(y-lift-.052)/(top-.052)-1;
      const x=.98*w*pow(max(0,1-pow(abs(r),2/.66)),.33)-side*s*.007*max(0,-z/.207);
      return new V(side*(max(x,j>=2?.072:0)+.002+raise),y,z);
    };
    const quarter=loft(6,7,(u,v,k,j)=>surface(j,v));
    const main=i===0||i===9||i===5||i===8?null:art;
    const texture=main&&atlas;
    if(texture)panel(quarter,i,main,6,7);
    add(quarter,texture?new T.Color(1.85,1.85,1.85):bootLeather);
    for(const h of [.08,.91])cord(h>.5?trim:carbon,.0015,[0,1,2,3,4,5,6].map(j=>surface(j,h,.001).toArray()));
    if(i===3||i===5||i===10){
      const z=i===5?.014:.042;
      puff(i===3?0xdacec5:steel,side*.076,.124,z,.005,.021,.021);
      puff(carbon,side*.079,.124,z,.005,.017,.017);
      if(i===5){
        const badge=loft(4,4,(u,v)=>new V(.084*side,.107+v*.034,z+(u-.5)*.034));
        panel(badge,5,[55,60,84,96],4,4);
        add(badge,atlas?new T.Color(2,2,2):0xcf2a1d);
      }
    }
    if(i===8||i===4){
      const xs=i===8?[-.075,-.028,.019]:[.038];
      for(const z of xs){
        const y=i===8?.101:.128,r=i===8?.014:.023;
        puff(i===8?0x252936:0x552533,.075*side,y,z,.008,r+.005,r+.005);
        puff(i===8?0x86868b:0xd44026,.081*side,y,z,.005,r,r);
        puff(i===8?0x505358:0xe2b48e,.084*side,y,z,.003,r*.58,r*.58);
      }
    }
  }
  // A continuous welt bends around the toe instead of stopping at each side.
  const rim=[
    ...last.slice(1,-1).map(([z,w,,lift])=>[z,w,lift]),
    [-.207,0,.021],
    ...last.slice(1,-1).reverse().map(([z,w,,lift])=>[z,-w,lift])
  ];
  cord(0x101522,.0048,rim.map(([z,w,lift])=>[w-s*.007*max(0,-z/.207),.057+lift,z]));
  cord(trim,.00145,rim.map(([z,w,lift])=>[1.026*w-s*.007*max(0,-z/.207),.047+lift,z]));
  // Padded ankle cuff and recessed tongue. Lower rows follow the
  // incline of the shell and stay tucked beneath each fastening.
  const collar=[[.104,.061,.075],[.164,.069,.083],[.203,.068,.089],
    [.219,.073,.092],[.232,.071,.089],[.237,.063,.082],[.232,.053,.069],[.215,.052,.068]];
  const lip=(u,j)=>{
    const [y,w,d]=collar[j],a=2*PI*u;
    const high=(style==='ratchet'||style==='double')?.013:style==='lace'?-.005:0;
    return new V(w*superellipse(sin(a)),y+high*j/7-.012*max(0,cos(a)),.019-d*superellipse(cos(a)));
  };
  add(loft(24,5,(u,v,j)=>lip(u,j)),cuff);
  add(loft(24,2,(u,v,j)=>lip(u,j+5)),carbon);
  add(new T.CylinderGeometry(.053,.056,.01,16).scale(1,1,1.3),0x11141a,0,.207,.019);
  cord(trim,.00165,Array.from({length:25},(_,j)=>lip(j/24,2).toArray()));

  box(bootLeather,0,.126,.094,.109,.133,.048,.017,-.07);
  box(trim,0,.129,.119,.048,.053,.008,.004,-.08);
  for(let j=0;j<3;j++)box(carbon,0,.109+j*.016,.124,.041,.003,.005,.001);

  // A common coordinate system on top of the curved last, from the
  // forefoot over the tongue to the cuff. Values in millimetres.
  const ridge=[[-152,116],[-134,132],[-116,149],[-100,169],[-89,189],[-83,208],[-77,227]];
  function at(x,t,pad=0){
    const k=min(5,Math.floor(t)),q=t-k,r=ridge[k],v=ridge[k+1],a=x/66;
    const z=r[0]+q*(v[0]-r[0]),y=r[1]+q*(v[1]-r[1]);
    const c=.43+.08*t,d=pad-28*a*a;
    return new V(x*.001,(y+d*Math.sqrt(1-c*c))*.001,(z-d*c)*.001);
  }
  function tape(lo,hi,w,c,depth,print=null){
    const g=loft(10,6,(u,v)=>at((u*2-1)*w,lo+v*(hi-lo),depth+2*sin(v*PI)));
    if(print&&atlas)panel(g,i,print,10,6);
    add(g,print&&atlas?new T.Color(1.65,1.65,1.65):c);
    for(const t of [lo,hi]){
      const pts=Array.from({length:9},(_,k)=>at(w*(k/4-1),t,depth).toArray());
      cord(c,.0038,pts);
    }
  }
  add(loft(16,10,(u,v)=>{
    const a=2*PI*u;
    return at(63*superellipse(cos(a)),v*6,-13+16*superellipse(sin(a)));
  }),cuff);
  const large=style==='gaiter'||style==='zip'||style==='disc';
  if(large){
    const first=i===0?1.55:i===9?1.74:1.08;
    tape(first,5.8,57,cuff,6,art);
    for(const side of [-1,1]){
      const pts=Array.from({length:8},(_,k)=>at(side*54,first+(5.8-first)*k/7,8).toArray());
      cord(i===0?0x6e1b1f:trim,.00185,pts);
    }
    if(style==='zip'){
      cord(accent,.0065,[1.1,2,3,4,5,5.8].map(t=>at(0,t,10).toArray()));
      for(let j=0;j<12;j++){
        const t=1.3+j*.39;
        box(steel,...at(0,t,16).toArray(),.014,.003,.004,.001,.74);
      }
      box(silver,...at(0,4.58,17).toArray(),.014,.021,.005,.002,.38);
    }
  }else if(tall||brace){
    const levels=tall?[.57,2.4,4.3]:style==='double'?[1.28,3.5]:[1.9];
    for(const [n,t] of levels.entries()){
      const w=tall?.42:.59;
      tape(t-w,t+w,64,accent,6);
      const c=.46*s;
      const buckle=at(-s*37,t,14);
      const angle=.90-t*.095;
      // Exposed metal frame, dark undercut, separate ratchet lever and stud.
      box(steel,...buckle.toArray(),.049,.026,.007,.003,angle,c,s*.235);
      box(carbon,...at(-s*37,t,18).toArray(),.038,.016,.006,.002,angle,c,s*.235);
      box(silver,...at(-s*41,t,23).toArray(),.023,.018,.006,.002,angle,c,s*.235);
      puff(eyelet,...at(s*45,t,12).toArray(),.005,.005,.005);
    }
  }else{
    const rows=i===7?5:6;
    for(let j=0;j<rows;j++){
      const t=.48+j*(4.5/rows);
      for(const q of [-1,1]){
        puff(eyelet,...at(q*47,t,6).toArray(),.008,.007,.007);
        puff(carbon,...at(q*47,t,10).toArray(),.005,.005,.005);
        const lift=q>0?11:16;
        cord(accent,.0033,[at(q*47,t,10),at(q*24,t+.14,lift),at(0,t+.32,lift),
          at(-q*25,t+.52,lift),at(-q*47,t+.68,9)].map(v=>v.toArray()));
      }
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
    new T.Color(bootLeather).lerp(new T.Color(carbon),style==='disc'?.74:.25));
  const arc=Array.from({length:12},(_,k)=>k/11);
  cord(0x131824,.0033,arc.map(u=>toe(u,8.31,.0023).toArray()));
  cord(trim,.0012,arc.map(u=>toe(u,8.59,.0026).toArray()));
}
