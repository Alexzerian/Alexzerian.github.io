import * as T from 'three';

const {sin,cos,abs,PI,min,max,exp}=Math;
const V=T.Vector3;
const blend=(a,b,t)=>a+(b-a)*t;
const fade=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const soft=(x,r)=>exp(-(x*x)/(r*r));

// Integrate the projected area of the curved collar once, while fitting the
// shirt. The diffuse contact shadow follows the fabric through animation
// without a shadow map or another pass. All distances here are in mm.
function collarShade(leaf){
  const strip=Array.from({length:16},(_,j)=>
    Array.from({length:11},(_,i)=>leaf(i/10,j/24)));
  const cells=[];
  for(let j=0;j<15;j++)for(let i=0;i<10;i++){
    const p=strip[j][i],q=strip[j+1][i+1];
    const center=p.clone().lerp(q,.5);
    const area=q.clone().sub(p).cross(strip[j+1][i].clone().sub(strip[j][i+1])).multiplyScalar(.5/PI);
    cells.push({center,area});
  }
  return (x,y,z)=>{
    if(y<976 || abs(x)>85)return 1;
    let blocked=0;
    for(const {center,area} of cells){
      const dx=center.x-x,dy=center.y-y,dz=center.z-z;
      const incident=.78*dz+.63*dy;
      if(dz<=0 || incident<=0)continue;
      const d2=dx*dx+dy*dy+dz*dz+11;
      const solid=abs(dx*area.x+dy*area.y+dz*area.z);
      blocked+=incident*solid/(d2*d2*(1+d2/2200));
    }
    return 1-min(.81,blocked*1.65)*fade(976,1000,y);
  };
}

