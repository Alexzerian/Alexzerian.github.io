import * as T from 'three';
import {film,human,anime} from './look.js';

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
  anime?open:fetchField(human?'human-visibility-00e3e83108.webp':film?'reze-visibility-9d17229be0.webp':'reze-visibility-268c86df92.webp'),
  fetchField('alex-expression-ffc20f1297.webp',neutral),
  anime?neutral:fetchField('reze-expression-7a2a1a8071.webp',neutral)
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
    vec3 K=mat3(viewMatrix)*normalize(vec3(-.843,.578,.491));
    vec3 R=mat3(viewMatrix)*normalize(vec3(.94,.35,-.48));
    vec3 H=normalize(K+V+vec3(.00001));
    float nl=dot(tissueNormal,K);
    float wrap=dot(tissueNormal,R);
    vec3 lit=.5*(nl+sqrt(nl*nl+diffusion*diffusion));
    // Red light carries further across a curved cheek and the edge of
    // cartilage. Keep filament reflections on the unblurred surface.
    float terminator=exp2(-6.1*nl*nl)*(.52+.48*nearFace);
    lit*=1.+vec3(.144,-.031,-.076)*terminator;
    float cover=visibilityField.x,window=visibilityField.y,door=visibilityField.z;
    float surface=dot(normal,V);
    float fuzz=pow2(1.-saturate(dot(tissueNormal,V)));
    float oblique=pow2(1.-saturate(surface));
    float broad=exp2(-19.*(1.-saturate(dot(tissueNormal,H))));
    float fine=exp2(-163.*(1.-saturate(dot(normal,H))));
    float matte=saturate(1.19-1.53*oilFilm);
    vec3 diffuse=diffuseColor.rgb;
    vec3 shop=vec3(1.,.772,.587);
    vec3 neon=vec3(.335,.378,1.);
    vec3 bounce=vec3(.401,.556,.914);
    vec3 cavity=mix(vec3(.555,.398,.372),vec3(1.),cover);
    vec3 shaped=outgoingLight*vec3(.236,.254,.33)*(.655+.345*door);
    // Screen the two area lights with different apertures. The warmer
    // light rolls off across the nose while the door skims the jaw.
    float front=smoothstep(-.21,.68,nl);
    shaped+=diffuse*(shop*(.13+1.28*window)*lit*(.73+.27*front)
                     +neon*(.82*door+.095)*saturate(wrap));
    shaped+=diffuse*(.058+.104*door)*bounce*(.8-.2*dot(tissueNormal,viewMatrix[1].xyz));
    shaped*=cavity;
    // A broad return from the wet road fills the low angle of the face,
    // especially where the cheek turns away from the window.
    shaped+=diffuse*vec3(.063,.065,.086)*(.41+.59*cover)*(1.-.7*front);
    float film=.032+.164*oilFilm;
    shaped+=shop*window*(.19+.81*cover)*saturate(nl+.17)*
      (.082*broad+fine*(1.12*film+1.32*sheenMask));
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
    shaped+=glaze*broken*(.028+.126*oilFilm+.472*sheenMask)*(.48+.52*cover);
    float reflected=exp(-6.8*(1.-saturate(dot(coarseRay,normalize(vec3(-.85,.36,.22))))));
    shaped+=vec3(.091,.154,.242)*reflected*(.24+.5*cover)*(.42+oilFilm);
    // Copper backlight on the far cheek, soft red transmission in the
    // ear and nostril, and a blue lift where the neon grazes the temple.
    vec3 backKey=mat3(viewMatrix)*normalize(vec3(-.91,.49,-.52));
    float back=saturate(dot(tissueNormal,backKey));
    float passThrough=saturate(.32-nl)*transmission;
    shaped+=vec3(.72,.254,.114)*passThrough*(.08+.31*wrap*wrap)*(.48+.52*cover);
    // The street light behind the bench passes through thin tissue
    // and catches surface fuzz. Thin edges warm up before the specular rim.
    float veil=back*back*(.12+.88*oblique)*(.28+.72*cover);
    shaped+=vec3(.133,.481,.827)*veil;
    shaped+=vec3(.86,.142,.054)*back*transmission*(.27+.52*fuzz)*cover;
    shaped+=vec3(.19,.196,.651)*saturate(wrap)*(.08+.53*oblique)*door;
    vec3 lamp=normalize(vec3(.86,.39,-.33));
    float reflectedLamp=exp2(-18.*(1.-saturate(dot(ray,lamp))));
    shaped+=vec3(.79,.315,.124)*reflectedLamp*(.17+.76*oilFilm)*door;
    // A low, diffuse return from the pavement. Use world-space down,
    // so the fill stays below the chin even as the viewer orbits.
    float returnLight=saturate(-dot(tissueNormal,viewMatrix[1].xyz));
    shaped+=diffuse*vec3(.054,.069,.135)*returnLight*cover;
    #ifdef COMPANION
      // Broad reflected light under the lower lids. Leave the canthi
      // and the lash shadows intact as the eyes move.
      vec2 lower=(vec2(abs(p.x),p.y)-vec2(31.,663.))/vec2(22.,8.8);
      float roll=exp(-dot(lower,lower))*smoothstep(99.,119.,p.z);
      shaped+=roll*diffuse*vec3(.093,.097,.106);
    #endif
    #ifdef LIFE
      // The broad light bouncing off the blouse reaches under the brow.
      // Temper the cool rim on thin tissue where the door is visible.
      vec2 orbit=(vec2(abs(p.x),p.y)-vec2(29.5,678.))/vec2(21.,11.8);
      float eye=exp(-dot(orbit,orbit))*smoothstep(95.,115.,p.z);
      vec2 midface=(vec2(abs(p.x),p.y)-vec2(31.,649.))/vec2(48.,49.);
      float skin=smoothstep(72.,106.,p.z);
      float halfTone=exp(-dot(midface,midface))*skin;
      vec3 paper=diffuse*vec3(.609,.525,.491)*(.73+.27*cover);
      shaped=mix(shaped,paper,halfTone*.126+.258*eye);
      shaped+=diffuse*vec3(.109,.129,.119)*eye;
      vec2 muzzle=vec2(p.x,p.y-646.)/vec2(18.,22.);
      shaped*=1.-.106*skin*exp(-dot(muzzle,muzzle));
      // Gently cool the dark side only. Keep the specular response on
      // the nose and the moist lip margin independent of pigmentation.
      shaped+=vec3(.013,.019,.032)*halfTone*(1.-front)*(.4+.6*cover);
      shaped*=1.-vec3(.046,.094,.104)*skin*max(0.,.27+nl);
    #endif
    #ifdef ILLUSTRATED
      // Group the small planes into a broad lit side and a cool half-tone.
      // The window still rotates across the face with the head pose.
      float lightPlane=smoothstep(-.28,.53,nl);
      vec3 fill=mix(vec3(.357,.357,.469),vec3(.866,.727,.691),lightPlane);
      vec3 paint=diffuse*fill*(.63+.37*cover)+.042*neon*door;
      shaped=mix(shaped,paint,.445);
      vec2 mantle=(vec2(abs(p.x),p.y)-vec2(34.,650.))/vec2(22.,12.);
      shaped+=vec3(.045,.006,.004)*exp(-dot(mantle,mantle));
      // Warm return in the lip seam and a broken reflection along the
      // lower lip. Both follow the face as it relaxes and smiles.
      vec2 mouth=vec2(abs(p.x),p.y-613.);
      float contact=exp(-dot(mouth/vec2(23.,2.4),mouth/vec2(23.,2.4)));
      float lip=smoothstep(119.,134.,p.z);
      shaped+=vec3(.062,.016,.014)*contact*lip;
      vec2 rollUV=(mouth+vec2(-4.,4.2))/vec2(12.,3.);
      shaped+=vec3(1.,.82,.78)*lip*exp(-dot(rollUV,rollUV))*(.014+.102*fine)*sheenMask;
      shaped*=1.-.245*smoothstep(.36,.88,oblique);
    #endif
    shaped*=1.-vec3(.491,.506,.487)*throat;
    outgoingLight=mix(outgoingLight,shaped,skinWeight);
  }
`;
