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
