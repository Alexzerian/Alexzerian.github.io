import {ShaderChunk} from 'three';

// Intersect the reflected ray with the bounds of the street. The probe was
// exposed at the middle of the parked car, .95 m above the road. Correct
// the displacement at each panel so the shop sign has believable parallax.
const localReflection=ShaderChunk.envmap_physical_pars_fragment.replace(
  'reflectVec = inverseTransformDirection( reflectVec, viewMatrix );',`
    reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
    vec3 probeOffset=panelPosition-vec3(0.,.95,0.);
    vec3 walls=mix(vec3(-8.,-.95,-4.65),vec3(8.,7.3,9.5),step(vec3(0.),reflectVec));
    vec3 distanceToWall=abs(walls-probeOffset)/max(abs(reflectVec),vec3(.0001));
    float rayLength=min(min(distanceToWall.x,distanceToWall.y),distanceToWall.z);
    reflectVec=normalize(probeOffset+reflectVec*rayLength);
  `);

// Raindrops are evaluated on the panels in metres. No screen coordinates,
// scrolling textures, particle meshes or accumulated history are needed.
const water = `
  varying vec3 panelPosition;
  uniform float rainTime;

  vec3 rainHash(vec3 c) {
    vec3 v=fract(c*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yxz+33.33);
    return fract((v.xxy+v.yxx)*v.zyx);
  }

  // Channels: two components of surface slope, coverage, and glint.
  vec4 bead(vec2 uv, vec2 spacing, float radius, float fall, float salt, float pixelSize) {
    vec2 tile=uv/spacing;
    vec2 cell=floor(tile);
    vec3 seed=rainHash(vec3(cell,salt));
    float clock=rainTime*mix(.19,.58,seed.y)+seed.x;
    float age=fract(clock);
    vec3 shape=rainHash(vec3(cell+salt,floor(clock)+salt));
    float life=smoothstep(.0,.095,age)*(1.-smoothstep(.72,1.,age));
    float r=radius*(.5+.53*shape.y)*sqrt(life)*(.71+.29*smoothstep(.05,.48,age));
    vec2 v=(fract(tile)-.5)*spacing;
    float slide=smoothstep(.18,.74,fract(shape.x+shape.z))*fall;
    float travel=(spacing.y-3.5*radius)*slide*(.61+.39*shape.y);
    float start=(shape.z-.5)*(spacing.y-3.5*radius-travel)-.5*travel;
    float t=max(0.,(age-.22)/.78);
    float y=start+travel*t*t;
    float drift=.36*radius*slide;
    float x=(shape.x-.5)*(spacing.x-3.6*radius);
    float dx=v.x-x-drift*sin((v.y-start)*152.+salt);
    float dy=v.y-y;
    vec2 rel=vec2(dx,dy/(1.+t*slide*.52));
    float aa=min(radius*.74,.52*pixelSize);
    float contour=1.-smoothstep(r-aa,r+aa+.00001,length(rel));
    vec2 slope=rel/max(.0001,r);
    float cap=contour*life;
    // A thin tapered film behind a moving drop drains away locally.
    float trail=clamp(travel*t*t,.001,.071);
    float weight=smoothstep(-trail,0.,dy)*(1.-smoothstep(-max(.00001,r),0.,dy+.00001));
    float width=r*(.185+.20*weight);
    float film=(1.-smoothstep(width-aa,width+aa+.00001,abs(dx)))*weight*life*slide*t;
    float glint=cap*pow(max(0.,1.-length(slope-vec2(-.29,-.32))),3.3);
    return vec4(slope*cap+.6*film*vec2(clamp(dx/(width+.0001),-1.,1.),0.),
      cap+.47*film,glint+.11*film);
  }

  vec4 shower(vec2 uv, float fall, float salt, float px) {
    vec4 drops=bead(uv,vec2(.028,.037),.0033,.64*fall,salt,px);
    if(px<.004)
      drops+=bead(uv+vec2(.824,.37),vec2(.014,.016),.00156,.28*fall,salt+13.,px)*
        (1.-smoothstep(.0011,.004,px));
    drops+=bead(uv+vec2(.482,1.537),vec2(.037,.151),.00465,fall,salt+4.,px);
    drops+=bead(uv+vec2(.279,.344),vec2(.051,.23),.00524,fall,salt+7.,px);
    return drops;
  }

  void rainOnPanel(vec3 point,vec3 n,out vec3 gradient,out vec2 light) {
    float px=max(.00002,min(length(dFdx(point)),length(dFdy(point))));
    gradient=vec3(0.);
    light=vec2(0.);
    if(px>.010 || n.y<-.3)return;
    // Choose one projection for each face, keeping the metre scale fixed.
    // The lower axis runs downhill on windows and vertically on doors.
    bool top=n.y>.89;
    bool side=abs(n.x)>abs(n.z);
    vec3 across=(!top&&side)?vec3(0.,0.,1.):vec3(1.,0.,0.);
    vec3 outward=side?vec3(sign(n.x),0.,0.):vec3(0.,0.,sign(n.z));
    vec3 down=vec3(0.,-1.,0.);
    float salt=side?27.:42.;
    if(top){
      down=vec3(0.,0.,1.);
      salt=63.;
    } else if(n.y>.43){
      down=down*.605+outward*.796;
      salt+=11.;
    }
    float flow=top?0.:sqrt(max(0.,1.-n.y*n.y));
    vec4 surface=shower(vec2(dot(point,across),dot(point,down)),flow,salt,px);
    gradient=across*surface.x+down*surface.y;
    light=surface.zw;
    float visibility=(1.-smoothstep(.0038,.010,px))*smoothstep(-.3,.04,n.y);
    gradient=(gradient-dot(gradient,n)*n)*visibility;
    light*=visibility;
  }
`;

