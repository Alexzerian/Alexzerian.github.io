import * as T from 'three';
import {add,grid} from './tailoring.js';
import {eyeAxis,orbitHeight} from './look.js';

// The drawings live on the moving surfaces. Coordinates on the face are
// the neutral mesh, so the eyelid arc, lip line and brows follow the acting.
const sheet=`
  varying vec3 vNormal,vViewPosition;
  #include <common>
  #include <fog_pars_fragment>
  float band(float edge,float x){
    float px=max(.0001,.6*fwidth(x));
    return smoothstep(edge-px,edge+px,x);
  }
  float mark(float d,float r){
    float px=max(.001,.65*fwidth(d));
    return 1.-smoothstep(r-px,r+px,abs(d));
  }
  float wash(vec2 d,vec2 size){vec2 q=d/size;return exp(-dot(q,q));}
  vec3 lookNormal(){
    vec3 n=normalize(vNormal);
    return gl_FrontFacing?n:-n;
  }
  vec3 windowLight(){return mat3(viewMatrix)*normalize(vec3(-.843,.578,.491));}
  float edgeLight(vec3 n){
    return 1.-abs(dot(n,normalize(vViewPosition)));
  }
`;
const finish=(opacity='1.')=>`
    gl_FragColor=vec4(max(paint,vec3(.0001)),${opacity});
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function skin(shader,expression){
  shader.uniforms.expression={value:expression};
  // Evaluate the closed expression in the final lid plane. In particular,
  // a smiling eye arcs up even though the lid still covers the cornea.
  shader.vertexShader='varying float lidLevel;\n'+shader.vertexShader.replace(
    'vec2 lidStep=closeLid(p);',`
      vec2 lidStep=closeLid(p);
      float delta=p.y-672.8,sideU=abs(p.x);
      float span=smoothstep(92.,113.,p.z)*(1.-smoothstep(12.,29.4,abs(sideU-29.5)))*
        (1.-smoothstep(6.,41.,abs(delta)));
      lidLevel=delta+span*(clamp(delta,-5.88,5.88)*${(orbitHeight-1).toFixed(4)}+.42*smoothstep(20.,45.,sideU)-.36)+lidStep.x;
    `);
  shader.fragmentShader=sheet+`
    varying vec3 p;
    varying float lidLevel;
    uniform vec4 expression;
    uniform vec4 blink;
    void main(){
      vec3 n=lookNormal();
      vec2 a=vec2(abs(p.x),p.y);
      float x=a.x,y=a.y;
      float cheek=smoothstep(68.,106.,p.z)*smoothstep(562.,591.,y);
      float face=(1.-smoothstep(57.,72.,x))*cheek;
      float key=dot(windowLight(),n);
      float contour=edgeLight(n);
      float side=dot(hairToLight,normalize(vec3(1.08*p.x,.67*(y-662.),max(13.,p.z-61.))));
      float plane=mix(key,side,cheek*.98);
      float shadowLobe=wash(a-vec2(32.,624.),vec2(31.,45.));
      plane-=.052*cheek*shadowLobe;
      float pool=band(-.095,plane);
      vec3 shade=vec3(.525,.216,.235);
      vec3 light=vec3(1.04,.565,.404);
      vec3 paint=mix(shade,light,pool);
      paint+=vec3(.083,.07,.058)*clamp(plane,0.,1.);
      paint+=vec3(.031,.029,.083)*(1.-pool);
      // The underside of the chin casts one graphic shadow onto the neck.
      float throat=(1.-smoothstep(48.,66.,x))*(1.-smoothstep(71.,109.,p.z))
        *smoothstep(492.,532.,y)*(1.-smoothstep(591.,622.,y));
      float shadeLine=577.-x*.41+hairToLight.x*p.x*.47;
      paint=mix(paint,shade*.865,throat*band(shadeLine-28.,y));
      paint*=1.-.235*throat*band(560.,y);
      paint=mix(paint,vec3(.083,.024,.058),.87*band(.866,contour)*(1.-.99*face));
      paint+=vec3(.33,.075,.218)*band(.68,contour)*(1.-band(.863,contour))*(1.-face)*(1.-pool);

      if(face>0. && y<746.){
        vec3 paper=paint;
        vec3 umber=vec3(.067,.014,.027);
        vec3 ink=vec3(.011,.004,.021);
        float smile=expression.x;
        float warmth=wash(a-vec2(41.,653.),vec2(16.8,8.5));
        float blush=wash(a-vec2(41.,651.5),vec2(22.5,13.7));
        paper=mix(paper,vec3(1.04,.16,.176),(.37+.29*smile)*blush);
        float stripe=cos(1.66*(x-(y-653.)*.487));
        float hatch=smoothstep(.69,.98,stripe)*warmth*warmth;
        paper=mix(paper,vec3(.58,.09,.143),.45*hatch*(1.-smoothstep(1.,3.,fwidth(x))));
        // A cut shadow along the hairline. Keep it independent of the eye
        // shadow, with the tips following the same wind as the silhouette.
        float border=723.-.0155*x*x+3.25*sin(.178*p.x+.63);
        paper=mix(paper,vec3(.51,.213,.197),.61*band(border,y));
        float shadow=wash(a-vec2(31.,676.),vec2(26.,9.5));
        paper=mix(paper,vec3(.736,.241,.201),.36*shadow);

        // Narrow at the tear duct, thicker on the outer third.
        float u=clamp((x-17.55)/23.35,0.,1.);
        float bow=pow(max(.00001,sin(u*3.14159)),.78);
        float top=671.44+2.2*u+4.59*bow;
        float bottom=671.51+u*.78-3.72*bow;
        float lid=sign(p.x)<0.?blink.x:blink.y;
        float wing=smoothstep(37.,42.,x);
        float lift=smoothstep(17.,32.,x);
        float outer=mix(top,674.22+.43*(x-40.),wing);
        float width=(.62+.59*lift)*smoothstep(16.8,22.4,x)*(1.-smoothstep(40.,47.3,x));
        float shape=mark(y-outer-.27,width)*band(17.2,x)*(1.-band(47.4,x));
        shape=max(shape,mark(y-675.64-.87*(x-39.),.71*(1.-smoothstep(39.,43.,x)))*
            band(38.3,x)*(1.-band(43.,x)));
        float crease=mark(y-top-3.32,.24)*smoothstep(23.,29.,x)*(1.-smoothstep(32.,39.,x));
        paper=mix(paper,umber,.61*crease*(1.-lid));
        float line=mark(y-bottom+.05,.37)*smoothstep(28.,35.,x)*(1.-smoothstep(40.,42.,x));
        paper=mix(paper,umber,line*.83*(1.-smoothstep(.46,.89,lid)));
        float blinkU=clamp((x-18.6)/23.6,0.,1.);
        float closing=smoothstep(.74,.97,lid);
        float squeeze=expression.w;
        float shutY=-2.64+2.25*blinkU+(-3.28+7.97*squeeze)*sin(3.14159*blinkU);
        float stroke=mark(lidLevel-shutY,(.98+1.11*sin(3.14159*blinkU))*
          smoothstep(18.,23.,x)*(1.-smoothstep(40.,44.,x)))*band(18.,x)*(1.-band(44.,x));
        float tip=mark(lidLevel-shutY-.83*(x-40.),1.32*(1.-smoothstep(41.,45.,x)))*
          band(39.9,x)*(1.-band(45.,x));
        float onLid=smoothstep(671.,673.32,y);
        paper=mix(paper,ink,mix(shape,max(stroke,tip)*onLid,closing));
        float b=clamp((x-12.)/37.,0.,1.);
        float arch=688.56+4.15*sin(3.14159*b)-2.12*b+.29*sign(p.x)+.88*squeeze;
        float brow=mark(y-arch,(.44+1.05*sin(3.14159*(.25+.75*b)))*smoothstep(11.,16.,x)
          *(1.-smoothstep(43.,49.,x)))*band(12.,x)*(1.-band(49.,x));
        paper=mix(paper,vec3(.043,.014,.056),brow);

        // One small cut for the nose. The silhouette supplies the bridge.
        float nose=abs(p.x-2.2+.31*(643.-y))*.96+abs(y-642.6);
        float fleck=(1.-band(3.13,nose))*smoothstep(638.,645.,y);
        paper=mix(paper,vec3(.508,.128,.116),fleck);
        paper=mix(paper,vec3(1.84,1.24,.92),.8*mark(length(vec2(.8*p.x+1.7,y-646.5)),.92));
        float seam=613.06+1.04*exp(-pow(abs(x-8.5)/4.5,2.))-1.04*smoothstep(11.,21.,x);
        float d=y-seam;
        float mouth=(1.-smoothstep(18.7,22.,x));
        paper=mix(paper,vec3(.913,.28,.224),.22*wash(vec2(x,d),vec2(21.,4.5)));
        float brush=(.751+.23*smoothstep(14.,21.,x)-.09*sin(x*.24))*mouth;
        float lips=mark(d-.14,brush)*mouth;
        paper=mix(paper,umber,lips);
        float inner=clamp(1.-x*x/374.,0.,1.);
        float joy=smoothstep(.17,.87,squeeze);
        float gap=mark(d+1.58*inner,brush+3.05*inner*joy)*mouth;
        paper=mix(paper,vec3(.184,.026,.041),gap*joy);
        paper=mix(paper,vec3(.96,.165,.167),gap*joy*(1.-band(-1.36-.007*x*x,d)));
        paper=mix(paper,vec3(1.12,.94,.86),gap*joy*band(.11,d));
        paper=mix(paper,vec3(.523,.122,.143),.72*mark(y-606.1-.016*x*x,.39)*(1.-smoothstep(3.,7.,x)));
        paper+=vec3(.63,.43,.32)*mark(y-609.43,.58)*(1.-smoothstep(1.,4.,abs(p.x+3.)));
        paint=mix(paint,paper,face);
      }
  `+finish('mix(1.,.4,smoothstep(.17,.39,paint.r))');
}

export function eyes(head,lids){
  const motion=new T.Vector4();
  const pair=[-1,1].map(s=>new T.SphereGeometry(1,36,24,0,Math.PI)
     .scale(21.05,17.8,14.4).translate(s*eyeAxis,0,0));
  const mat=new T.MeshStandardMaterial();
  const eyes=add(head,mat,pair,'Jade irises');
  eyes.position.set(0,672.8,106.18);
  eyes.castShadow=false;
  mat.customProgramCacheKey=()=>'porcelain';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.motion={value:motion};
    shader.uniforms.blink=lids;
    shader.vertexShader='varying vec3 lens;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nlens=position;');
    shader.fragmentShader=sheet+`
      uniform vec4 motion,blink;
      varying vec3 lens;
      void main(){
        float s=sign(lens.x);
        float down=s<0.?blink.x:blink.y;
        vec2 plane=lens.xy-vec2(${eyeAxis}*s,0.);
        vec2 look=plane-motion.xy*vec2(1.41,1.28)+vec2(s*.49,-.68);
        vec2 q=look/vec2(10.48,12.63);
        float d=length(q);
        float bevel=plane.y+.021*plane.x*plane.x+15.7*down;
        vec3 paint=mix(vec3(1.41,1.32,1.37),vec3(.492,.421,.565),band(7.15,bevel));
        vec3 ink=vec3(.005,.006,.023);
        vec3 iris=mix(vec3(.13,.668,.31),vec3(.008,.127,.159),smoothstep(-.8,.29,q.y));
        iris=mix(iris,vec3(.007,.028,.058),band(.29+.33*q.x*q.x,q.y));
        float corona=mark(length(q+vec2(0.,.07))-.68,.107)*smoothstep(.17,.72,-q.y);
        iris+=vec3(.328,.471,.109)*corona;
        float flecks=mark(length(q*vec2(.98,1.03))-.595,.041)*smoothstep(.1,.54,-q.y);
        iris+=vec3(.173,.685,.213)*flecks;
        iris=mix(iris,ink,band(.882,d));
        iris=mix(iris,ink,mark(length(q*vec2(1.,.713)),.374));
        iris+=vec3(.06,.131,.077)*mark(length((q+vec2(.152,.325))*vec2(1.,.86)),.106);
        vec2 h=q+vec2(.412,-.425)+.019*motion.xy;
        float white=mark(length(h*vec2(.91,1.1)),.186);
        white=max(white,mark(length(h-vec2(.338,.043)),.069));
        float light=mark(length(q-vec2(.503,-.417)),.096);
        iris=mix(iris,vec3(2.43,2.63,2.69),white);
        iris=mix(iris,vec3(1.468,2.07,1.69),light);
        paint=mix(paint,iris,1.-band(1.,d));
        paint*=1.-.43*band(10.4,bevel);
    `+finish();
  };
  return motion;
}

// A continuous hair mass carries the silhouette. Closed, tapered locks give
// the fringe depth at the temples and true parallax through the centre part.
export function hair(head,sway,bend){
  const {sin,cos,PI,pow}=Math,TAU=PI*2;
  const V=T.Vector3;
  const m=new T.MeshStandardMaterial({side:T.DoubleSide});
  m.customProgramCacheKey=()=>'indigo-ink';
  m.onBeforeCompile=shader=>{
    bend(shader,sway);
    shader.vertexShader='varying vec3 h,crown; varying vec2 cut;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
       h=position; cut=uv;
       vec3 scalp=vec3(1.38*h.x,h.y-678.,h.z-43.);
       crown=normalMatrix*mix(scalp,h-vec3(0.,555.,-80.),(1.-smoothstep(578.,596.,h.y))*smoothstep(41.,67.,-h.z));`);
    shader.fragmentShader=sheet+`
      varying vec3 h,crown;
      varying vec2 cut;
      void main(){
        vec3 n=lookNormal();
        vec3 dome=normalize(crown);
        float body=step(1.48,cut.y);
        float f=cut.x;
        float fall=fract(cut.y);
        float shine=dot(normalize(mix(n,dome,.68)),windowLight());
        float roll=dot(normalize(vViewPosition),dome);
        float side=edgeLight(n);
        float curve=cos(f*6.2832);
        float lit=shine+.12*curve*(1.-body)-.0011*max(0.,708.-h.y);
        vec3 paint=mix(vec3(.016,.012,.057),vec3(.054,.032,.152),band(-.235,lit));
        paint=mix(paint,vec3(.105,.063,.253),.91*band(.231,lit));
        paint+=vec3(.032,.024,.093)*band(.695,lit);
        // A single broken highlight runs across the crown, with a narrow
        // interruption inside each lock and a second streak down the tips.
        float stripe=6.2832*f;
        float teeth=.48*sin(5.*stripe+fall*2.76)+.93*sin(stripe+fall);
        float glint=h.y-733.+.0043*h.x*h.x+.078*h.x+2.55*teeth;
        float breakUp=band(.12,.47*sin(stripe*4.5)-.52*cos(stripe)+.16*sin(h.x*.7));
        float peak=.5+.5*sin(.169*h.x+.046*h.z+stripe*.18);
        float gloss=(mark(glint,2.62+teeth*1.28+1.32*peak)+.63*peak*mark(glint-7.6,1.02))*breakUp;
        gloss*=smoothstep(-.12,.366,roll)*(.33+.67*smoothstep(-.18,.567,lit));
        float flicker=mark(curve-.567,.054)*smoothstep(.31,.49,fall)*(1.-smoothstep(.6,.89,fall));
        vec3 neon=mix(vec3(.125,.176,.369),vec3(.212,.083,.278),smoothstep(-43.,59.,h.x));
        paint+=neon*(.638*gloss+.36*flicker);
        paint+=vec3(.03,.044,.14)*smoothstep(-.38,.57,lit)*smoothstep(693.,763.,h.y);
        paint+=vec3(.108,.022,.071)*smoothstep(57.,94.,h.x)*(.26+.74*side);
        float edge=band(.78,side);
        float outline=mix(edge,band(.965,side),body);
        float rim=band(.608,side)*(1.-edge);
        paint+=mix(vec3(.13,.165,.364),vec3(.29,.069,.191),step(0.,h.x))*rim*.56;
        paint=mix(paint,vec3(.006,.003,.019),outline*.96);
    `+finish();
  };
  const layers=[],front=[];
  function base(geo,scale){
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*scale,2+uv.getY(i)*.995);
    layers.push(geo);
  }
  base(grid(120,46,(u,v)=>{
    const a=(u-.5)*TAU,w=Math.max(0,cos(a));
    const sweep=2.38-.25*sin(a)**2-1.24*pow(w,3.1);
    const theta=v*sweep;
    const strand=(1.2*cos(a*18+v*1.93)+.84*cos(a*31-v*4.6))*sin(theta);
    const q=sin(theta);
    return [(86.8+strand)*q*sin(a)-5.2*(1-v),676+(120.5+strand)*cos(theta),
      42+(111.7+strand)*q*cos(a)];
  }),23);
  base(grid(84,36,(u,v)=>{
    const az=u*TAU,t=v*PI,r=sin(t)*(1+.036*sin(az*12+t*2.7));
    return [40*r*sin(az),553+36*cos(t)+6*r*cos(az),-81+38*r*cos(az)-11*cos(t)];
  }),14);
  base(grid(36,12,(u,v)=>{
    const az=u*TAU,t=(v-.5)*PI;
    return [20*cos(t)*sin(az),585+20*sin(t),-61+21*cos(t)*cos(az)];
  }),5);
  function lock(points,width,depth=5,angle=0,power=.85){
    const guide=new T.CatmullRomCurve3(points.map(q=>new V(...q)),false,'centripetal');
    const count=Math.max(16,points.length*6);
    const cross=new V(sin(angle),0,cos(angle)),a=new V(),b=new V();
    let loc;
    front.push(grid(14,count,(u,v)=>{
      if(!u){
        loc=guide.getPoint(v);
        const tangent=guide.getTangent(v);
        a.crossVectors(tangent,cross).normalize();
        b.crossVectors(a,tangent).normalize();
      }
      const w=pow(Math.max(.0001,sin(PI*pow(v,.804))),power);
      const phi=TAU*(u-.5);
      return loc.clone().addScaledVector(a,width*w*sin(phi))
        .addScaledVector(b,depth*pow(w,.87)*cos(phi)).toArray();
    }));
  }
  // Long C curves around the cheeks. Secondary strands leave the shape
  // clean at a distance and put small notches into the ends in close-up.
  for(const s of [-1,1]){
    lock([[-5,794,46],[39*s,783,77],[75*s,738,87],[84*s,680,70],
      [79*s,642,48],[58*s,610,20],[4*s,587,-61]],17,11,s*1.03);
    lock([[-6,794,46],[s*39,782,98],[s*65,754,119],[s*78,706,112],
      [s*73,660,105],[s*82,624,89],[s*69,580+s*7,83]],14.2,8,s*.7,.78);
    lock([[s*33,774,103],[s*53,740,132],[s*63,696,129],[s*72,656,111],
      [s*67,614,104],[s*53,588+s*12,109]],7,4,s*.419);
    lock([[s*71,727,104],[s*88,676,88],[s*82,632,92],[s*86,607,106],
      [s*84,596,111]],4.6,3,s*.632,1.12);
    lock([[s*65,753,91],[s*87,715,78],[s*89,662,74],[s*93,640,65]],3.2,2,s*.9,1.1);
    lock([[s*84,685,34],[s*79,646,59],[s*74,623,54],[s*54,597,7],[s*26,591,-56]],
      10.2,8.6,s*1.02);
    lock([[s*11,606,-42],[s*32,589,-46],[s*37,566,-48],[s*34,549,-35]],
      5.6,4,s*.7);
  }
  lock([[-4,795,45],[-29,790,92],[-51,760,127],[-62,723,137],
    [-66,692,133],[-72,664,127],[-82,642,113]],19.7,9,-.38,.687);
  lock([[-2,795,54],[-12,788,107],[-29,766,142],[-46,733,155],
    [-52,704,143],[-67,672,130]],14.7,7,-.25,.963);
  lock([[-2,795,53],[6,782,115],[-3,751,159],[-19,725,164],
    [-36,711,154],[-50,694,139]],11.2,6,-.12,.957);
  lock([[0,795,56],[-22,774,127],[-36,740,153],[-42,711,149],[-57,689,132]],8.7,5,-.28);
  lock([[-4,796,47],[37,787,81],[63,758,110],[72,721,117],[79,692,104],
    [83,673,101]],18,9,.65);
  lock([[-3,794,43],[29,785,112],[43,757,137],[55,726,138],[71,697,124],
    [78,667,117]],18.1,8,.25,.85);
  lock([[-7,794,66],[9,785,117],[19,749,153],[40,722,153],[62,703,132],[69,684,127]],13.5,7,.16,.79);
  lock([[0,789,98],[18,770,136],[25,739,155],[32,719,153],[50,698,138]],7.8,5,.12);
  lock([[-4,796,60],[9,779,128],[11,755,158],[8,722,168],[3,688,152],
    [-9,653,144]],12.6,6,.051,.89);
  lock([[1,793,58],[14,756,151],[16,718,166],[9,691,153],[8,676,146]],5.05,4,.11,.97);
  lock([[4,773,137],[-1,743,166],[0,711,164],[-4,683,148],[-12,673,138]],4.7,3,.09);
  lock([[-7,794,52],[16,797,80],[45,780,93],[56,760,106]],3.7,3,.31);
  lock([[-5,796,50],[-26,794,67],[-48,780,85],[-57,756,103]],3.4,3,-.24);
  add(head,m,layers,'Violet locks');
  const bangs=add(head,m,front,'Parted fringe');
  bangs.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  bangs.customDepthMaterial.onBeforeCompile=shader=>bend(shader,sway);
}

