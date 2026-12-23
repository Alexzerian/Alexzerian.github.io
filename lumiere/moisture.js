const clock={value:0};
export function updateMoisture(t) { clock.value=t; }

const wetSurface=`
  uniform float showerClock;
  vec3 showerHash(vec3 seed) {
    vec3 q=fract(seed*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+31.32);
    return fract((q.xxy+q.yxx)*q.zyx);
  }
  float soakPattern(vec3 p0) {
    vec3 cell=floor(p0),v=fract(p0);
    v=v*v*(3.-2.*v);
    float nearRow=mix(showerHash(cell).x,showerHash(cell+vec3(1.,0.,0.)).x,v.x);
    float farRow=mix(showerHash(cell+vec3(0.,1.,0.)).x,showerHash(cell+vec3(1.,1.,0.)).x,v.x);
    cell.z+=1.;
    float backA=mix(showerHash(cell).x,showerHash(cell+vec3(1.,0.,0.)).x,v.x);
    float backB=mix(showerHash(cell+vec3(0.,1.,0.)).x,showerHash(cell+vec3(1.,1.,0.)).x,v.x);
    return mix(mix(nearRow,farRow,v.y),mix(backA,backB,v.y),v.z);
  }

  vec4 waterCap(vec3 site,vec3 gravity,float pitch,float density,float pixel) {
    vec3 pos=site/pitch,cell=floor(pos);
    vec3 seed=showerHash(cell);
    float t=showerClock*(.105+.19*seed.y)+seed.x;
    float age=fract(t);
    vec3 noise=showerHash(cell+floor(t)*vec3(.93,1.27,1.71)+7.4);
    float life=smoothstep(.0,.065,age)*(1.-smoothstep(.68,1.,age));
    float radius=(.074+.102*seed.z)*(.5+.5*sqrt(life));
    vec3 centre=.5+(noise-.5)*.468;
    centre+=gravity*(.035+.115*noise.y)*smoothstep(.30,.95,age);
    vec3 delta=fract(pos)-centre;
    delta-=gravity*(.19*dot(delta,gravity));
    vec3 unitCap=delta/radius;
    float aa=clamp(.53*pixel/(pitch*radius),.04,.75);
    float coverage=life*(1.-smoothstep(.98-aa,.98+aa,length(unitCap)));
    coverage*=smoothstep(0.,.14,density-noise.x*.31-seed.x*.69);
    coverage*=1.-smoothstep(.42,1.52,pixel/(pitch*radius));
    return vec4(unitCap*coverage,coverage);
  }

  vec4 rivulet(vec2 uv,float pixel,float softness) {
    vec2 pitch=vec2(22.,77.);
    vec2 cell=floor(uv/pitch);
    vec3 seed=showerHash(vec3(cell,19.));
    float time=showerClock*(.115+.105*seed.y)+seed.x;
    float age=fract(time);
    vec3 rnd=showerHash(vec3(cell,floor(time)+19.));
    vec2 p=fract(uv/pitch)*pitch;
    float start=6.+rnd.y*12.;
    float travel=smoothstep(.16,.95,age);
    float head=start+travel*(39.+8.*rnd.z);
    float x=p.x-11.+(rnd.x-.5)*12.+1.37*sin(p.y*.105+6.*seed.z)+.42*sin(p.y*.27);
    float d=p.y-head;
    float life=smoothstep(.0,.13,age)*(1.-smoothstep(.72,1.,age));
    float r=(.94+.91*seed.x)*(.5+.5*life);
    vec2 cap=vec2(x,d*(.78-.15*sin(3.14159*travel)));
    float contact=1.-smoothstep(r-.42*pixel,r+.67*pixel,length(cap));
    float lengthLeft=smoothstep(-35.,-3.,d)*smoothstep(start-1.,start+2.,p.y);
    float width=lengthLeft*(.34+softness+.36*rnd.z);
    float trace=(1.-smoothstep(width-.32*pixel,width+.65*pixel,abs(x)))*
                lengthLeft*(1.-smoothstep(-r,0.,d));
    life*=smoothstep(.15,.48,rnd.x)*(1.-smoothstep(1.,3.45,pixel));
    return vec4(cap/max(r,.01)*contact,contact,trace)*life;
  }

  vec3 blouseLining(vec3 p,float wet,float pixel){
    float x=abs(p.x);
    float front=smoothstep(25.,111.,p.z);
    float shoulder=smoothstep(439.,522.,p.y);
    float strapX=mix(mix(53.,77.,front),54.,shoulder);
    float strap=7.1-abs(x-strapX);
    float rise=smoothstep(6.,84.,x);
    float neckline=363.+44.*rise-62.*smoothstep(80.,141.,x);
    float back=341.+11.*smoothstep(18.,67.,x)-9.*smoothstep(70.,136.,x);
    float upper=mix(back,neckline,front);
    float lower=307.-13.*front+4.*smoothstep(41.,128.,x);
    float edge=min(p.y-lower,max(upper-p.y,strap));
    float blur=1.45+1.6*(1.-wet)+.57*min(pixel,5.);
    float layer=smoothstep(-blur,blur,edge);
    float binding=1.-smoothstep(.5,1.7+blur,min(abs(edge-2.7),abs(p.y-lower-10.)));
    vec3 lining=mix(vec3(.311,.316,.38),vec3(.324,.30,.361),smoothstep(280.,468.,p.y));
    vec3 white=vec3(.98,.969,.961)*(1.-.235*binding);
    return mix(lining,white,layer);
  }

  float cotton(vec3 p0,float exposure,float pixel,inout vec3 dye,inout float rough){
    float wide=soakPattern(p0*vec3(.009,.008,.009));
    float clump=soakPattern(p0*vec3(.026,.021,.026)+6.13);
    float grains=soakPattern(p0*.175);
    float wick=.68*wide+.264*clump+.056*grains;
    float seam=1.-smoothstep(7.,16.,abs(p0.x));
    float edges=seam*smoothstep(56.,105.,p0.z);
    float drip=.026*sin(showerClock*.71+wide*18.+p0.y*.034);
    float wet=smoothstep(.25,.74,wick+.118*exposure+drip);
    float rim=smoothstep(.305,.49,wick+.061*exposure);
    float fold=sin(.18*p0.y+.083*p0.x+.74*sin(.1*p0.z));
    float cling=clamp(.33+.47*wet+.11*rim+.06*fold-.27*edges,0.,1.);
    vec3 backing=blouseLining(p0,wet,pixel);
    dye*=mix(vec3(1.),vec3(.899,.904,.934),rim);
    dye=mix(dye,backing*dye,(.87-.08*edges)*cling);
    float twill=sin(dot(p0,vec3(5.61,1.2,3.81)))*cos(dot(p0,vec3(-.8,5.1,2.57)));
    dye*=1.+.067*twill*(1.-smoothstep(.32,.87,pixel));
    rough=mix(.625,.443,cling);
    return wet;
  }

  void dampen(vec3 site,vec3 eyePos,float region,float kind,
              inout vec3 n,inout vec3 albedo,inout float rough,inout vec3 reflected) {
    vec3 dx=dFdx(site),dy=dFdy(site);
    vec3 tx=dFdx(eyePos)*1000.,ty=dFdy(eyePos)*1000.;
    float pixel=max(length(tx),length(ty));
    if(region<.001)return;
    vec3 worldN=normalize(n*mat3(viewMatrix));
    float facing=smoothstep(-.55,.97,dot(worldN,normalize(vec3(-.14,1.,.17))));
    float exposed=region*(.34+.66*facing);
    float film=exposed;
    if(kind==2.){
      film=.34+.66*cotton(site,exposed,pixel,albedo,rough);
    }else if(kind>0.){
      float patchy=.69*soakPattern(site*vec3(.051,.032,.049))+.31*soakPattern(site*.18);
      film*=.61+.39*smoothstep(.18,.78,patchy);
      albedo*=1.-vec3(.33,.32,.271)*film;
      rough=mix(rough,kind>2.?.53:.521,film);
      if(kind>2.)albedo*=.92+.12*smoothstep(-175.,-81.,site.y);
    }else{
      float tint=soakPattern(site*.033)-.5;
      float pores=soakPattern(site*1.27)-.5;
      float detail=1.-smoothstep(.54,1.9,pixel);
      float flush=1.-smoothstep(8.,79.,abs(abs(site.x)-412.));
      float joint=flush*smoothstep(330.,400.,site.y);
      float warmth=(.164*tint+.141*joint)*region;
      vec3 blush=vec3(.91,.55,.45);
      albedo=mix(albedo,blush,.11*region);
      albedo*=1.+vec3(.27,-.83,-.79)*warmth+region*(.178*pores*detail+.096*tint);
      float veil=smoothstep(.19,.73,soakPattern(site*vec3(.036,.068,.072)));
      film*=.34+.66*veil;
      rough=mix(rough,clamp(mix(.586,.399,film)+.19*pores*detail,.27,.73),region);
      albedo*=1.-vec3(.094,.098,.087)*film;
      reflected+=albedo*vec3(.08,.051,.04)*region;
    }
    vec3 outRay=reflect(normalize(eyePos),n)*mat3(viewMatrix);
    float strip=dot(outRay,normalize(vec3(.46,.46,.93)));
    float cool=dot(outRay,normalize(vec3(-.49,.71,.39)));
    float edge=pow(max(0.,1.-abs(dot(n,normalize(eyePos)))),3.);
    vec3 store=vec3(.298,.254,.216)*smoothstep(.81,.99,strip)
      +vec3(.114,.156,.227)*smoothstep(.77,.996,cool);
    reflected+=film*(store*(.47+edge)+vec3(.031,.027,.042)*edge)
      *(kind==2.?.97:kind==0.?.83:.08);
    if(pixel>3.5)return;
    vec3 ex=cross(ty,n),ey=cross(n,tx);
    float det=dot(tx,ex);
    float inv=sign(det)/max(abs(det),1e-7);
    vec3 relief=vec3(0.);
    if(kind==0. && pixel<.72){
      vec3 grain=showerHash(floor(site*2.23))-.5;
      relief=inv*(ex*dot(dx,grain)+ey*dot(dy,grain));
      relief*=.057*region*(1.-smoothstep(.18,.72,pixel))/max(length(relief),1.);
    }
    vec3 down=-viewMatrix[1].xyz;
    vec3 gravity=(dx*dot(down,ex)+dy*dot(down,ey))*inv;
    gravity/=max(length(gravity),1.);
    const mat3 basis=mat3(.8,.6,0.,-.48,.64,.6,.36,-.48,.8);
    vec4 bead=waterCap(basis*site,basis*gravity,13.5,.62,pixel);
    vec4 mist=waterCap(site*basis+23.5,gravity*basis,7.6,.48,pixel);
    bead.xyz=bead.xyz*basis;
    mist.xyz=basis*mist.xyz;
    if(mist.w>bead.w)bead=mist;
    float strength=region*(.26+.74*sqrt(facing))*(kind==0.?1.:kind==2.?.53:kind==4.?.94:kind==3.?.63:.34);
    float water=bead.w*strength;
    vec3 slope=inv*(ex*dot(dx,bead.xyz)+ey*dot(dy,bead.xyz));
    slope/=max(length(slope),1.);
    slope*=strength;
    if(kind==2. || (kind==0. && site.y>265.)){
      bool arm=kind==0.;
      vec2 uv=arm ? vec2(39.*atan(site.z-14.,site.y-445.),abs(site.x))
                  : vec2(110.*atan(site.x,site.z-26.),-site.y);
      vec4 drop=rivulet(uv+vec2(arm && site.x<0.?40.:0.,8.),pixel,arm?.06:.68);
      float run=arm?smoothstep(153.,213.,abs(site.x))*(1.-smoothstep(591.,683.,abs(site.x))):1.;
      vec3 across=cross(n,down);
      across/=max(.12,length(across));
      vec3 along=cross(across,n);
      float trail=drop.w*run;
      albedo*=1.-trail*(arm?.209:.274);
      rough=mix(rough,.215,trail*.85);
      slope+=run*(drop.x*across+drop.y*along);
      water=max(water,drop.z*run);
      reflected+=vec3(.094,.091,.124)*trail;
    }
    n=normalize(n+relief+slope*.93);
    rough=mix(rough,.13,water);
    float top=-dot(slope,down);
    float glint=smoothstep(.28,.68,top-.27*slope.x);
    float rim=smoothstep(.34,.72,-top);
    albedo*=1.-water*(kind==2.?.111:.227+.234*smoothstep(.26,.79,length(slope)));
    if(kind==2.)reflected+=water*vec3(.442,.392,.42)*smoothstep(.09,.37,abs(top));
    reflected+=water*(vec3(.89,.84,.92)*glint+vec3(.284,.226,.212)*rim);
  }
`;