// Thin clear lacquer over metallic paint. The broad reflections pick up
// very slight curvature between the source panels' original vertex normals.
// A finer layer affects only the base coat at close range.
const lacquer = `
  vec3 waviness=sin(panelPosition.zxy*vec3(34.,19.,27.)+panelPosition.yzx*11.);
  clearcoatNormal=normalize(clearcoatNormal+mat3(viewMatrix)*waviness*.0031);
  float pixelSpan=max(length(dFdx(panelPosition)),length(dFdy(panelPosition)));
  float detailFade=1.-smoothstep(.001,.0045,pixelSpan);
  vec3 fleck=rainHash(floor(panelPosition*655.))-.5;
  normal=normalize(normal+mat3(viewMatrix)*fleck*(detailFade*.019));
  roughnessFactor+=fleck.x*(detailFade*.045);
  diffuseColor.rgb*=mix(.71,1.,smoothstep(.175,.59,panelPosition.y));
`;

// At a shallow viewing angle the tinted side windows mask the interior.
// Keep the reflection contribution over the transmitted light.
const glazing = `
  float incidence=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
  float grazing=pow(1.-incidence,2.5);
  float reflected=max(max(outgoingLight.x,outgoingLight.y),outgoingLight.z);
  float coverage=clamp(.76*grazing+.34*smoothstep(.06,1.,reflected),0.,1.);
  diffuseColor.a=mix(diffuseColor.a,.97,coverage);
`;

export function wetBodywork(M,clock,origin,parked) {
  for(const material of [M.paint,M.glass]){
    const glass=material===M.glass;
    const previous=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-rain-'+(glass?'glass':'body')+(parked?'-local':'');
    material.onBeforeCompile=function(shader,renderer){
      previous.call(this,shader,renderer);
      shader.uniforms.rainTime=clock;
      shader.uniforms.rainOrigin={value:origin};
      shader.vertexShader='varying vec3 panelPosition; uniform vec3 rainOrigin;\n'+
        shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          panelPosition=(modelMatrix*vec4(transformed,1.)).xyz-rainOrigin;
        `);
      if(parked)shader.fragmentShader=shader.fragmentShader.replace(
        '#include <envmap_physical_pars_fragment>',localReflection);
      shader.fragmentShader=water+shader.fragmentShader
        .replace('#include <clearcoat_normal_fragment_maps>',`
          #include <clearcoat_normal_fragment_maps>
          ${glass?'':lacquer}
          vec3 slope;
          vec2 drops;
          rainOnPanel(panelPosition,inverseTransformDirection(normal,viewMatrix),slope,drops);
          vec3 tilt=mat3(viewMatrix)*slope;
          clearcoatNormal=normalize(clearcoatNormal+tilt*.72);
          normal=normalize(normal+tilt*${glass?'.5':'.115'});
          roughnessFactor=mix(roughnessFactor,.14,min(1.,drops.x)*.73);
        `)
        .replace('#include <opaque_fragment>',`
          vec3 sparkle=vec3(.54,.71,1.)*drops.y*${glass?'1.52':'.98'};
          outgoingLight=outgoingLight*(1.-min(1.,drops.x)*.16)+sparkle;
          ${glass?glazing:''}
          // Keep subpixel specular flashes from flooding the bloom buffer.
          outgoingLight=min(outgoingLight,vec3(8.));
          #include <opaque_fragment>
        `);
    };
  }
}
