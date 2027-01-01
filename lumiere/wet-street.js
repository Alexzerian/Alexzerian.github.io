import * as T from 'three';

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

const noise = `
  uniform sampler2D wetField;
  vec4 fieldAt(vec2 uv) {
    return texture2D(wetField,uv*(1./256.))-.5;
  }
`;

const ground = `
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
    float gutter=1.-smoothstep(.04,.33,abs(p.y+1.41+.06*small.y));
    float shelter=1.-smoothstep(-4.93,-3.89,p.y);
    float level=.46+.40*large.z+.25*medium.y+.155*small.w+.102*grit.x
               +.26*basin+.18*gutter-.18*shelter;
    float pool=smoothstep(.524,.611,level);
    float damp=smoothstep(.21,.565,level);
    return vec4(pool,damp,.31*medium.zw+.61*small.xy+grit.zw);
  }
`;

const floorFinish = `
  vec4 water=groundWater(wetWorld.xz);
  float dry=1.-water.y;
  diffuseColor.rgb*=1.11-.20*water.y-.215*water.x;
  float roughnessFactor=mix(roughness*(.43+.68*packedStone.b)+.21*dry,.127,water.x);
  vec2 relief=packedStone.rg*2.-1.;
  relief*=1.48*normalScale*(1.-.87*water.x);
`;

const reliefMap = `
  vec2 wallUV=vMapUv;
  vec2 dxMap=dFdx(wallUV),dyMap=dFdy(wallUV);
  float texelLength=max(length(dxMap),length(dyMap))*1.95;
  vec3 wallNormal=inverseTransformDirection(normalize(vNormal),viewMatrix);
  vec3 view=normalize(cameraPosition-wetWorld);
  vec2 tangent=abs(wallNormal.x)>.5?view.zy:(abs(wallNormal.y)>.5?view.xz:view.xy);
  float detail=1.-smoothstep(.002,.009,texelLength);
  // Offset one ray per patch of mortar, in texture space. Keep the two
  // endpoints fixed and interpolate the crossing to avoid moving layers.
  float seed=textureLod(wetField,wallUV*3.97,0.).a;
  float facing=dot(view,wallNormal);
  if(detail>0.&&facing<.99995) {
    vec2 advance=tangent*(.0145*detail/max(.29,facing));
    vec2 cursor=wallUV;
    float previous=1.,difference=1.,last=0.,gap=0.;
    for(int i=0;i<11;i++){
      float layer=(i==0||i==10)?float(i)*.1:(float(i)+.66*seed-.33)*.1;
      gap=layer-last;
      last=layer;
      cursor=wallUV-layer*advance;
      float depth=1.-textureGrad(roughnessMap,cursor,dxMap,dyMap).b;
      difference=depth-layer;
      if(difference<=0.)break;
      previous=difference;
    }
    wallUV=cursor+advance*gap*(-difference/max(.00001,previous-difference));
  }
  vec3 packedStone=textureGrad(roughnessMap,wallUV,dxMap,dyMap).rgb;
  diffuseColor.rgb*=textureGrad(map,wallUV,dxMap,dyMap).rgb;
`;

const masonry = `
  vec2 p=wetWorld.xy+vec2(.83*wetWorld.z,0.);
  vec4 variation=fieldAt(p*vec2(1.13,.87)+132.4);
  float streak=fieldAt(p*vec2(10.5,.92)+variation.xy*.41).x;
  float drip=fieldAt(p*vec2(38.,1.84)+variation.yz).x;
  float base=1.-smoothstep(.07,.79,wetWorld.y+.33*variation.z);
  float damp=smoothstep(-.02,.4,.28*variation.x+.49*streak+.21*drip+.30*base);
  float joint=1.-smoothstep(.425,.662,packedStone.b);
  vec4 clay=fieldAt(wallUV*vec2(8.,24.)+variation.xy);
  vec4 pores=fieldAt(wallUV*vec2(685.,997.));
  vec4 grain=fieldAt(mat2(.8,.6,-.6,.8)*wallUV*331.);
  // The scan contains six bricks by twenty courses. Seed each stone
  // independently across the building and fade the change at the joint.
  vec2 cell=wallUV*vec2(6.,20.)+vec2(-.7,.045);
  cell.x+=.5*mod(floor(cell.y),2.);
  vec2 centre=abs(fract(cell)-.5);
  float face=(1.-smoothstep(.37,.485,centre.x))*(1.-smoothstep(.32,.465,centre.y));
  vec3 dye=textureLod(wetField,(floor(cell)+.5)/256.,0.).rgb-.5;
  dye*=face*(1.-joint);
  float sheltered=0.;
  if(detail>0.) {
    // Follow the relief up toward either the sign or the warm wall lamp.
    // Skip the extra lookups at street distance.
    float dxLight=mix(-.35,5.,smoothstep(1.,3.6,wetWorld.x))-wetWorld.x;
    vec2 source=vec2(clamp(dxLight,-2.,2.),clamp(5.25-wetWorld.y,-1.25,2.4));
    vec2 stepUV=source*.00152;
    for(int i=1;i<=3;i++){
      float travel=float(i);
      float h=textureGrad(roughnessMap,wallUV+stepUV*travel,dxMap,dyMap).b;
      sheltered=max(sheltered,(h-packedStone.b)-.081*travel);
    }
    sheltered=detail*smoothstep(.004,.224,sheltered);
  }
  float wear=pores.z*.28+grain.x*.15;
  diffuseColor.rgb*=vec3(1.)+.21*variation.z+vec3(.28,.23,.17)*clay.x
    +vec3(.407,.266,.149)*dye.r+vec3(.042,.153,.245)*dye.b
    -vec3(.258,.231,.196)*damp-.275*base+wear-.27*joint-.47*sheltered;
  diffuseColor.rgb+=vec3(.0009,.0008,.0007)*joint;
  float roughnessFactor=clamp(roughness*mix(1.045,.438,damp)+.142*joint+
    .095*wear+.064*clay.y+.092*dye.g,.278,.99);
  vec2 relief=(packedStone.rg*2.-1.)*normalScale*1.27+.137*pores.xy+.063*grain.yz;
`;

