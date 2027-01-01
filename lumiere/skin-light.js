import * as T from 'three';

// The UVs are cylindrical in the original fitting coordinates. Each texel
// stores the fraction of the hemisphere, shop window and door left visible
// by the fitted skin, hair and glasses. Neutral access keeps the scene usable
// when an optional data map can't be fetched.
const open = new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
open.needsUpdate=true;
const neutral = new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);
neutral.needsUpdate=true;
const fetchField=(name,fallback=open)=>new T.TextureLoader()
  .loadAsync(new URL('./'+name,import.meta.url).href)
  .then(texture=>{
    texture.anisotropy=2;
    return texture;
  },()=>fallback);
const fields=[open,open,neutral,neutral];
export const accessReady=Promise.all([
  fetchField('alex-visibility-494fa91acc.webp'),
  fetchField('reze-visibility-fdc76723f6.webp'),
  fetchField('alex-expression-ffc20f1297.webp',neutral),
  fetchField('reze-expression-7a2a1a8071.webp',neutral)
]).then(maps=>{for(let i=0;i<maps.length;i++)fields[i]=maps[i];});
export const reliefAtlas=alex=>fields[alex?2:3];
export const skinAccess=alex=>fields[alex?0:1];

export const visibility=`
  vec2 atlas=vec2(82.*atan(sampleSite.x,sampleSite.z+78.0001)/216.+.5,
                  (sampleSite.y+140.)/240.);
  vec3 access=texture2D(irradianceField,atlas).rgb;
  float extent=(1.-smoothstep(.428,.495,abs(atlas.x-.5)))
    *smoothstep(-132.,-93.,sampleSite.y)*(1.-smoothstep(74.,100.,sampleSite.y))
    *smoothstep(-64.,-16.,sampleSite.z);
  // Closed lids cover the opening of the neutral atlas.
  float blinkCover=region(side-vec2(30.,0.),vec2(15.,5.5));
  visibilityField=mix(vec3(1.),access,extent*(1.-blinkCover*.90)*.83);
  skinWeight=headMask*smoothstep(-82.,-33.,sampleSite.z);
`;

// Use separate broad and narrow lobes. The shop is an extended warm key,
// the door a cool strip seen at grazing angles. Evaluate the two lobes only
// on skin, with the same world directions in the street and its reflections.
export const keyResponse=`
  {
    vec3 V=normalize(vViewPosition);
    vec3 K=mat3(viewMatrix)*normalize(vec3(-.79,.49,.576));
    vec3 R=mat3(viewMatrix)*normalize(vec3(.91,.31,-.292));
    vec3 H=normalize(K+V+vec3(.00001));
    float nl=dot(tissueNormal,K);
    float wrap=dot(tissueNormal,R);
    vec3 lit=.5*(nl+sqrt(nl*nl+diffusion*diffusion));
    float cover=visibilityField.x,window=visibilityField.y,door=visibilityField.z;
    float surface=dot(normal,V);
    float fuzz=pow2(1.-saturate(dot(tissueNormal,V)));
    float oblique=pow2(1.-saturate(surface));
    float broad=exp2(-19.*(1.-saturate(dot(tissueNormal,H))));
    float fine=exp2(-163.*(1.-saturate(dot(normal,H))));
    float matte=saturate(1.19-1.53*oilFilm);
    vec3 diffuse=diffuseColor.rgb;
    vec3 shop=vec3(1.,.79,.633);
    vec3 neon=vec3(.455,.427,1.);
    vec3 bounce=vec3(.47,.58,.99);
    vec3 cavity=mix(vec3(.51,.413,.39),vec3(1.),cover);
    vec3 shaped=outgoingLight*vec3(.293,.325,.408)*(.72+.28*door);
    shaped+=diffuse*(shop*(.195+1.141*window)*lit+neon*(.56*door+.172)*saturate(wrap));
    shaped+=diffuse*(.063+.132*door)*bounce*(.8-.2*tissueNormal.y);
    shaped*=cavity;
    float film=.032+.164*oilFilm;
    shaped+=shop*window*(.19+.81*cover)*saturate(nl+.17)*
      (.053*broad+fine*(film+1.12*sheenMask));
    shaped+=neon*(.026+.09*oilFilm)*saturate(wrap)*oblique;
    shaped+=vec3(1.,.69,.50)*nearFace*fuzz*matte*(.042+.139*max(0.,nl))*(.30+.70*cover);
    // A long reflection from the windows sits above the diffusion layer.
    // The top lobe breaks up over the micro-normal at portrait distance.
    vec3 ray=reflect(-V,normal)*mat3(viewMatrix);
    vec3 coarseRay=reflect(-V,tissueNormal)*mat3(viewMatrix);
    vec2 wide=(ray.xy-vec2(-.31,.44))*vec2(1.44,3.36);
    vec2 narrow=(ray.xy-vec2(.53,.16))*vec2(5.7,1.72);
    float source=exp(-dot(wide,wide)*2.8)*smoothstep(.24,.68,ray.z);
    float strip=exp(-dot(narrow,narrow)*3.4)*smoothstep(.20,.58,ray.z);
    float rough=saturate((.74-roughnessFactor)*2.44);
    vec3 glaze=vec3(.98,.94,.91)*source*(.25+.75*window)
      +vec3(.47,.66,1.)*strip*(.18+.82*door);
    float broken=.47+.86*sheenMask+rough*.61;
    shaped+=glaze*broken*(.025+.105*oilFilm+.397*sheenMask)*(.48+.52*cover);
    float reflected=exp(-6.8*(1.-saturate(dot(coarseRay,normalize(vec3(-.85,.36,.22))))));
    shaped+=vec3(.106,.166,.26)*reflected*(.24+.5*cover)*(.42+oilFilm);
    // Copper backlight on the far cheek, soft red transmission in the
    // ear and nostril, and a blue lift where the neon grazes the temple.
    vec3 backKey=mat3(viewMatrix)*normalize(vec3(-.91,.49,-.52));
    float back=saturate(dot(tissueNormal,backKey));
    float passThrough=saturate(.32-nl)*transmission;
    shaped+=vec3(.72,.254,.114)*passThrough*(.08+.31*wrap*wrap)*(.48+.52*cover);
    shaped+=vec3(.583,.282,.118)*back*back*(.12+.81*oblique)*(.39+.61*cover);
    shaped+=vec3(.163,.241,.644)*saturate(wrap)*(.12+.31*oblique)*door;
    shaped*=1.-vec3(.384,.44,.447)*throat;
    outgoingLight=mix(outgoingLight,shaped,skinWeight);
  }
`;
