import * as T from 'three';

// Hair reflects along a strand. Offset a tight, neutral reflection from a
// broader dyed reflection, and let backlight pass through the thinner tips.
// normal, combDirection and the light vectors are all in view space.
export const fibreInputs=`
  vec3 combDirection, cuticleTint, coreTint, shellDirection;
  float strandGlint, strandLight, angularWidth;
`;

export const fibreLighting=T.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );',`
  vec3 H=normalize(directLight.direction+geometryViewDir+vec3(.000001));
  float longitudinal=dot(combDirection,H);
  float incident=dot(geometryNormal,directLight.direction);
  float exposure=smoothstep(-.34,.77,incident);
  float along=dot(combDirection,directLight.direction);
  float crossLight=sqrt(saturate(1.-along*along));
  float cuticle=exp2(-angularWidth*pow2(longitudinal-.064));
  float cortex=exp2(-30.*pow2(longitudinal+.159));
  float back=pow2(saturate(-dot(geometryViewDir,directLight.direction)));
  float through=back*(.35+.65*crossLight)*strandLight;
  vec3 glints=cuticle*cuticleTint+cortex*coreTint;
  glints*=strandGlint*(.17+.83*exposure)*(.36+.64*crossLight);
  reflectedLight.directSpecular+=directLight.color*(glints+coreTint*through);
`);

// Extended sources on the strand tangent. The street light can be seen
// through thin tips. Its tint shifts from the cortex to the cuticle as the
// light moves toward grazing incidence. Filtering the lobe by its footprint
// preserves the line of light when a strand falls below a pixel.
export const fibreWindows=`
  {
    vec3 V=normalize(vViewPosition);
    vec3 K=mat3(viewMatrix)*normalize(vec3(-.52,.79,.62));
    vec3 R=mat3(viewMatrix)*normalize(vec3(.81,.46,-.45));
    float warm=dot(combDirection,normalize(V+K+vec3(.00001)));
    float cool=dot(combDirection,normalize(V+R+vec3(.00001)));
    float edge=pow2(1.-saturate(abs(dot(normal,V))));
    float key=smoothstep(-.21,.85,dot(normal,K));
    float rim=smoothstep(-.43,.63,dot(normal,R));
    float spread=1.+min(2.5,12.*pow2(fwidth(warm)));
    float amber=exp2(-.38*angularWidth*pow2(warm-.042)/spread)*inversesqrt(spread);
    float violet=exp2(-.26*angularWidth*pow2(cool+.127));
    vec3 rear=mat3(viewMatrix)*normalize(vec3(-.77,.62,-.73));
    float exposure=smoothstep(-.35,.46,dot(shellDirection,rear));
    float scatter=smoothstep(-.14,.82,dot(normal,rear))*exposure;
    float crest=dot(combDirection,normalize(V+rear+vec3(.00001)));
    float sky=exp2(-.22*angularWidth*pow2(crest-.078));
    float window=exp2(-12.*pow2(warm+.151));
    vec3 front=vec3(.94,.86,.773)*cuticleTint*amber*(.18+.82*key);
    vec3 side=vec3(.443,.679,1.21)*cuticleTint*violet*(.19+.81*rim);
    vec3 blue=vec3(.29,1.02,2.11)*cuticleTint*(.16+1.9*sky)*scatter;
    vec3 tint=coreTint*strandLight;
    outgoingLight+=strandGlint*(1.68*front+side*1.47+blue*1.46);
    outgoingLight+=tint*(.48*rim+.31*key)*(.17+.83*edge);
    outgoingLight+=tint*(window*key*.98+rim*violet*1.41);
    // Through the gaps above the temples the two long backlights
    // illuminate neighbouring hairs too. Use the bundle's direction,
    // leaving the high frequency reflection on the individual fibres.
    float halo=pow2(1.-saturate(abs(dot(shellDirection,V))));
    float neon=smoothstep(.03,.86,dot(shellDirection,R));
    vec3 bleed=vec3(.079,.201,.346)*exposure*(.38+.62*sky)
              +vec3(.257,.061,.124)*neon*(.31+.69*violet);
    outgoingLight+=(bleed*halo+vec3(.023,.094,.177)*scatter*(.085+.915*edge))*strandLight;
  }
`;