function coat(material,field,isWall) {
  material.customProgramCacheKey=()=>isWall ? 'weathered-brick' : 'wet-paving';
  material.onBeforeCompile = shader => {
    shader.uniforms.wetField={value:field};
    shader.vertexShader='varying vec3 wetWorld;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwetWorld=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader='varying vec3 wetWorld;\n'+noise+(isWall?'':ground)+shader.fragmentShader
      .replace('#include <map_fragment>',isWall?reliefMap:'#include <map_fragment>')
      .replace('#include <roughnessmap_fragment>',isWall?masonry:
        'vec3 packedStone=texture2D(roughnessMap,vRoughnessMapUv).rgb;\n'+floorFinish)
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
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 wetWorld;
      void main() {
        vUv=textureMatrix*vec4(position,1.);
        wetWorld=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: noise+ground+`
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
        float strength=mix(.104,.57,damp)+.37*pool;
        strength*=mix(1.,.73,sidewalk)*(.95+.39*fresnel);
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
        vec2 wave=fieldAt(p*vec2(4.2,7.1)+time*vec2(.19,-.46)).xy
                 +fieldAt(p*vec2(9.7,14.4)+time*vec2(-.63,.3)).zw*.56;
        vec2 slope=water.zw*mix(.018,.00195,pool)+wave*(.001+.00185*damp);
        slope+=.0098*ring*impact/max(.04,dist);
        // A second, much finer ripple field intersects the expanding
        // rings. Dampen both outside the water and below one pixel.
        vec2 tap=p*vec2(3.71,3.24)+.61;
        vec4 randomTap=textureLod(wetField,(floor(tap)+.5)/256.,0.);
        vec2 offsetTap=fract(tap)-.5+.24*(randomTap.xy-.5);
        float nearHit=length(offsetTap);
        float life=fract(time*(.961+.54*randomTap.z)+randomTap.w);
        float band=nearHit-.351*life;
        float fineRing=exp2(-864.*band*band)*smoothstep(.012,.145,life)*
          (1.-smoothstep(.29,1.,life))*pool*(1.-smoothstep(.045,.132,length(fwidth(tap))));
        slope+=.0039*fineRing*offsetTap/max(.048,nearHit);
        vec2 uv=vUv.xy/vUv.w+slope*vec2(.43,1.);
        float radius=mix(.013,.007,damp)*(1.-.89*pool);
        vec2 axis=radius*vec2(.1,1.);
        vec3 col=texture2D(tDiffuse,uv).rgb*.24;
        for(int i=1;i<=4;i++) {
          float f=float(i);
          float weight=.224*exp(-.165*f*f);
          vec2 offset=axis*f;
          col+=(texture2D(tDiffuse,uv+offset).rgb+texture2D(tDiffuse,uv-offset).rgb)*weight;
        }
        float lip=clamp(dFdy(pool)-.32*dFdx(pool),0.,1.);
        vec3 localSky=vec3(.004,.005,.009)+.28*min(col,vec3(.31));
        float lamp=hollow(p-vec2(5.,-3.5),vec2(1.7,1.35));
        vec3 glimmer=(localSky+lamp*vec3(.137,.094,.048))*(.61*lip+.62*abs(ring)+.41*fineRing);
        gl_FragColor=vec4(col*strength*vec3(.95,.9,1.05)+glimmer,1.);
      }`
  };
}