export function skinRain(shader){
  shader.uniforms.showerClock=clock;
  shader.fragmentShader=wetSurface+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',`
      float shoulderBand=smoothstep(120.,238.,p.y)*(1.-smoothstep(550.,580.,p.y))*
                         smoothstep(75.,125.,abs(p.x))*(1.-.62*smoothstep(461.,588.,abs(p.x)));
      dampen(p,-vViewPosition,shoulderBand,0.,normal,diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);
      #include <clearcoat_normal_fragment_begin>`);
}

function surfaceRain(shader,kind){
  shader.uniforms.showerClock=clock;
  shader.vertexShader='varying vec3 clothSite;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nclothSite=position;');
  shader.fragmentShader='varying vec3 clothSite;\n'+wetSurface+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',`
      float wetPanel=.73+.27*smoothstep(211.,469.,clothSite.y);
      dampen(clothSite,-vViewPosition,${kind===0?'.94':kind===3?'.52':'wetPanel'},${kind}.,normal,diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);
      #include <clearcoat_normal_fragment_begin>`);
}

export function polishedLeather(shader){
  surfaceRain(shader,4);
  shader.fragmentShader=shader.fragmentShader.replace('#include <clearcoat_normal_fragment_begin>',`
    float grain=soakPattern(clothSite*1.57)-.5;
    float micro=1.-smoothstep(.35,1.5,length(fwidth(clothSite)));
    float rain=smoothstep(.15,.8,.66*soakPattern(clothSite*.038)+.34*soakPattern(clothSite*.16));
    normal=normalize(normal+.037*micro*(showerHash(floor(clothSite*2.1))-.5));
    diffuseColor.rgb*=(1.+.42*grain*micro)*(1.21-.31*rain);
    roughnessFactor=clamp(roughnessFactor+.11*grain*micro-.134*rain,.115,.68);
    #include <clearcoat_normal_fragment_begin>`);
}

