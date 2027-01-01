import * as T from 'three';

// Hair reflects along a strand. Offset a tight, neutral reflection from a
// broader dyed reflection, and let backlight pass through the thinner tips.
// normal, combDirection and the light vectors are all in view space.
export const fibreInputs=`
  vec3 combDirection, cuticleTint, coreTint;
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

// Two area lights reflected along a curved fibre. The front lobe is broad
// enough to read at bench distance. The violet rim catches grazing strands.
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
    float amber=exp2(-.55*angularWidth*pow2(warm-.042));
    float violet=exp2(-.36*angularWidth*pow2(cool+.127));
    vec3 front=vec3(.94,.86,.773)*cuticleTint*amber*(.18+.82*key);
    vec3 side=vec3(.443,.679,1.21)*cuticleTint*violet*(.19+.81*rim);
    outgoingLight+=strandGlint*(front+side*.84);
    outgoingLight+=coreTint*strandLight*(.35*rim+.19*key)*(.22+.78*edge);
  }
`;
