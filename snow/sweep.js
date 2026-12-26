import {groom} from './groom.js?v=14';
import * as T from 'three';

// The crown, ear cutouts, hairline, part and nape are sculpted in the same
// millimetre space as the faces. Each row runs from the roots to the crown.
// A pair of arc lengths lets the silhouette and the hair dye blend separately.
const {cos,sin,PI,abs,min,max,pow,exp}=Math;
const sat=x=>min(1,max(0,x));
const smooth=x=>sat(x)**2*(3-2*sat(x));
function interpolate(points,t,closed=false){
  const last=points.length-1;
  const r=t*(closed?points.length:last),n=Math.floor(r),u=r-n,h=u*u;
  const get=j=>points[closed?(j+points.length)%points.length:min(last,max(0,j))];
  const a=get(n-1),b=get(n),c=get(n+1),d=get(n+2);
  return b.map((p,i)=>p+.5*u*(c[i]-a[i]+u*(2*a[i]-5*p+4*c[i]-d[i])+h*(3*(p-c[i])+d[i]-a[i])));
}

function layers(i,s){
  const elise=i===1,jp=i===5,long=elise&&s>0;
  const part=elise?-22:jp?6:-1,top=elise?236:jp?248:230;
  const wide=elise?(long?1.04:.88):jp?1.04:1.08;
  const rows=[
    [[0,156,-69],[0,174,-91],[0,194,-106],[0,222,-93],[0,225,-61],[0,230,-29]],
    [[33,146,-61],[38,168,-82],[45,194,-98],[42,218,-85],[38,224,-55],[27,231,-27]],
    [[55,120,-40],[63,141,-63],[73,165,-78],[77,195,-72],[59,219,-50],[36,228,-26]],
    [[63,81,-26],[74,105,-38],[89,125,-52],[94,165,-44],[79,201,-31],[45,222,-16]],
    [[67,91,-5],[80,108,-6],[96,107,-13],[102,155,-12],[83,197,-9],[48,220,-3]],
    [[52,34,10],[69,66,14],[88,98,17],[101,142,22],[87,194,21],[48,221,14]],
    [[41,12,19],[66,29,24],[84,71,40],[87,128,66],[76,183,58],[43,217,34]],
    [[26,0,25],[38,-8,52],[52,55,84],[50,120,101],[46,184,84],[27,213,48]],
    [[0,0,28],[0,-5,61],[0,52,95],[0,117,110],[0,181,95],[0,211,54]]
  ];
  if(elise){
    rows[0]=[[0,165,-70],[0,181,-91],[0,199,-105],[0,219,-102],[0,230,-76],[0,235,-34]];
    rows[1]=long?[[35,144,-65],[41,159,-87],[46,180,-106],[46,203,-100],[35,217,-66],[18,229,-32]]:
      [[34,152,-65],[39,170,-81],[46,179,-91],[47,190,-76],[43,205,-56],[36,220,-27]];
    if(long){
      rows[2]=[[57,94,-43],[65,114,-62],[76,150,-90],[73,181,-87],[56,201,-59],[31,219,-30]];
      rows[3]=[[61,64,-21],[77,77,-43],[92,113,-57],[98,154,-50],[74,195,-35],[44,218,-21]];
      rows[4]=[[68,27,0],[81,60,-8],[99,97,-14],[102,151,-10],[85,194,-10],[49,217,-5]];
    } else {
      rows[2]=[[54,117,-49],[63,139,-62],[73,159,-69],[78,181,-56],[67,198,-38],[55,215,-24]];
      rows[3][2]=[88,132,-39];
      rows[3][3]=[96,160,-33];
    }
    rows[5][1]=[68,50,14];rows[7][1][1]=0;
  }else if(jp){
    rows[0]=[[0,166,-77],[0,182,-96],[0,205,-116],[0,240,-100],[0,246,-73],[0,245,-32]];
    if(s>0){
      rows[1]=[[32,151,-61],[43,158,-84],[51,183,-108],[38,218,-99],[32,232,-67],[27,241,-34]];
      rows[2]=[[56,119,-44],[63,135,-62],[77,156,-77],[78,191,-72],[61,222,-56],[36,233,-27]];
    }
    rows[4][2][1]=111;
    rows[6][1]=[70,24,24];rows[6][2]=[89,60,42];rows[7][1]=[44,-5,54];rows[8][1][1]=-13;
  }else{
    rows[0]=[[0,170,-71],[0,188,-91],[0,199,-100],[0,209,-95],[0,218,-61],[0,225,-28]];
    rows[1]=[[38,153,-63],[43,169,-86],[47,192,-105],[42,217,-93],[38,226,-66],[27,228,-30]];
    rows[2][2]=[71,161,-83];rows[3][2]=[90,119,-51];
    rows[4][2]=[98,96,-14];rows[5][1]=[71,54,10];rows[7][1][1]=-9;
  }
  if(elise||jp){
    // Lift the underlayer over the hinges and taper it back down behind
    // the ears. The long outer fringe still falls across Elise's glasses.
    rows[2][0][1]=127;
    rows[2][1][1]=143;
    rows[3][0]=[56,117,-30];
    rows[3][1][1]=132;
    rows[3][2][1]=145;
    rows[4][0]=[63,117,-1];
    rows[4][1][1]=126;
    rows[4][2][1]=130;
    rows[5][0]=[54,68,24];
    rows[5][1]=[62,94,23];
    rows[5][2]=[86,106,25];
  }
  return rows.map((row,j)=>[...row.map(([x,y,z],k)=>{
    const asym=(j===0||j===8)?0:sin(j*.66+.3)*sin(k*.83)*1.68*s;
    const parting=(elise?13:jp?13:21)*(k<1?1:k===1?.77:0)*smooth((2.6-j)/1.57);
    return [s*x*(1+(wide-1)*smooth((k-.4)/1.48))+part*smooth((k-4)*.31),y+asym+parting,z+asym];
  }),[part,top,0]]);
}