export function fabricRain(shader){ surfaceRain(shader,1); }
export function legRain(shader){ surfaceRain(shader,0); }
export function shirtRain(shader){ surfaceRain(shader,2); }
const hosiery=`
  float v=clothUV.y;
  float a=6.2831853*clothUV.x;
  float direct=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
  float threads=smoothstep(.28,.91,direct);
  float outer=smoothstep(-.13,.94,cos(a));
  float knee=exp(-pow(abs(v-.239)*6.65,2.))*outer;
  float shin=smoothstep(.23,.61,v)*(1.-smoothstep(.73,.916,v));
  vec3 xyz=clothSite*vec3(.044,.024,.047);
  float wick=soakPattern(xyz)*.43+soakPattern(xyz*.42)*.45+soakPattern(xyz*3.12)*.12;
  float wet=smoothstep(.328,.647,wick+.064*outer+.024*sin(.62*showerClock+clothSite.y*.042));
  vec2 yarn=clothUV*vec2(393.,794.);
  vec2 frequency=fwidth(yarn);
  vec2 visible=1.-smoothstep(vec2(.245),vec2(.82),frequency);
  vec2 loop=(yarn+.076*sin(6.283185*yarn.yx)*visible.yx)*6.2831853;
  float weave=.55*sin(loop.x)*visible.x+.41*cos(loop.y)*visible.y;
  float rim=pow(1.-direct,3.);
  float stretch=.021+.077*knee+.011*shin;
  float density=mix(.82,1.18,wet)*(.19+.81*threads)*(.91+.12*outer);
  float pass=stretch*density*(1.-.43*weave);
  vec3 nylon=vec3(.0114,.0098,.0147)*mix(1.23,.62,wet);
  vec3 under=vec3(.68,.4,.31)*(.9+.118*knee);
  diffuseColor.rgb=mix(nylon,under,pass)*(1.+.13*weave);
  float nap=soakPattern(clothSite*1.93)-.5;
  float detail=1.-smoothstep(.19,1.2,length(fwidth(clothSite)));
  diffuseColor.rgb*=1.+.31*nap*detail;
  normal=normalize(normal+vec3(sin(loop.x)*visible.x,cos(loop.y)*visible.y,0.)*.023);
  roughnessFactor=clamp(roughnessFactor+.086-.232*wet+.037*weave+.067*nap*detail,.265,.82);
  vec3 sky=reflect(-normalize(vViewPosition),normal)*mat3(viewMatrix);
  float wetShine=pow(max(0.,dot(sky,normalize(vec3(-.26,.81,.53)))),16.);
  totalEmissiveRadiance+=vec3(.004,.0035,.006)*rim+wet*wetShine*vec3(.009,.008,.014);
`;

