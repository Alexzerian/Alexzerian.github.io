import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {twillRain} from './moisture.js';

// Match wet wool on the sleeves and lapels. Filter the weave before it is
// smaller than a screen pixel so it doesn't sparkle on distant camera moves.
export function woolRain(shader){
  twillRain(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',`
    float pixel=length(fwidth(clothSite));
    float detail=1.-smoothstep(.69,2.3,pixel);
    float herringbone=abs(fract((at.x+.26*at.z)/9.5)-.5)*9.5;
    float twill=(herringbone+at.y+.15*at.z)*.74;
    float thread=cos(twill*6.2832)*(1.-smoothstep(.29,.88,fwidth(twill)));
    vec3 fibres=showerHash(floor(at*1.17))-.5;
    float felt=dot(fibres,vec3(.36,.46,.18));
    float rim=1.-max(0.,dot(normal,normalize(vViewPosition)));
    diffuseColor.rgb*=1.21+.12*thread+detail*.46*felt;
    normal=normalize(normal+detail*.225*fibres+vec3(thread*.019));
    roughnessFactor=min(.98,roughnessFactor+.048+.12*detail*felt);
    totalEmissiveRadiance+=vec3(.012,.0125,.015)*rim*rim*(1.+detail*felt);
    #include <clearcoat_normal_fragment_begin>`);
}

// One small, mipmapped tile per garment. Alternating strokes model the two
// strands in a knit loop. RG stores slopes, B the shadows and A stray fibers.
function stitchTile(){
  const size=256, texels=new Uint8Array(size*size*4);
  const height=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=x+y*size, u=x/16, v=y/16;
    const col=Math.floor(u), dx=u-col-.5;
    const thread=v-.84*abs(dx)+.058*sin(2*PI*(u*3+v)/16);
    const leg=.5+.5*cos(2*PI*thread);
    const pair=.5-.5*cos(4*PI*dx);
    const fuzz=(Math.imul(i^(i<<7),0x73154a19)>>>24)/255;
    height[i]=.44*leg+.35*pair+.21*pair*leg+.17*fuzz;
    texels[i*4+2]=64+Math.round(150*height[i]);
    texels[i*4+3]=Math.floor(fuzz*255);
  }
  const at=(x,y)=>height[(x&255)+(y&255)*size];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(x+y*size)*4;
    texels[i]=128+Math.round(100*(at(x-1,y)-at(x+1,y)));
    texels[i+1]=128+Math.round(100*(at(x,y-1)-at(x,y+1)));
  }
  const tex=new T.DataTexture(texels,size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

let knitTile;
function knitwear(shader){
  shader.uniforms.knitLoop={value:knitTile??=stitchTile()};
  shader.vertexShader='attribute vec3 weave; varying vec3 fabric;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nfabric=weave;');
  shader.fragmentShader='uniform sampler2D knitLoop; varying vec3 fabric;\n'+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',`
    // The body, collar and button band each have their own grain direction.
    // Mip levels filter the individual loops. Fade the wider rib relief only
    // when a whole ridge is smaller than a screen pixel.
    vec4 loopTex=texture2D(knitLoop,fabric.xy/16.)-.5;
    float phase=1.5707963*fabric.x;
    float rib=(1.-smoothstep(1.3,3.7,fwidth(phase)))*step(1.5,fabric.z);
    float yarn=mix(.3,1.,step(.5,fabric.z));
    float crest=cos(phase);
    vec2 grad=(1.51*loopTex.xy+vec2(rib*.26*sin(phase),0.))*yarn;
    vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
    vec2 stx=dFdx(fabric.xy),sty=dFdy(fabric.xy);
    vec3 across=cross(dy,normal),along=cross(normal,dx);
    vec3 U=across*stx.x+along*sty.x,V=across*stx.y+along*sty.y;
    float inv=inversesqrt(max(1e-17,max(dot(U,U),dot(V,V))));
    normal=normalize(normal+(grad.x*U+grad.y*V)*inv);
    float nap=1.-abs(dot(normal,normalize(vViewPosition)));
    diffuseColor.rgb*=1.+yarn*(1.16*loopTex.b+.32*loopTex.a)
        +rib*(.16*crest-.18*pow(.5-.5*crest,3.));
    roughnessFactor=clamp(roughnessFactor+.13*loopTex.a,.61,.95);
    float wool=step(.5,fabric.z);
    totalEmissiveRadiance+=vec3(.014,.0125,.012)*nap*nap*yarn;
    totalEmissiveRadiance+=vec3(.0027,.002,.0015)*wool*(1.+loopTex.b);
    #include <clearcoat_normal_fragment_begin>`);
}

