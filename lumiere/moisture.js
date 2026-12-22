// The clothing and skin use the same simulation clock. Their rest positions
// are measured in millimetres, so water stays pinned to the moving surface.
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

  // Each bead occupies a tiny volume in the rest frame. Intersecting that
  // volume with the surface avoids seams across folds, shoulders and elbows.
  // The tangent-plane slope feeds the normal used by the real street lights.
  vec4 waterCap(vec3 site,vec3 gravity,float pitch,float density,float pixel) {
    vec3 pos=site/pitch,cell=floor(pos);
    vec3 seed=showerHash(cell);
    float t=showerClock*(.105+.19*seed.y)+seed.x;
    float age=fract(t);
    vec3 noise=showerHash(cell+floor(t)*vec3(.93,1.27,1.71)+7.4);
    float life=smoothstep(.0,.065,age)*(1.-smoothstep(.68,1.,age));
    float radius=(.102+.098*seed.z)*(.5+.5*sqrt(life));
    vec3 centre=.5+(noise-.5)*.368;
    centre+=gravity*(.012+.057*noise.y)*smoothstep(.41,.9,age);
    vec3 delta=fract(pos)-centre;
    delta-=gravity*(.19*dot(delta,gravity));
    vec3 unitCap=delta/radius;
    float aa=clamp(.53*pixel/(pitch*radius),.04,.75);
    float coverage=life*(1.-smoothstep(.98-aa,.98+aa,length(unitCap)));
    coverage*=smoothstep(0.,.14,density-noise.x*.31-seed.x*.69);
    coverage*=1.-smoothstep(.42,1.52,pixel/(pitch*radius));
    return vec4(unitCap*coverage,coverage);
  }

  void dampen(vec3 site,vec3 eyePos,float region,float cloth,
              inout vec3 n,inout vec3 albedo,inout float rough,inout vec3 reflected) {
    vec3 dx=dFdx(site),dy=dFdy(site);
    vec3 tx=dFdx(eyePos)*1000.,ty=dFdy(eyePos)*1000.;
    float pixel=max(length(tx),length(ty));
    if(region<.001)return;
    vec3 worldN=normalize(n*mat3(viewMatrix));
    float facing=smoothstep(-.26,.93,dot(worldN,normalize(vec3(-.14,1.,.17))));
    float exposed=region*(.19+.81*facing);
    float film=exposed;
    if(cloth>.5){
      // The broad darkening follows the weave. Capillary patches touch
      // their neighbours without changing cotton's opacity or silhouette.
      float patchy=.63*soakPattern(site*.041)+.37*soakPattern(site*.162);
      float damp=smoothstep(.36,.69,patchy+.15*exposed);
      film*=.44+.56*damp;
      albedo*=1.-vec3(.273,.261,.223)*film;
      rough=mix(rough,.385,film);
    }else{
      albedo*=1.-vec3(.067,.055,.045)*film;
      rough=mix(rough,.367,film);
    }
    if(pixel>3.5)return;
    vec3 ex=cross(ty,n),ey=cross(n,tx);
    float det=dot(tx,ex);
    float inv=sign(det)/max(abs(det),1e-7);
    vec3 down=-viewMatrix[1].xyz;
    vec3 gravity=(dx*dot(down,ex)+dy*dot(down,ey))*inv;
    gravity/=max(length(gravity),1.);
    vec4 bead=waterCap(site,gravity,11.7,.78,pixel);
    vec4 mist=waterCap(site+23.5,gravity,6.4,.55,pixel);
    if(mist.w>bead.w)bead=mist;
    float strength=region*(.15+.85*sqrt(facing))*mix(1.,.55,cloth);
    float water=bead.w*strength;
    vec3 slope=inv*(ex*dot(dx,bead.xyz)+ey*dot(dy,bead.xyz));
    slope/=max(length(slope),1.);
    n=normalize(n+slope*(.81*strength));
    rough=mix(rough,.19,water);
    // At the smallest sizes the bright upper rim and transmitted lower
    // edge survive even when the specular peak is narrower than one pixel.
    float top=-dot(slope,down);
    float glint=smoothstep(.14,.48,top);
    float rim=smoothstep(.32,.74,-top);
    albedo*=1.-water*(.14+.13*smoothstep(.4,.85,length(slope)));
    reflected+=water*(vec3(.255,.24,.27)*glint+vec3(.122,.099,.084)*rim);
  }
`;

export function skinRain(shader){
  shader.uniforms.showerClock=clock;
  shader.fragmentShader=wetSurface+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',`
      // Keep cosmetics, neck and ears untouched. Let the droplets thin out on the arms.
      float shoulderBand=smoothstep(120.,238.,p.y)*(1.-smoothstep(550.,580.,p.y))*
                         smoothstep(75.,125.,abs(p.x))*(1.-.62*smoothstep(461.,588.,abs(p.x)));
      dampen(p,-vViewPosition,shoulderBand,0.,normal,diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);
      #include <clearcoat_normal_fragment_begin>`);
}

function surfaceRain(shader,skin){
  shader.uniforms.showerClock=clock;
  shader.vertexShader='varying vec3 clothSite;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\nclothSite=position;');
  shader.fragmentShader='varying vec3 clothSite;\n'+wetSurface+shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_begin>',`
      float wetPanel=.42+.58*smoothstep(305.,518.,clothSite.y);
      dampen(clothSite,-vViewPosition,${skin?'.60,0.':'wetPanel,1.'},normal,diffuseColor.rgb,roughnessFactor,totalEmissiveRadiance);
      #include <clearcoat_normal_fragment_begin>`);
}

export function fabricRain(shader){ surfaceRain(shader,false); }
export function legRain(shader){ surfaceRain(shader,true); }