const twill=`
  vec3 at=clothSite;
  vec2 weave=vec2(dot(at,vec3(1.94,.83,.69)),dot(at,vec3(-.72,1.81,1.06)));
  vec2 mask=1.-smoothstep(vec2(.289),vec2(.87),fwidth(weave));
  float nap=(soakPattern(at*2.16)-.5)*(1.-smoothstep(.25,1.44,length(fwidth(at))));
  float yarn=.48*sin(weave.x*6.2832)*mask.x+.45*cos(weave.y*6.2832)*mask.y+.72*nap;
  float soak=smoothstep(.25,.71,.61*soakPattern(at*.013)+.39*soakPattern(at*.045));
  diffuseColor.rgb*=(1.+.24*yarn)*mix(1.24,.77,soak);
  roughnessFactor=clamp(roughnessFactor+.067*yarn+.094-.119*soak,.29,.93);
`;

function textile(shader,pattern,amount){
  surfaceRain(shader,amount);
  shader.vertexShader='varying vec2 clothUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nclothUV=uv;');
  shader.fragmentShader='varying vec2 clothUV;\n'+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',pattern+'\n#include <clearcoat_normal_fragment_begin>');
}

export function hosieryRain(shader){ textile(shader,hosiery,3); }
export function twillRain(shader){ textile(shader,twill,1); }
export function ribbing(shader){
  textile(shader,`
    float f=clothUV.x*256.;
    float rib=cos(6.283185*f)*(1.-smoothstep(.28,.92,fwidth(f)));
    float seam=1.-smoothstep(.037,.106,min(clothUV.y,1.-clothUV.y));
    diffuseColor.rgb*=1.+.21*rib-.18*seam;
    roughnessFactor+=.052*rib+.03;
  `,1);
}