const {sin,cos,PI,sqrt,abs,exp,min,max}=Math;
const V=T.Vector3;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=(a,b,t)=>T.MathUtils.smoothstep(t,a,b);
const wave=(v,w)=>exp(-(v*v)/(w*w));

function section(rows,t) {
  const n=rows.length;
  let i=1;
  while(i<n-1 && rows[i][0]<t)i++;
  const a=rows[max(0,i-2)],b=rows[i-1],c=rows[i],d=rows[min(n-1,i+1)];
  const width=c[0]-b[0],s=max(0,min(1,(t-b[0])/width));
  const result=[];
  for(let j=1;j<b.length;j++) {
    const l=(c[j]-a[j])*width/(c[0]-a[0]),r=(d[j]-b[j])*width/(d[0]-b[0]);
    result.push(mix(b[j],c[j],s*s*(3-2*s))+s*(1-s)*((1-s)*l-s*r));
  }
  return result;
}

const shape=[
  [.526,.194,.020,.158,.100],[.610,.204,.027,.165,.096],
  [.652,.207,.035,.168,.080],[.681,.201,.041,.165,.073],
  [.720,.194,.048,.166,.067],[.790,.199,.057,.160,.060],
  [.887,.218,.067,.158,.067],[.966,.227,.075,.145,.088],
  [1.019,.230,.077,.132,.099],[1.055,.213,.078,.111,.098],
  [1.078,.158,.084,.084,.087],[1.093,.107,.091,.082,.073],
  [1.102,.077,.103,.072,.065]
];

function jacket(side,u,y,raise=0) {
  const [w,z,d,cut]=section(shape,y);
  const a=mix(Math.asin(cut/w),PI,u);
  const h=y-.68+.052*sin(a*2.2+.1*side*sin(a));
  const pleat=.007*wave(h-.085,.019)-.004*wave(h-.059,.013)+.005*wave(h-.032,.012);
  const folds=.0032*sin(12*a-y*5)*wave(y-.885,.157)+.0019*cos(22*a+8*y)*wave(y-.702,.124);
  const roll=.004*wave(u-.018,.022);
  const r=raise+.74*pleat+folds+roll;
  return new V(side*(w+r)*sin(a),y,z+(d+r)*cos(a));
}

function front(x,y,offset=0) {
  const [w,z,d]=section(shape,y);
  const a=x/w;
  const h=y+.028*a*a+.022*a+.006*sin(14*x+1.9)*wave(y-.806,.14);
  const crumple=.0062*sin(108*h)*wave(h-.707,.073)+.0014*sin(147*h)*wave(h-.806,.126)+.0022*cos(86*h+13*x)*wave(h-.914,.09);
  return new V(x,y,z+(d-.009+crumple)*sqrt(max(.001,1-a*a))+offset);
}

const skirt=[
  [0, .140,.639,.246, .184,.611,.332, .207,.593,.433, .218,.527,.515],
  [.049,.175,.624,.227, .206,.597,.317, .234,.559,.408, .247,.465,.502],
  [.108,.203,.607,.198, .231,.552,.293, .255,.497,.394, .266,.340,.466],
  [.174,.217,.584,.162, .244,.518,.250, .261,.443,.355, .281,.239,.402],
  [.217,.222,.572,.138, .243,.498,.217, .271,.431,.337, .288,.226,.358],
  [.246,.224,.564,.116, .240,.486,.191, .274,.421,.302, .293,.340,.334],
  [.28,.225,.553,.102, .233,.475,.170, .257,.422,.269, .268,.417,.304],
  [.37,.225,.551,.052, .229,.473,.099, .237,.426,.151, .251,.416,.200],
  [.46,.217,.558,.003, .224,.475,.021, .222,.424,.028, .239,.415,.046],
  [.59,.198,.557,-.065, .202,.470,-.087, .200,.424,-.126, .216,.414,-.140],
  [.72,.156,.551,-.120, .154,.470,-.160, .169,.422,-.222, .191,.415,-.281],
  [.758,.139,.550,-.130, .138,.470,-.176, .155,.422,-.265, .183,.409,-.317],
  [.812,.111,.555,-.143, .112,.459,-.177, .126,.425,-.292, .142,.283,-.346],
  [.895,.064,.554,-.150, .069,.463,-.182, .074,.424,-.303, .083,.232,-.350],
  [1,0,.553,-.155, 0,.461,-.186, 0,.426,-.302, 0,.254,-.343]
];