// Reuse the fitted panels, seams and hems. Palette values are linear to
// match the wet street's HDR colour buffer and shared finishing pass.
const fabrics={
  blouse:[[.318,.321,.576],[.849,.832,1.07],[1.38,1.31,1.23]],
  bow:[[.007,.006,.024],[.025,.028,.081],[.083,.096,.194]],
  shorts:[[.009,.006,.028],[.032,.027,.063],[.092,.078,.15]],
  edge:[[.007,.004,.014],[.016,.013,.044],[.045,.033,.079]],
  steel:[[.115,.104,.197],[.51,.493,.707],[2.,1.89,1.69]],
  stocking:[[.026,.012,.044],[.064,.041,.083],[.151,.103,.173]],
  skin:[[.485,.198,.232],[1.04,.558,.413],[1.161,.704,.5]]
};
const piece={
  'Ivory blouse':'blouse','Collar and button band':'blouse','Pearl buttons':'steel',
  'Buttonholes':'edge','High waist and belt loops':'shorts','Waist facing':'edge',
  'Horn button':'steel','Waist topstitch':'edge','Tailored black shorts':'shorts',
  'Pockets and seams':'edge','Turned hems':'shorts','Topstitch':'edge',
  'Treaded sole':'edge','Penny loafer':'bow','Saddle and heel counter':'edge',
  'Welt cord':'edge','Waxed thread':'shorts','Silk bow':'bow','Exposed knee':'skin',
  'Seamless stocking':'stocking','Instep':'stocking','Welt':'edge',
  'Leather choker':'edge','Silver ring':'steel','Rolled edge':'bow'
};
export function costume(root){
  const materials={};
  root.traverse(o=>{
    const group=piece[o.name];
    if(!group||!o.isMesh)return;
    const slot=group+o.material.side;
    if(!materials[slot]){
      const mat=new T.MeshStandardMaterial({side:o.material.side});
      mat.customProgramCacheKey=()=>'pigment-'+group;
      mat.onBeforeCompile=shader=>{
        const [deep,mid,high]=fabrics[group];
        shader.fragmentShader=sheet+`
          void main(){
            vec3 n=lookNormal();
            float light=dot(n,windowLight());
            float rim=edgeLight(n);
            vec3 paint=mix(vec3(${deep}),vec3(${mid}),band(-.085,light));
            paint=mix(paint,vec3(${high}),band(.685,light));
            paint+=vec3(.05,.064,.151)*band(.69,rim);
            paint=mix(paint,vec3(.009,.005,.024),.94*band(.89,rim));
        `+finish();
      };
      materials[slot]=mat;
    }
    o.material=materials[slot];
  });
}
