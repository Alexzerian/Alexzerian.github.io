import * as T from 'three';

// One mipmapped field shared by the wall, ground and reflection pass. Filtering
// out the grit at grazing angles keeps the distant highlights from sparkling.
function makeField() {
  const bytes = new Uint8Array(256 * 256 * 4);
  let s = 917;
  for (let i = 0; i < bytes.length; i++) {
    s = s * 16807 % 2147483647;
    bytes[i] = s >>> 23;
  }
  const field = new T.DataTexture(bytes,256,256);
  field.wrapS = field.wrapT = T.RepeatWrapping;
  field.magFilter = T.LinearFilter;
  field.minFilter = T.LinearMipmapLinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  return field;
}

const noise = /* glsl */`
  uniform sampler2D wetField;
  vec4 fieldAt(vec2 uv) {
    return texture2D(wetField,uv*(1./256.))-.5;
  }
`;

// Store the local water coverage and small variations of the surface slope.
// The flat pools interrupt patches of rough, wet aggregate and collect in
// shallow depressions under the storefront, the streetlight and the car.
const ground = /* glsl */`
  float hollow(vec2 p,vec2 radius) {
    vec2 d=p/radius;
    return 1.-smoothstep(.06,1.28,dot(d,d));
  }
  vec4 groundWater(vec2 p) {
    mat2 turn=mat2(.8,.6,-.6,.8);
    vec4 large=fieldAt(p*vec2(.73,1.24)+87.2);
    vec4 medium=fieldAt(turn*p*2.73+92.3);
    vec4 small=fieldAt(p*vec2(7.6,12.2)+42.3);
    vec4 grit=fieldAt(turn*p*41.3+122.);
    vec2 q=p+.37*medium.xy+.123*small.yz;
    float basin=max(hollow(q-vec2(-2.8,.88),vec2(3.45,1.7)),
                    hollow(q-vec2(4.8,1.2),vec2(2.3,1.23)));
    basin=max(basin,max(hollow(q-vec2(-1.30,-2.56),vec2(1.68,.93)),
                        hollow(q-vec2(4.53,-3.47),vec2(.98,.53))));
    // Flow to the foot of the curb. Less rain reaches the sheltered wall.
    float gutter=1.-smoothstep(.04,.33,abs(p.y+1.41+.06*small.y));
    float shelter=1.-smoothstep(-4.93,-3.89,p.y);
    float level=.46+.40*large.z+.25*medium.y+.155*small.w+.102*grit.x
               +.26*basin+.18*gutter-.18*shelter;
    float pool=smoothstep(.526,.623,level);
    float damp=smoothstep(.21,.565,level);
    return vec4(pool,damp,.31*medium.zw+.61*small.xy+grit.zw);
  }
`;

const floorFinish = /* glsl */`
  vec4 water=groundWater(wetWorld.xz);
  float dry=1.-water.y;
  diffuseColor.rgb*=1.11-.20*water.y-.215*water.x;
  float roughnessFactor=mix(roughness*(.43+.68*packedStone.b)+.18*dry,.164,water.x);
  vec2 relief=packedStone.rg*2.-1.;
  relief*=1.48*normalScale*(1.-.87*water.x);
`;

const masonry = /* glsl */`
  // Water trickles down the brick face and wicks up from the pavement.
  vec2 p=wetWorld.xy+vec2(.83*wetWorld.z,0.);
  vec4 variation=fieldAt(p*vec2(1.13,.87)+132.4);
  float streak=fieldAt(p*vec2(10.5,.92)+variation.xy*.41).x;
  float drip=fieldAt(p*vec2(38.,1.84)+variation.yz).x;
  float base=1.-smoothstep(.07,.79,wetWorld.y+.33*variation.z);
  float damp=smoothstep(.02,.41,.28*variation.x+.49*streak+.21*drip+.30*base);
  diffuseColor.rgb*=vec3(1.)+.14*variation.z-vec3(.17,.16,.145)*damp-.21*base;
  float roughnessFactor=roughness*(.43+.68*packedStone.b)*mix(1.,.63,damp);
  vec2 relief=(packedStone.rg*2.-1.)*normalScale*1.37;
`;