// Pattern coordinates here are millimetres. Keep the shirt and its shell
// buttons in the existing cloth and button batches so they breathe together.
export function poloSide(s,{section,front,paint,patch,cloth,buttons,opening:edgeLine}){
  const toMetres=p=>p.multiplyScalar(.001);
  const chest=(x,y,h)=>front(.001*x,.001*y,.001*h).multiplyScalar(1000);
  const weave=(u,v,p)=>[p.x*1000,p.y*1000,-1];
  function panel(color,n,m,surface,light,grain=weave){
    patch(cloth,color,n,m,(u,v)=>toMetres(surface(u,v)),
      light?(k,x,y,z)=>light((k%(n+1))/n,Math.floor(k/(n+1))/m,x*1000,y*1000,z*1000):null,grain);
  }
  function thread(path,r,color,n=10,batch=cloth){
    const pts=Array.from({length:n+1},(_,i)=>path(i/n));
    const curve=new T.CatmullRomCurve3(pts);
    paint(batch,new T.TubeGeometry(curve,n,r,5).scale(.001,.001,.001),color);
  }

  // Fold the two plackets over one another. Positive x is the top layer
  // below the opening. Above it the loose button rolls back with the cloth.
  const cut=[
    [908,-11,21],[952,-11.4,22],[979,-10.4,22],[998,-10.9,22],
    [1008,-9.8,22.3],[1017,-6.7,22.8],[1026,0,22.6],
    [1036,8.7,20.5],[1043,16.9,17.8],[1054,28,14],
    [1068,38,12],[1084,48,9],[1095,60,4]
  ];
  const line=y=>{
    const [a,w]=section(cut,y);
    const split=fade(998,1035,y);
    return [s*a-1.45*(1-split)+.55*sin(.081*y)+s*split*.85,w];
  };
  // Measure inwards from the actual edge of the sweater. Short folds
  // spread out from different points on the two sides of the V.
  const easeIn=(side,x,y)=>{
    const [width,bias]=section(edgeLine,y-2*side);
    return width-side*(x+bias);
  };
  const gather=(x,y)=>{
    if(y<925 || y>1043)return 0;
    const side=x<0?-1:1;
    const d=easeIn(side,x,y);
    const pinch=(height,angle,bow,width,reach)=>{
      const t=y-height-d*(angle+bow*d);
      const w=width+.072*max(d,0);
      return (soft(t,w)-.75*soft(t-1.18*w,.78*w))*soft(d-6,reach);
    };
    const bunch=side<0
      ? 1.98*pinch(1004,-.68,.006,3.92,22)
       +1.26*pinch(975,.35,-.007,2.51,13)
       +.83*pinch(957,-.33,-.004,3.4,11)
      : 1.34*pinch(1014,-.29,.004,4.21,15)
       +1.91*pinch(978,.78,-.008,3.25,20)
       +1.04*pinch(963,.46,-.014,2.52,11);
    const seam=fade(1,13,abs(x+1.45))*fade(925,945,y)*(1-fade(1020,1043,y));
    return seam*fade(-5,6,d)*(bunch+.96*soft(d-6.5,4.4)*soft(y-980,46));
  };
  const fall=(x,y)=>{
    const a=abs(x);
    const pull=soft(y-986,62);
    const side=x<0?-1:1;
    const ridge=a-15-.208*(y-964)-side*1.6-1.83*sin(.066*y+side);
    const tuck=a-24-.45*(y-985)+1.4*sin(y*.101+side*1.3);
    const crease=1.62*soft(ridge,6)-1.02*soft(ridge+5,3.4)
      +.91*soft(tuck,4.1)-.75*soft(tuck-5,4);
    const button=soft(a-11,8)*(.88*soft(y-1001-.25*x,4.1)+.59*soft(y-957+.22*x,3.3));
    const gathered=soft(a-16,13)*(.79*soft(y-991+.68*a,2.98)-.46*soft(y-995+.7*a,2.88));
    // Short oblique tension lines die away as the jersey slips under
    // the sweater. Their angle and spacing differ across the button band.
    const path=y-981+.57*a+3.3*side+1.8*sin(a*.19+side);
    const wrinkle=.79*soft(path,3.9)-.46*soft(path+5.3,3.4)
      +.57*soft(path-26+side*.39*a,4.3)-.34*soft(path-20+side*.39*a,3.);
    return pull*(1.14*crease+.63*gathered)*fade(3,12,a)-button*1.38
      +(.46*sin(x*.28+y*.078)+wrinkle)*soft(a-23,18);
  };
  function body(x,y){
    const drape=.82*fall(x,y)+gather(x,y);
    const press=(1-fade(932,960,y))*2.3+fade(28,48,abs(x))*1.2;
    const buried=11*fade(4,18,abs(x+1.5)-max(0,(y-917)*.493));
    const lift=4.21+drape-press-buried+4.7*fade(1010,1055,y)*(1-fade(17,46,abs(x)));
    return chest(x,y,lift-7*(1-fade(908,927,y)));
  }
  function shade(x,y,z){
    const a=abs(x);
    const edge=-easeIn(x<0?-1:1,x,y);
    const contact=fade(-12,2,edge)*(1-fade(1030,1080,y));
    const top=soft(y-1053,17)*fade(10,32,a);
    const occlusion=1+.088*min(0,gather(x,y))+.083*min(0,fall(x,y));
    return occlusion*(.97-.46*contact-.21*top)*(1-.12*soft(y-925,26))*shadow(x,y,z);
  }

  // A continuous chest panel disappears under the knit on each side.
  // Enough cloth remains behind the placket for side and downward views.
  const jersey=(u,v)=>{
    const y=908+165*v,[a,w]=line(y);
    // Tuck the shoulder seam behind the standing collar.
    const across=blend(.88*fade(1055,1078,y),1,u);
    const x=blend(a+s*(w-3.7),s*(27+47*fade(921,1068,y)),across);
    const p=body(x,y);
    p.z-=4*fade(43,67,abs(x))+12*fade(1057,1080,y);
    return p;
  };
  const facing=(u,v)=>{
    const y=908+146*v, [a,w]=line(y);
    const x=a+s*w*u;
    const p=body(x,y);
    // The doubled strip bends less than the single layer beside it.
    const seam=soft(y-977,42);
    p.z+=seam*(.94*soft(y-980+.54*x,6.1)-.56*soft(y-987+.48*x,3.94)
      +.81*soft(y-951-.39*x,5.14)-.46*soft(y-945-.41*x,3.9));
    p.x+=.67*seam*sin(.143*y);
    const open=fade(1013,1052,y);
    const outer=fade(.63,1,u),rim=soft(u-.051,.055);
    const lip=s>0?2.65:.88;
    const loose=soft(y-1040,10);
    const bend=sin(PI*u);
    p.z+=lip+.69*bend+rim*.31-outer*.36
      +open*(7.1-4.8*u)+loose*(3.97-3.13*u+1.45*bend);
    p.z-=15*fade(1044,1054,y)*fade(.1,.94,u);
    p.z-=(s>0?1.24:1.86)*(1-fade(938,966,y));
    p.z-=.64*soft((u-.49)*w,5.2)*(soft(y-1000,5.3)+soft(y-956,5.2));
    p.y+=open*(1.7*s-4.3*u)+1.3*bend*loose;
    p.x+=s*open*(.84*sin(PI*u)-.85);
    return p;
  };
  // Wrap turned edges back into the fabric with a rounded cross section.
  function hem(fn,across,depth,n,tone,color=0xe1e0d9){
    panel(color,5,n,(u,v)=>{
      const p=fn(v),a=PI*u;
      return p.addScaledVector(across(v),.62*sin(a)).addScaledVector(depth(v),.68*(1-cos(a)));
    },(u,v)=>tone(v)*(.95-.31*u));
  }
  const back=()=>new V(0,0,-1);
  // The collar stand follows the neckline behind the two folded points.
  const join=facing(0,65/68);
  const inner=[
    [0,s*join.x,join.y,join.z],[.11,28.3,1058,196],[.21,36,1071,183],
    [.30,45,1085,168],[.42,63,1096,145],[.56,77,1104,101],
    [.76,58,1105,52],[1,0,1104,31]
  ];
  const band=u=>{
    const [x,y,z]=section(inner,u);
    const lift=fade(.025,.22,u)*(1-fade(.38,.56,u));
    const fit=x*(1-.142*fade(.17,.41,u)*(1-fade(.49,.72,u)));
    // The relaxed head pose leans left here. Follow that offset through
    // the sides of the stand, keeping the two collar points in place.
    const side=fade(.37,.55,u)*(1-fade(.57,.75,u));
    const offset=(s<0?12.5:-4.2)*side+3.8*soft(u-.79,.09);
    const width=fit+(3.6-1.12*s)*lift+offset;
    return new V(s*width,y+1.9*s*soft(u-.28,.16)*fade(0,.19,u),z+2.5*lift);
  };
  const neck=k=>k<13?facing(0,(52+k)/68):band((k-13)/48);
  // Let the lining fall inside the shirt. Give the stand a little room
  // beside the neck, closing the fold again at the bottom of the V.
  const opening=k=>fade(1,15,k)*(1-fade(36,53,k));
  panel(0xd1c8bc,61,14,(u,v)=>{
    const k=61*u,p=neck(k);
    const room=opening(k);
    const drop=1-(1-v)**2.65;
    const roll=fade(17,30,k);
    p.x-=s*room*(1.25+(1.91-1.05*s)*roll)*drop+p.x*.35*fade(.1,1,v);
    p.y-=(2+11*fade(1,21,k))*v*v+room*(12.6+6.5*fade(10,21,k)-(4.3-1.35*s)*roll)*drop;
    p.z=blend(p.z,103,.58*v);
    return p;
  },(u,v)=>{
    const k=61*u;
    const depth=v*(1+.59*fade(14,30,k));
    return .055-.014*s+.65*exp(-7.7*depth)+.047*(1-opening(k));
  });
  panel(0xcac8bf,32,6,(u,v)=>{
    const t=.16+.84*u,p=band(t);
    p.x*=1+.07*v;
    p.y-=(32+16*fade(.17,.45,t))*v;
    p.z+=(p.z-102)*.12*v-20*fade(0,.62,v)*(1-fade(.19,.44,t));
    return p;
  },(u,v)=>.79-.24*v);
  // The crease runs around the neck. The free edge bows over the chest
  // and then turns under the sweater near the shoulder.
  const edge=[
    [0,53.4,1017,213.8],[.095,52.96,1031.9,215.8],
    [.215,52.5,1048,211.6],[.335,53.25,1059.5,190.5],
    [.48,59.2,1068,169.3],[.64,68.3,1070,138],[.82,75.8,1066,101],[1,67,1062,66]
  ];
  const thickness=u=>1.36+.18*(1-u);
  const leaf=(u,v)=>{
    const p=band(.672*v);
    const [x,y,z]=section(edge,v);
    const tip=soft(v,.32);
    const crest=sin(PI*u);
    const f=new V(s*(x+.85*s*tip),y+2.8*s*tip,z-1.24*s*tip);
    p.lerp(f,u);
    p.x+=s*(.86*sin(PI*u)*tip+.83*soft(v-.39,.26)*sin(PI*u*1.55));
    p.y+=crest*(3.22-5.94*tip+.98*s*tip)+1.21*soft(v-.33,.21)*u;
    p.z+=thickness(0)+2.16*fade(0,.35,u)+3.95*crest+2.2*sin(PI*Math.sqrt(u))*soft(v-.43,.35)
      +2.46*sin(1.44*PI*u)*tip+.82*crest*cos(PI*(v*4+.36*s));
    // A little roll at the pressed edge and soft tension near the neck.
    p.z+=.72*soft(u-.88,.13)*cos(8*v+.25*s)*soft(v,.42)
      +crest*soft(v-.37,.25)*(.94*sin(u*13+4*v+s)+.65*sin(v*19-4*u));
    // Let the free corners buckle where the sweater supports them.
    const bend=soft(v-.13-.21*(1-u)+.037*s,.068+.053*(1-u));
    const curl=soft(u-.93,.28)*soft(v-.032,.134);
    p.z+=u*(1.82*bend+1.96*curl-1.37*soft(v-.27+.041*s,.091));
    p.z+=crest*soft(v+.19*u-.327+.026*s,.077)*1.73;
    p.y+=u*soft(v,.24)*(1.62*sin(5.7*u+.92*s)+1.36*curl);
    p.x-=s*(1.24*bend+.94*curl)*u;
    return p;
  };

  const shadow=collarShade(leaf);
  panel(0xf0efe9,26,62,jersey,(u,v,x,y,z)=>{
    const [a,w]=line(y);
    return shade(x,y,z)*(1-.18*soft(x-a-s*w,2.65));
  });

  panel(0xf4f3ec,16,68,facing,(u,v,x,y,z)=>{
    const tuck=s<0?1-.28*(1-fade(1013,1045,y)):1;
    const d=min(Math.hypot(x+1.6,y-1000),Math.hypot(x+1.3,y-956));
    const cast=1-.68*soft(d,6.48)-(s<0?.55:0)*soft(Math.hypot(x+20,y-1041),6.4);
    return shade(x,y,z)*tuck*cast*(1-.12*soft(u-.928,.07));
  },(u,v)=>[22*u,v*146,-3]);
  for(const k of [0,1]){
    const lip=v=>facing(k,v);
    hem(lip,()=>new V(s*(2*k-1),0,0),back,49,v=>s<0?.79:.93);
  }
  const leafShade=(u,v)=>.962-.23*fade(.37,.65,v)-.13*(1-fade(0,.12,u))-.21*fade(.64,.95,v)
    -.22*fade(.19,.43,v)*fade(.52,1,u);
  panel(0xf8f7f2,26,43,leaf,leafShade,(u,v)=>[47*(1-u),151*v,-2]);
  // Underside and rolled hem are visible when looking up from the bench.
  const under=(u,v)=>{
    const p=leaf(u,v);
    p.z-=thickness(u);
    return p;
  };
  panel(0xd4d1c9,26,43,under,u=>.425+.34*u);
  hem(v=>leaf(1,v),()=>new V(s,0,0),back,43,v=>leafShade(1,v));
  hem(u=>leaf(u,0),()=>new V(-.57*s,-.81,0),u=>new V(0,0,-thickness(u)/1.36),26,u=>leafShade(u,0));
  panel(0xf2efe8,6,43,(u,v)=>{
    const p=leaf(0,v);
    p.z-=thickness(0)*u;
    p.y+=.53*sin(PI*u);
    p.x-=s*.62*sin(PI*u);
    return p;
  },(u,v)=>leafShade(0,v)*(1-.135*u));

  function mounting(u,y){
    const v=(y-908)/146.0;
    const p=facing(u,v);
    const horizontal=facing(u+s*.01,v).sub(facing(u-s*.01,v)).normalize();
    const along=facing(u,v+.002).sub(facing(u,v-.002));
    const normal=new V().crossVectors(horizontal,along).normalize();
    return new T.Matrix4().makeBasis(horizontal,normal.clone().cross(horizontal),normal).setPosition(p);
  }
  // A narrow sewn slot remains visible at the open neck.
  function buttonhole(u,y,horizontal){
    // Follow the turn of the cotton instead of bridging it with a flat bar.
    const [x,w]=line(y);
    const at=(a,b,z)=>{
      const h=y+(horizontal?-.71*a:b);
      const [edge,width]=line(h);
      const across=x+s*u*w+(horizontal?.93*b:a);
      const p=facing(s*(across-edge)/width,(h-908)/146);
      p.z+=z;
      return p;
    };
    thread(t=>at(0,10.57*(t-.5),.055),.32,0xac9d8d,10);
    for(const d of [-1,1]){
      thread(t=>at(d*.42,10.91*(t-.5),.145),.265,0xe1dbcf,12);
      thread(t=>at(1.32*(t-.5),d*5.28,.155),.24,0xd6cfc4,6);
    }
  }
  // The thin shell rim catches a highlight above a dished centre.
  function shell(u,y,twist){
    const matrix=mounting(u,y).multiply(new T.Matrix4().makeRotationZ(twist));
    function mount(g,c,batch=buttons,shade){
      paint(batch,g.applyMatrix4(matrix).scale(.001,.001,.001),c,shade);
    }
    const shape=[[0,.14],[3.8,.14],[4.84,.32],[5.17,.61],[5.29,1.46],[5.17,1.88],
      [4.92,2.12],[4.57,2.19],[4.31,2.12],[3.95,1.75],[3.69,1.53],[3.32,1.47]];
    const rim=new T.LatheGeometry(shape.map(pt=>new T.Vector2(...pt)),40).rotateX(PI/2);
    mount(rim,0xf4f0df,buttons,(i,x,y)=>.944+.048*sin(x*1013+y*730));
    const plate=new T.Shape();
    plate.absarc(0,0,3.36,0,2*PI,false);
    for(const x of [-1,1])for(const y of [-1,1]){
      const hole=new T.Path();
      hole.absarc(x*1.31,y*1.31,.716,0,2*PI,true);
      plate.holes.push(hole);
      mount(new T.CylinderGeometry(.716,.59,1.29,12,1,true).rotateX(PI/2)
        .translate(x*1.31,y*1.31,.817),0x80796b);
      mount(new T.CircleGeometry(.64,12).translate(x*1.31,y*1.31,.185),0x5e5851);
    }
    mount(new T.ShapeGeometry(plate,15).translate(0,0,1.47),0xe1dccc);
    for(const x of [-1,1])for(const d of [-.14,.14]){
      const bridge=new T.CubicBezierCurve3(new V(x*1.31+d,-1.31,.61),
        new V(x*1.31+d,-1.57,2.23),new V(x*1.31+d,1.57,2.27),new V(x*1.31+d,1.31,.61));
      mount(new T.TubeGeometry(bridge,10,.175,6),0xf9f8ef,cloth);
    }
  }
  if(s>0){
    buttonhole(.422,1041,true);
    buttonhole(.48,1000,false);
    buttonhole(.48,956,false);
    shell(.47,1000,.095);
    shell(.5,956,-.087);
  }else{
    shell(.391,1041,-.22);
  }
  return {band:u=>toMetres(band(u)),shadeUnder:(x,y,z)=>shadow(1000*x,1000*y,1000*z)};
}