export function sweep(i,map){
  const elise=i===1,jp=i===5;
  const positions=[],indices=[],texture=[],textureB=[],colors=[];
  const A=layers(i,1),B=layers(i,-1);
  const shape=A.concat(B.slice(1,-1).reverse());
  const front=elise?[401,619,2.415,2.42]:jp?[367,614,2.32,2.32]:[384,580,2.23,2.32];
  const side=elise?[1024,619,2.45,2.43]:jp?[1023,639,2.47,2.42]:[1058,600,2.55,2.39];
  const back=elise?[1808,621,2.24,2.37]:jp?[1811,634,2.29,2.39]:[1813,592,2.12,2.36];
  const seed=elise?1.2:jp?4.91:3.05;
  let random=1736*i;
  const rand=()=>((random=Math.imul(1664525,random)+1013904223>>>0)/4294967296);
  function vertex(p,shade,projected=p,turn){
    // Fit UVs to the actual border of each fringe instead of projecting
    // forehead onto the underside of a protruding curl.
    const [x,y,z]=projected,b=cos(turn)<0;
    const [cx,cy,sx,sy]=b?back:front;
    const weight=Math.acos(abs(cos(turn)));
    const factor=max(smooth((weight-.43)/.84),smooth((y-196)/36)*smooth((108-abs(z))/60));
    const lip=elise?
      (x>0?169+90*smooth(x/50)+165*smooth((x-41)/38):170+45*smooth((-x-26)/25)+144*smooth((-x-48)/25)):
      jp?166+93*smooth((abs(x)-(x>0?24:37))/32)+162*smooth((abs(x)-55)/20):
      117+106*smooth((abs(x)-32)/21)+140*smooth((abs(x)-53)/28);
    const p0=cx+(b?x:-x)*sx;
    const p1=cy-y*sy;
    const fringe=(!b&&z<-39)?smooth((abs(x)-32)/28):1;
    const v=b?min(595,p1):min(p1,lip+(p1-lip)*(1-.52*fringe));
    const s0=side[0]-(z+6)*(z<0?side[2]:side[2]*.76);
    const s1=side[1]-y*side[3];
    const sideLimit=elise?357:jp?368:331;
    const limit=sideLimit+250*smooth((z-11)/30)-111*smooth((-z-49)/38);
    const q=elise?51:jp?41:49;
    positions.push(...p);
    texture.push(p0/2172,1-max(v+12*smooth((95-v)/98),q)/724);
    textureB.push(s0/2172,1-max(q,min(s1,limit)+(.003*z*z+25)*smooth((92-s1)/93))/724,factor);
    colors.push(shade,shade,shade);
  }
  const guides=[];
  function strip(n,m,build){
    guides.push([positions.length/3,n,m]);
    const start=positions.length/3;
    for(let j=0;j<=m;j++){
      for(let k=0;k<=n;k++){
        build(k/n,j/m,k,j);
        if(k&&j){
          const d=start+j*(n+1)+k,b=d-n-1,a=b-1,c=d-1;
          indices.push(a,c,b,b,c,d);
        }
      }
    }
  }
  const across=112;
  const curves=Array.from({length:across+1},(_,k)=>A[0].map((_,j)=>interpolate(shape.map(q=>q[j]),k/across,true)));
  strip(across,28,(u,v,k)=>{
    const [x,y,z]=interpolate(curves[k],v);
    const w=u*2*PI;
    const lean=elise?-.56:jp?.59:sin(w)*1.04;
    const twist=w+lean*v+.09*sin(5*v+2*w);
    const relief=(2.3*sin(twist*11+seed)+1.5*cos(19*twist-3*v)+.65*sin(27*twist+v*8))*sin(PI*v);
    vertex([x+sin(w)*relief,y+relief*(v-.3)*2+1.5*sin(19*w+11*v)*smooth((.31-v)/.26),z-cos(w)*relief],.86+.14*smooth(v*4)+.04*relief,[x,y,z],w);
  });
  // Tapered elliptical locks travel along a 3-D spline. Last two columns
  // follow that very lock through the texture, independent of view angle.
  function lock(points,normal,count=2,depth=.52,scale=2.06,weight=0){
    const [ax,ay,az]=normal;
    const full=points.length>5;
    const segments=(points.length-1)*(full?3:4);
    function tuft(shift,w,raise,wander,cols,shade){
      const d=rand()*turn;
      strip(cols,segments,(u,t)=>{
        const [x,y,z,r,s,v]=interpolate(points,t);
        const start=interpolate(points,max(0,t-.016)),end=interpolate(points,min(1,t+.016));
        const tangent=new T.Vector3(end[0]-start[0],end[1]-start[1],end[2]-start[2]).normalize();
        const lat=new T.Vector3(ax,ay,az).cross(tangent).normalize(),up=tangent.cross(lat);
        const phi=cols===1?(u-.5)*PI:u*turn;
        const taper=smooth(t/.28);
        const k=shift*(.4*r+4*t)+wander*(.3+.9*t)*sin(7.8*t+d)*taper;
        const h=raise*taper*(r*.14+t*1.88);
        const width=(r+.13)*w;
        const lateral=k+sin(phi)*width,out=h+depth*width*cos(phi);
        const px=x+lateral*lat.x+out*up.x;
        const py=y+lateral*lat.y+out*up.y;
        const pz=z+lateral*lat.z+out*up.z;
        const dp=end[4]-start[4],dq=end[5]-start[5],f=scale*(lateral+.3*out)/max(.004,Math.hypot(dp,dq));
        positions.push(px,py,pz);
        texture.push((s+dq*f*.82)/2172,1-max(elise?55:jp?39:54,(v-dp*f*.82))/724);
        if(weight){
          const backFacing=az>.78;
          const u=backFacing?back[0]+px*back[2]:side[0]-(pz+6)*(pz<0?side[2]:side[2]*.77);
          const vv=backFacing?back[1]-py*back[3]:side[1]-py*side[3];
          const limit=backFacing?594:342+263*smooth((pz-6)/32);
          textureB.push(u/2172,1-max(jp?47:62,min(vv,limit))/724,weight*(cols===1?.5:1));
        }else textureB.push(s/2172,1-v/724,0);
        const c=shade*(.75+.23*taper)*(cols===1?1:.91+.12*cos(phi)+.04*sin(phi*3+t));
        colors.push(c,c,c);
      });
    }
    const turn=2*PI;
    tuft(0,1,0,0,7,1.04);
    for(let k=0;k<count;k++){
      tuft((k%2?1:-1)*(.6+1.2*rand()),.055+rand()*.062,1+rand()*.89,1+rand()*3.25,1,.84+.64*rand());
    }
  }
  if(elise){
    lock([[-34,190,-87,2,470,174],[-19,208,-100,9,450,129],[18,208,-111,13,352,127],
      [49,183,-99,14,282,177],[72,151,-84,12,249,247],[85,118,-73,8,210,316],
      [87,87,-56,3.9,183,369],[77,46,-45,.05,200,453]],[0,.11,-1],5);
    lock([[-34,187,-86,1,478,161],[-34,219,-87,10,477,99],[-5,233,-87,15,399,72],
      [38,226,-84,15,321,83],[77,194,-78,13,222,155],[93,161,-70,10,172,218],
      [119,135,-51,.1,116,281]],[0,.5,-1],4);
    lock([[-33,194,-80,4,499,163],[-28,221,-77,8,484,102],[-7,235,-54,10,406,73],
      [55,227,-49,9,287,82],[102,183,-47,6,193,163],[127,176,-21,.08,144,190]],[0,.7,-1],3);
    lock([[-37,184,-69,1,486,186],[-56,190,-71,9,527,155],[-76,166,-60,10,566,225],
      [-89,128,-40,7,583,287],[-81,108,-16,.09,574,344]],[0,0,-1],3);
    lock([[16,209,-59,2,1012,92],[63,201,-66,10,1122,109],[89,170,-49,10,1067,188],
      [101,131,-15,13,991,240],[104,94,2,8,915,310],[97,67,28,.15,858,410]],[1,.16,.03],3);
    lock([[44,198,-73,4,1209,141],[76,177,-83,10,1174,179],[91,142,-67,12,1130,230],
      [92,111,-60,8,1089,279],[87,78,-51,6,1044,320],[93,30,-20,.07,978,350]],[1,0,-.32],4);
  }else if(jp){
    lock([[8,186,-89,3,359,182],[-18,210,-116,17,412,132],[-8,233,-100,22,385,80],
      [21,229,-106,22,325,77],[41,200,-118,16,263,129],[45,166,-110,13,252,189],
      [61,150,-94,12,215,231],[94,158,-82,9,159,202],[106,177,-61,.08,125,167]],[.0,.17,-1],4,.72,1.6);
    lock([[18,221,-81,3,1081,108],[26,241,-67,10,1151,83],[4,252,-39,13,1229,56],
      [-20,240,-27,11,1275,86],[-44,214,-16,.1,1300,122]],[.01,1,-.32],2);
    lock([[-12,185,-85,3,401,177],[-40,189,-104,11,446,154],[-58,213,-85,17,467,97],
      [-54,238,-56,9,438,71],[-24,239,-46,.09,386,48]],[0,.3,-1],3);
    lock([[18,202,-52,4,1197,83],[48,216,-78,12,1221,78],[78,213,-66,12,1252,105],
      [89,181,-57,13,1212,208],[93,164,-41,12,1159,228],[101,181,.1,10,1067,157],[88,166,54,.1,798,246]],[1,.2,-.18],3);
    lock([[29,194,-80,3,257,100],[74,202,-68,14,189,99],[86,184,-64,12,157,162],
      [109,183,-42,8,116,172],[111,197,-36,.1,114,154]],[.5,.01,-1],3);
  }else{
    for(const s of [-1,1]){
      lock([[s*2,196,-83,2,383,118],[s*16,218,-92,11,384-s*40,83],[s*39,217,-99,16,384-s*83,78],
        [s*48,196,-98,13,384-s*110,125],[s*50,169,-100,10,384-s*129,183],
        [s*67,151,-95,13,384-s*167,221],[s*96,149,-76,9,384-s*211,222],
        [s*118,165+s*3,-55,.05,384-s*248,206]],[0,.1,-1],5,.59,1.72);
      lock([[s*8,202,-68,5,384-s*13,138],[s*35,229,-67,11,384-s*58,67],[s*69,205,-75,13,384-s*136,119],
        [s*88,165,-62,13,384-s*177,198],[s*98,137,-61,10,384-s*209,243],[s*126,133,-46,.15,384-s*243,257]],[0,.4,-1],3);
      lock([[s*60,190,-29,3,1223,84],[s*83,169,-56,13,1251,175],[s*97,148,-62,11,1219,237],
        [s*105,123,-35,10,1120,228],[s*112,113,0,8,1021,266],[s*118,126,45,.1,893,298]],[s,.3,.07],4);
    }
  }
  // Sweep past the ears and flip a few ends away from the collar. Isolated
  // flyaways follow the longer guard locks and break up the rim highlight.
  for(const s of [-1,1]){
    const mass=elise?(s===1?1:.86):jp?1:1.07;
    function sideCurl(points,angle,count=2,deep=.54){
      const path=points.map(([x,y,z,r,u,v])=>[s*(x*mass-3),y+s*sin(x*.15)*3,z,r*.87,u,v]);
      lock(path,[s,.14,angle],count,deep,1.74,.8);
    }
    if(jp){
      sideCurl([[44,221,-39,5,1151,82],[77,220,-47,14,1068,79],[99,196,-35,16,952,148],
        [106,153,-31,12,933,230],[114,134,-9,10,880,285],[118,150,25,.14,811,282]],-.13,3);
      sideCurl([[76,183,-53,5,1169,227],[92,169,-51,11,1126,226],[104,146,-34,10,1016,206],
        [107,125,-13,10,923,253],[124,113,-6,6,855,278],[128,127,2,.02,816,282]],-.5,3);
      sideCurl([[63,192,47,2,883,146],[90,158,52,11,814,233],[90,122,39,14,810,325],
        [104,86,29,12,817,389],[101,62,19,7,844,464],[93,55,14,.05,893,496]],.42);
      sideCurl([[87,109,45,4,911,314],[92,84,38,8,891,372],[88,50,35,9,861,457],
        [99,40,29,8,812,522],[112,56,27,.06,787,516]],.19,3);
      sideCurl([[68,78,45,3,890,423],[78,44,43,10,918,485],[74,28,39,9,893,539],
        [86,14,35,6,838,552],[99,25,33,.09,810,536]],.21,3);
    }else{
      const flare=elise?3:11;
      sideCurl([[47,211,-35,5,1132,112],[77,198,-41,12,1060,156],
        [97,161,-31,11,984,221],[100,131,-9,11,896,283],[108+flare,123,9,.11,842,314]],-.31);
      sideCurl([[70,198,4,4,1052,123],[91,183,2,12,1026,191],[99,152,-12,11,990,234],
        [101,110,-2,9,926,278],[110+flare*.6,99,26,4,852,320],[115+flare*.65,108,36,.02,826,333]],-.22,4);
      sideCurl([[58,181,27,5,989,177],[89,151,39,12,922,247],[95,110,35,11,881,327],
        [101,73,29,8,854,399],[108,45+flare,15,.02,858,434]],.16,4);
      sideCurl([[81,141,31,4,941,270],[97,93,28,9,908,336],[91,56,23,13,886,421],
        [88,30,20,5,877,483],[80+flare,14+flare,16,.08,860,509]],-.25,3);
      sideCurl([[81,113,26,3,945,336],[87,82,20,8,950,415],[82,39,24,8,968,498],
        [75,22,20,5,943,523],[77+flare,8+flare,13,.12,933,552]],.17);
      sideCurl([[65,81,49,3,922,433],[73,47,40,10,917,485],[68,13,44,7,934,529],
        [74+flare,2+flare,30,.05,958,562]],.38);
    }
    // The strands at the part bend back over the crown, while those on
    // the occiput taper towards the nape and follow the rear reference.
    sideCurl([[30,211,-74,1,1201,115],[43,jp?241:226,-61,12,1166,80],
      [62,jp?230:222,-32,14,1081,82],[79,205,14,11,981,111],
      [95,166,29,9,901,203],[108,143,59,.12,872,261]],.02,3);
    sideCurl([[35,204,59,3,1001,120],[54,187,76,11,913,174],[71,151,77,11,849,253],
      [80,117,72,9,837,317],[92,74,70,.1,828,377]],.83,2);
    for(let j=0;j<3;j++){
      const x=(j+.5)*22,z=99-x*.36,shift=s*11*rand();
      const bx=back[0]+s*x*back[2]*.94;
      const width=9+4*rand(),curl=jp?15:10;
      const path=[[x,159,z-1,4,bx,218],[x+7,125,z+11,width,bx+s*25,299],
        [x-4+shift,79,z+3,width+3,bx+s*6,382],[x+curl,38,z-10,width,bx+s*25,496],
        [x-3,7,z-22,width*.54,bx+s*11,558],[x+shift,-11+rand()*15,z-40,.09,bx-s*11,593]];
      lock(path.map(([x,...v])=>[s*x,...v]),[s*.26,.06,1],2,.5,1.9,.78);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(indices);
  const attr=(key,a,n=3)=>geo.setAttribute(key,new T.Float32BufferAttribute(a,n));
  attr('position',positions);attr('uv',texture,2);attr('scalp',textureB);attr('color',colors);
  geo.computeVertexNormals();
  const normals=geo.getAttribute('normal'),scalpNormal=new T.Vector3(),n=new T.Vector3();
  for(let k=0;k<(across+1)*10;k++){
    const x=positions[3*k],y=positions[3*k+1],z=positions[3*k+2];
    const strength=smooth((y-139)/24)*smooth((-z-24)/36)*smooth((197-y)/19);
    scalpNormal.set(x*.012,(y-118)*.01,-1).normalize();
    n.fromBufferAttribute(normals,k).lerp(scalpNormal,strength).normalize();
    normals.setXYZ(k,n.x,n.y,n.z);
  }
  const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.62,vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.roots={value:new T.Color(elise?0xd4a061:jp?0x9b713d:0xa86d3b)};
    shader.vertexShader='attribute vec3 scalp; varying vec3 across;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>','#include <uv_vertex>\nacross=scalp;');
    shader.fragmentShader='uniform vec3 roots; varying vec3 across;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      vec3 a=texture2D(map,vMapUv).rgb,b=texture2D(map,across.xy).rgb;
      float ga=smoothstep(.001,.07,a.g-max(a.r,a.b)),gb=smoothstep(.001,.07,b.g-max(b.r,b.b));
      vec3 hue=mix(mix(a,b,across.z),b,ga);
      hue=mix(hue,mix(a,roots,ga),gb);
      hue.g=min(hue.g,hue.r*.89+.005);
      float flax=smoothstep(.25,.36,roots.g);
      float value=dot(hue,vec3(.32,.55,.13));
      hue=mix(hue,vec3(1.5,1.,.52)*value,flax*.39);
      diffuseColor.rgb*=hue;
    `);
  };
  const hair=new T.Mesh(geo,mat);
  hair.name='Swept layers';
  return groom(hair,guides,i);
}