function coat(material,field,isWall) {
  material.customProgramCacheKey=()=>isWall ? 'weathered-brick' : 'wet-paving';
  material.onBeforeCompile = shader => {
    shader.uniforms.wetField={value:field};
    shader.vertexShader='varying vec3 wetWorld;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwetWorld=(modelMatrix*vec4(position,1.)).xyz;');
    // R/G store slopes. Blue stores roughness, so rebuild the normal's Z
    // component instead of letting surface gloss alter the steepness.
    shader.fragmentShader='varying vec3 wetWorld;\n'+noise+(isWall?'':ground)+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',
        'vec3 packedStone=texture2D(roughnessMap,vRoughnessMapUv).rgb;\n'+(isWall?masonry:floorFinish))
      .replace('#include <normal_fragment_maps>',
        'normal=normalize(tbn*vec3(relief,sqrt(max(.08,1.-dot(relief,relief)))));');
  };
}

export function wetStreet(road,pavement,brick,darkBrick) {
  const field=makeField();
  for(const m of [road,pavement]) coat(m,field,false);
  for(const m of [brick,darkBrick]) coat(m,field,true);
  return {
    name:'WetReflector',
    uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},time:{value:0},wetField:{value:field}},
    vertexShader: /* glsl */`
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 wetWorld;
      void main() {
        vUv=textureMatrix*vec4(position,1.);
        wetWorld=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: noise+ground+/* glsl */`
      uniform sampler2D tDiffuse;
      uniform float time;
      varying vec4 vUv;
      varying vec3 wetWorld;
      void main(){
        vec2 p=wetWorld.xz;
        vec4 water=groundWater(p);
        float pool=water.x, damp=water.y;
        float sidewalk=1.-step(-1.69,p.y);
        float tilt=1.-clamp(normalize(cameraPosition-wetWorld).y,0.,1.);
        float fresnel=tilt*tilt*tilt;
        float strength=mix(.125,.58,damp)+.306*pool;
        strength*=mix(1.,.73,sidewalk)*(.95+.39*fresnel);
        // A passing drop bends the reflected image around the moving crest.
        vec2 cell=p*1.77;
        vec4 strike=textureLod(wetField,(floor(cell)+.5)/256.,0.)-.5;
        float cycle=time*(.84+.35*strike.w)+strike.x;
        float age=fract(cycle);
        vec2 hit=fract(strike.yz+.5+floor(cycle)*vec2(.603,.381));
        vec2 impact=fract(cell)-.5-.35*(hit-.5);
        float dist=length(impact);
        float phase=dist-.31*age;
        float ring=(1.-smoothstep(.009,.046,abs(phase)))-.52*(1.-smoothstep(.009,.046,abs(phase+.069)));
        ring*=pool*smoothstep(.0,.13,age)*(1.-smoothstep(.28,1.,age));
        // Static asphalt breaks up reflected lines. Only the water moves.
        vec2 wave=fieldAt(p*vec2(4.2,7.1)+time*vec2(.19,-.46)).xy
                 +fieldAt(p*vec2(9.7,14.4)+time*vec2(-.63,.3)).zw*.56;
        vec2 slope=water.zw*mix(.017,.0025,pool)+wave*(.001+.0023*damp);
        slope+=.008*ring*impact/max(.04,dist);
        vec2 uv=vUv.xy/vUv.w+slope*vec2(.43,1.);
        // A narrow lobe over still water, a much longer glint over stone.
        float radius=mix(.013,.007,damp)*(1.-.89*pool);
        vec2 axis=radius*vec2(.1,1.);
        vec3 col=texture2D(tDiffuse,uv).rgb*.24;
        for(int i=1;i<=4;i++) {
          float f=float(i);
          float weight=.224*exp(-.165*f*f);
          vec2 offset=axis*f;
          col+=(texture2D(tDiffuse,uv+offset).rgb+texture2D(tDiffuse,uv-offset).rgb)*weight;
        }
        // A slight glint at the lip opposite the eye catches the sky.
        float lip=clamp(dFdy(pool)-.32*dFdx(pool),0.,1.);
        vec3 localSky=vec3(.004,.005,.009)+.28*min(col,vec3(.31));
        float lamp=hollow(p-vec2(5.,-3.5),vec2(1.7,1.35));
        vec3 glimmer=(localSky+lamp*vec3(.137,.094,.048))*(.52*lip+.49*abs(ring));
        gl_FragColor=vec4(col*strength*vec3(.95,.9,1.05)+glimmer,1.);
      }`
  };
}