function tail(side,u,v) {
  const coords=section(skirt,u),p=jacket(side,u,.652);
  const rows=[[0,p.x*side,p.y,p.z]];
  for(let i=0;i<4;i++)rows.push([(i+1)/4,...coords.slice(i*3,i*3+3)]);
  const [x,y,z]=section(rows,v);
  const r=v*(.005*sin(44*u+5*v+side*(1-u))+.003*sin(68*u+3*v));
  const depth=z+r*cos(PI*u),drape=ease(.309,.339,abs(depth));
  const pressure=.0116*wave(depth-.304,.049)*wave(u,.084);
  const knee=.013*wave(depth-.469,.086)*wave(y-.544,.082);
  return new V(side*(x+r*sin(PI*u)+knee),max(y+r*.32-pressure,.414-.22*drape),depth);
}

export function longcoat(root,envMap) {
  const wool=[],cloth=[],buttons=[];
  const placketLine=[
    [0,-.003,.918,.23],[.15,.013,.945,.231],[.36,.031,.984,.224],
    [.56,.044,1.021,.219],[.74,.055,1.055,.204],[.89,.060,1.084,.18],
    [1,.061,1.106,.157]
  ];
  const collarLine=[
    [0,.059,1.106,.167],[.17,.079,1.114,.151],[.34,.089,1.13,.128],
    [.55,.087,1.13,.076],[.74,.062,1.128,.036],[1,0,1.123,.019]
  ];

  function paint(batch,g,color,tint) {
    const p=g.attributes.position,c=new T.Color(color),rgb=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const tone=tint?tint(i,p.getX(i),p.getY(i),p.getZ(i)):1;
      rgb[i*3]=c.r*tone;
      rgb[i*3+1]=c.g*tone;
      rgb[i*3+2]=c.b*tone;
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(batch===cloth&&!g.attributes.weave){
      const coords=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){
        coords[3*i]=640*(p.getX(i)+.14*p.getZ(i));
        coords[3*i+1]=742*(p.getY(i)+.09*p.getZ(i));
      }
      g.setAttribute('weave',new T.BufferAttribute(coords,3));
    }
    g.deleteAttribute('uv');
    batch.push(g);
  }
  function patch(batch,color,n,m,fn,tint,mapping) {
    const g=new T.BufferGeometry(),vertices=[],index=[],weave=[];
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const p=fn(i/n,j/m);
      vertices.push(p.x,p.y,p.z);
      if(mapping)weave.push(...mapping(i/n,j/m,p));
      if(i*j){
        const c=(n+1)*j+i,a=c-n-2;
        index.push(a,a+1,c,c,c-1,a);
      }
    }
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    if(mapping)g.setAttribute("weave",new T.Float32BufferAttribute(weave,3));
    g.setIndex(index);
    g.computeVertexNormals();
    paint(batch,g,color,tint);
  }
  function cord(batch,color,r,fn,n=20) {
    const points=Array.from({length:n+1},(_,i)=>fn(i/n));
    const c=new T.CatmullRomCurve3(points);
    paint(batch,new T.TubeGeometry(c,n,r,5),color);
  }
  // A recessed four-hole resin button. Orient it in the local plane of
  // the placket, including the two that turn up onto the collar.
  function fastening(rib,v,angle){
    const at=(u,t)=>rib(u,t);
    const p=at(.5,v),right=at(.45,v).sub(at(.55,v)).normalize();
    const along=at(.5,v+.003).sub(at(.5,v-.003)).normalize();
    const normal=new V().crossVectors(right,along).normalize();
    const axis=new T.Matrix4().makeBasis(right,normal.clone().cross(right),normal)
      .multiply(new T.Matrix4().makeRotationZ(angle)).setPosition(p);
    const part=(g,tone,group=buttons)=>paint(group,g.scale(.001,.001,.001).applyMatrix4(axis),tone);
    const profile=[[0,-.4],[6.4,-.4],[7.75,-.15],[8.46,.48],[8.7,1.4],[8.62,2.26],
      [8.28,3.01],[7.74,3.36],[7.06,3.53],[6.47,3.35],[5.94,2.93],[5.56,2.44],
      [5.31,2.17],[4.76,2.09],[3,2],[0,1.96]];
    part(new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),36).rotateX(PI/2),0x262428);
    for(const x of [-1,1])for(const y of [-1,1]){
      part(new T.CircleGeometry(.98,14).translate(x*1.65,y*1.65,2.09),0x050405);
      part(new T.TorusGeometry(.98,.12,5,14).translate(x*1.65,y*1.65,2.09),0x171518);
    }
    for(const s of [-1,1])for(const d of [-.19,.19]){
      const path=new T.QuadraticBezierCurve3(new V(-1.67,s*1.67+d,1.94),
        new V(0,d,3.62+.34*s),new V(1.67,-s*1.67+d,1.94));
      part(new T.TubeGeometry(path,9,.225,5),0x6d6663,cloth);
    }
  }
  const grain=(i,x,y,z)=>.95+.043*sin(913*x+433*y+121*z)+.024*sin(1711*z+911*y);
  const seam=(r,fn,n)=>cord(wool,0x191a1e,r,fn,n);
  const edge=(r,fn,n)=>cord(wool,0x26272a,r,fn,n);
  const seatStart=.652;
  const spacing=.00715;
  // Lines of stitches follow the opening as it pulls the knit toward each shoulder.
  const wale=(x,y)=>x+.00145*sin(24*y+x*22)
    -ease(.868,1.062,y)*(.23*x+.009*Math.sign(x)*ease(.003,.065,abs(x)));
  const knit=(u,v)=>{
    const y=mix(.574,1.005+.067*ease(.065,.354,abs(u-.5)),v);
    const x=(u-.5)*(.239+.121*(1-ease(.650,.739,y))-.056*ease(1.033,1.089,y));
    const scoop=.055*ease(1.011,1.067,y)*(1-ease(.023,.059,abs(x)));
    return front(x,y,.00073*cos(2*PI*wale(x,y)/spacing)-.003*wave(y-.61,.006)-scoop);
  };
  patch(cloth,0x48403b,176,52,knit,(i,x,y,z)=>{
    const band=wave(abs(x)-.018-.46*(y-.913),.017)*ease(.89,.94,y);
    return (.84+.13*cos(2*PI*wale(x,y)/spacing)+.024*cos(706*y))*(1-.36*band);
  },(u,v,p)=>[4*wale(p.x,p.y)/spacing,p.y*595,2]);
  cord(cloth,0x16171b,.0025,t=>knit(t,0),30);
  patch(cloth,0x191a1e,48,5,(u,v)=>{
    const p=knit(u,0);
    return p.add(new V(-.029*v*p.x/.18,-.007*sin(PI*v),-.060*v));
  });
  for(const s of [-1,1]) {
    const coat=(u,v)=>jacket(s,u,mix(seatStart,1.086,v));
    patch(wool,0x202126,56,42,coat,grain);
    patch(wool,0x202126,60,29,(u,v)=>tail(s,u,v),grain);
    const hem=(t,v)=>{
      const p=tail(s,t,1);
      return p.lerp(tail(s,t,.966),v*v).add(new V(-s*.004*v*sin(t*PI),-.002*sin(PI*v),-.004*v*cos(t*PI)));
    };
    patch(wool,0x191a1e,60,4,hem);
    edge(.002,t=>tail(s,t,1),60);
    seam(.0018,t=>tail(s,0,t),29);
    seam(.0019,t=>coat(0,t),30);
    if(s>0){
      seam(.00145,t=>coat(1,t),28);
      seam(.00145,t=>tail(s,1,t),24);
    }
    const welt=(u,v)=>jacket(s,.148+.080*v+.029*u,.665+.139*v-.006*u,.002+.004*sin(PI*u));
    patch(wool,0x24252a,5,16,welt);
    seam(.0019,t=>welt(1,t),16);
    const lapel=[
      [0,.061,.780,.065,.78],[.22,.061,.834,.093,.831],
      [.53,.070,.915,.131,.893],[.781,.080,.982,.154,.963],[.82,.081,.992,.157,.974],
      [.856,.082,1.004,.150,.980],
      [1,.085,1.053,.110,1.004]
    ];
    const fold=(u,v,drop=0)=>{
      const [a,b,c,d]=section(lapel,v);
      const x=s*mix(a,c,u),y=mix(b,d,u);
      const roll=.011*sin(PI*u)*ease(0,.41,v)+.003*wave(u-.08,.17);
      return front(x,y,.018+roll+.004*u-drop);
    };
    patch(wool,0x26272b,14,44,fold,grain);
    for(const u of [0,1]){
      patch(wool,0x191a1e,2,44,(t,v)=>fold(u,v,.023*t));
      edge(.0018,t=>fold(u,t),44);
    }
    const collar=[
      [0,.085,1.053,.212, .110,1.004,.211],
      [.067,.084,1.073,.189, .138,1.011,.196],
      [.09,.084,1.078,.181, .146,1.014,.193],[.115,.084,1.084,.175,.146,1.021,.184],
      [.22,.090,1.095,.148, .142,1.052,.135],
      [.42,.096,1.113,.098, .143,1.064,.061],
      [.69,.069,1.114,.020, .099,1.058,-.019],
      [.85,.038,1.115,.005, .049,1.062,-.034],
      [1,0,1.115,0, 0,1.062,-.041]
    ];
    const turn=(u,v)=>{
      const [x,y,z,a,b,c]=section(collar,u);
      const p=new V(s*mix(x,a,v),mix(y,b,v),mix(z,c,v));
      const bulge=sin(PI*v);
      p.y+=.005*bulge;
      p.x+=s*.005*bulge*sin(PI*u);
      p.z+=.007*bulge*cos(PI*u);
      return p.lerp(fold(v,1),1-ease(0,.075,u));
    };
    patch(wool,0x25262a,44,10,turn,grain);
    patch(wool,0x1b1c20,44,3,(u,v)=>turn(u,1).lerp(turn(u,0).add(new V(0,-.060,0)),v));
    patch(wool,0x1d1e22,36,4,(u,v)=>turn(u,0).lerp(new V(s*.077*sin(.85+u*(PI-.85)),1.080,.104+.080*cos(.85+u*(PI-.85))),v));
    edge(.0025,t=>turn(t,0),44);
    edge(.0019,t=>turn(t,1),44);
    seam(.0012,t=>fold(t,1),12);
    for(const y of [.678,.756,.834]){
      const u=.062;
      const pin=jacket(s,u,y,.003);
      if(s<0){
        seam(.0013,t=>jacket(s,u+.041*(t-.5),y,.001),7);
        continue;
      }
      const axis=jacket(s,u,y,1).sub(jacket(s,u,y)).normalize();
      const rotation=new T.Quaternion().setFromUnitVectors(new V(0,0,1),axis);
      const button=(g,color,x,z)=>paint(wool,g.translate(x,0,z).applyQuaternion(rotation).translate(...pin.toArray()),color);
      button(new T.CylinderGeometry(.0105,.0109,.0045,24).rotateX(PI/2),0x101013,0,0);
      button(new T.TorusGeometry(.0089,.0012,5,24),0x2c2c30,0,.002);
      for(const i of [-1,1])button(new T.CircleGeometry(.00165,8),0x070709,.0027*i,.0024);
    }
    // Fold the soft polo over a separate neck band. Each side has a slightly
    // different roll and tip, like an unbuttoned collar under a heavy sweater.
    const band=[
      [0,0,1.023,.201],[.11,.021,1.054,.196],[.21,.032,1.075,.183],
      [.30,.043,1.089,.168],[.42,.064,1.096,.145],[.56,.078,1.104,.101],
      [.76,.058,1.105,.052],[1,0,1.104,.031]
    ];
    const shirtBand=(u,v)=>{
      const [x,y,z]=section(band,u);
      const lift=.004*s*wave(u-.28,.16);
      v=1-(1-v)*ease(.293,.56,u);
      return new V(s*x*(1+.07*(1-v)-.142*ease(.17,.41,u)*(1-ease(.49,.72,u))),y+lift-.048*(1-v),z+(z-.102)*.13*(1-v));
    };
    patch(cloth,0xb9b6af,29,6,(u,v)=>shirtBand(.293+.707*u,v));
    patch(cloth,0xcac7c0,40,5,(u,v)=>{
      const p=shirtBand(u,1);
      p.x*=1-.39*v;
      p.z=mix(p.z,.103,.39*v);
      p.y-=.015*v*v;
      return p;
    });
    const white=(u,v)=>{
      const top=shirtBand(.392*u,1);
      const x=mix(s*.005*u,top.x,v),y=mix(.912,top.y,v);
      const crease=.003*sin(8*u+4*v)*sin(PI*u)*sin(PI*v);
      const p=front(x,y,.005+crease+.0016*sin(82*y+u)*u);
      p.z=mix(p.z,top.z,ease(1.005+.016*u,top.y,y));
      return p;
    };
    patch(cloth,0xd6d4cd,24,19,white,(i,x,y,z)=>grain(i,x,y,z)*(.71+.22*wave(x,.027)));
    cord(cloth,0xe4e2dc,.001,t=>shirtBand(t,1),39);
    if(s>0){
      const placket=(u,v)=>{
        const y=.910+.112*v+.009*Math.abs(u-.66)*v,x=.006-.015*u+.003*v*v;
        // Tuck the shirt seam behind the sweater at the point of the V.
        return front(x,y,.009+.001*sin(PI*u)-.003*v*v-.0034*(1-ease(.942,.964,y)));
      };
      patch(cloth,0xdeddd6,6,23,placket);
      for(const u of [0,1])cord(cloth,0xbebcb4,.0006,t=>placket(u,t),12);
    }
    const openEdge=[
      [0,.036,1.022,.222],[.19,.048,1.034,.218],[.39,.058,1.053,.207],
      [.60,.065,1.071,.174],[.79,.073,1.070,.112],[1,.072,1.062,.074]
    ];
    const polo=(u,v)=>{
      const p=shirtBand(.112+.467*v,1);
      const [x,y,z]=section(openEdge,v);
      const roll=sin(PI*u),tip=wave(v,.41);
      const outer=new V(s*(x-.009*ease(.12,.44,v))+.002*tip,y+s*.005*tip,z-.002*s*tip-.011*tip);
      const crease=.008*wave(v-.18,.19)*sin(PI*u*1.63);
      p.lerp(outer,u);
      p.y+=.007*roll-.006*wave(v-.2,.25)*u;
      p.x+=s*(.0048*roll+.0017*sin(4.5*v)*u);
      p.z+=.002+.008*roll+.002*u+(crease+.003*s*roll)*tip;
      return p;
    };
    patch(cloth,0xeceae2,20,28,polo,(i,x,y,z)=>grain(i,x,y,z)*(.8+.2*ease(.139,.212,z)));
    // Slightly rolled edge and recessed stitch line.
    const edgePoint=t=>polo(1,t);
    patch(cloth,0xb9b5ac,5,28,(u,v)=>{
      const p=edgePoint(v);
      return p.add(new V(.001*s*sin(u*PI),-.002*u,-.004*u));
    });
    cord(cloth,0xe6e4de,.00115,edgePoint,32);
    cord(cloth,0xf1eee6,.001,t=>polo(t,0),20);
    cord(cloth,0xcecbc4,.00038,t=>polo(.91,t).add(new V(s*.0003,0,.0004)),30);
    // The raised four-button neck opening has a much finer knit than the body.
    const rib=(u,v)=>{
      const [a,h,z]=section(placketLine,v);
      const across=.026*u;
      const x=s*(a+across*ease(-.02,.105,v))-.003*(1-v);
      const y=h-(.011+.005*(1-ease(.04,.21,v)))*u+.002*s;
      const dome=.0022*sin(PI*u)+.00024*cos(15*PI*u);
      const p=front(x,y,.0095+dome+.0012*s);
      p.z=mix(p.z,z+dome,ease(.59,.96,v));
      return p;
    };
    patch(cloth,0xc6c2b9,8,34,(u,v)=>{
      const p=white(1,v).lerp(rib(.57,v),u);
      p.z-=.012*u;
      return p;
    },(i,x,y)=>.78+.13*wave(x,.024));
    const eyelets=[.128,.374,.628,.885];
    patch(cloth,0x453c39,20,48,rib,(i,x,y,z)=>{
      const u=(i%21)/20,v=Math.floor(i/21)/48;
      const contact=eyelets.reduce((k,t)=>k+wave(u-.5,.31)*wave(v-t,.046),0);
      return (.84+.055*cos(9*PI*u))*(1-(s<0?.72:.24)*contact);
    },(u,v)=>[u*18,v*126,1]);
    for(const u of [0,1]){
      patch(cloth,0x2c2729,5,48,(t,v)=>{
        const p=rib(u,v);
        p.z-=t*(u?.010:.006);
        p.x+=s*(u?1:-1)*.0015*sin(t*PI);
        return p;
      },null,(t,v)=>[t*4,v*135,1]);
      cord(cloth,0x403a3b,.00068,t=>rib(u,t),48);
    }
    for(const v of eyelets){
      if(s<0){
        fastening(rib,v,-.4+.58*sin(v*9));
        continue;
      }
      const slot=t=>rib(.19+.62*t,v-.009+.018*t);
      cord(cloth,0x141113,.0011,t=>slot(t).add(new V(0,0,.00006)),14);
      for(const d of [-1,1]){
        cord(cloth,0x494042,.00043,t=>slot(t).add(new V(0,.00111*d,.00068)),14);
        const end=d<0?0:1;
        cord(cloth,0x322c30,.00055,t=>slot(end).add(new V(0,(t-.5)*.0036,.00068)),5);
      }
    }
    const stand=(u,v)=>{
      const [x,y,z]=section(collarLine,u);
      const f=.00089*cos(2*PI*31*u);
      const p=new V(s*(x+(.003+f+.009*v)*sin(PI*u)),y-.066*v,z+.007*cos(PI*u)*v+f);
      return p.lerp(rib(v,1),1-ease(0,.14,u));
    };
    patch(cloth,0x453d3a,150,14,stand,i=>.88+.17*cos(i%151*2*PI*31/150),
      (u,v)=>[u*124,v*40,2]);
    cord(cloth,0x383438,.0021,t=>stand(t,0),76);
    patch(cloth,0x242024,52,4,(u,v)=>stand(u,0).lerp(shirtBand(.448+.552*u,1),v*ease(.11,.28,u)));
  }
  {
    const p=front(-.001,1.003,.011);
    paint(buttons,new T.CylinderGeometry(.00485,.00515,.0022,20).rotateX(PI/2).translate(...p.toArray()),0xdad7ce);
    paint(buttons,new T.TorusGeometry(.00443,.00058,5,20).translate(p.x,p.y,p.z+.0011),0xefe9e1);
    for(const x of [-1,1])paint(buttons,new T.CircleGeometry(.00085,8).translate(p.x+.00129*x,p.y,p.z+.00125),0x797779);
  }
  function finish(parts,name,roughness,metalness,envMapIntensity) {
    const mat=new T.MeshStandardMaterial({vertexColors:true,envMap,envMapIntensity,roughness,metalness,side:T.DoubleSide});
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.name=name;
    mesh.castShadow=mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  finish(wool,'Black wool overcoat',.82,0,.36);
  finish(buttons,'Sweater buttons',.255,.09,.68);
  finish(cloth,'Polo and ribbed cashmere',.79,0,.34).material.onBeforeCompile=knitwear;
}
