import * as T from 'three';

// A single tile for every kit, including all the alternate colourways.
// Channels are twill, leather grain, clumped snow and directional scratches.
// Mipmaps progressively average out the individual threads at race distance.
let tile;
function surfaceTile(){
  if(tile)return tile;
  const pixels=new Uint8Array(128*128*4);
  let seed=226;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const noise=Float32Array.from({length:128*128},()=>random()-.5);
  const sample=(x,y,mask)=>noise[(y&mask)*128+(x&mask)];
  const lerp=T.MathUtils.lerp;
  function grain(x,y,s){
    const a=x/s,b=y/s,u=a|0,v=b|0,m=128/s-1;
    return lerp(lerp(sample(u,v,m),sample(u+1,v,m),a-u),
                lerp(sample(u,v+1,m),sample(u+1,v+1,m),a-u),b-v);
  }
  const q=Math.PI/4;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const k=128*y+x,n=noise[k],d=grain(x,y,4);
    const warp=Math.cos(2*q*x),weft=Math.cos(2*q*y);
    const cross=Math.cos(q*(x-y));
    pixels[4*k]=128+39*(warp+weft)+22*cross+29*n;
    pixels[4*k+1]=128+151*n+79*grain(x,y,2);
    pixels[4*k+2]=128+105*grain(x,y,16)+87*d+54*n;
  }
  for(let j=0;j<105;j++){
    const x=random()*128,y=random()*128,k=1+random()**2*54;
    const a=(random()-.5)*(j%3?.12:1.16),depth=80+random()*174;
    for(let t=0;t<k;t++){
      const i=4*((Math.floor(x+t*a)&127)+128*(Math.floor(y+t)&127))+3;
      pixels[i]=Math.max(pixels[i],depth*Math.sin(Math.PI*t/k));
    }
  }
  tile=new T.DataTexture(pixels,128,128);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;tile.needsUpdate=true;
  return tile;
}

// Keep the thread coordinates on the rest pattern through knee, waist and
// elbow deformation. Eight bytes per vertex and no extra per-frame updates.
export function pattern(g,name,i,bare){
  const kind=bare?0:name==='Snow pants'?2:
    name==='Thermal'||name==='Sleeve'?(i===1?10:3):
    name==='Hood'||name==='Scarf'?4:name==='Shearling'?5:
    i===1?6:i===2?7:i===4?8:i===6?9:i===3?11:i===9?12:1;
  const p=g.attributes.position,cut=new Int16Array(4*p.count);
  for(let j=0;j<p.count;j++){
    cut[j*4]=Math.round(8000*p.getX(j));
    cut[j*4+1]=Math.round(8000*(p.getY(j)-(name==='Thermal'?.309:0)));
    cut[j*4+2]=Math.round(8000*p.getZ(j));
    // Zoe's short cuff ends above her forearm tattoo.
    const tattoo=i===6&&(name==='Thermal'||(name==='Sleeve'&&p.getY(j)<-.18));
    cut[j*4+3]=tattoo?0:kind;
  }
  g.setAttribute('cut',new T.BufferAttribute(cut,4));
}

// Convert the local height field in metres to a view-space normal. The
// screen derivative basis stays continuous across the two atlas islands.
function relief(s,vertex,point,fragment,finish){
  s.uniforms.textileTile={value:surfaceTile()};
  const wrap=code=>'\n'+code+'\n';
  s.vertexShader=wrap(vertex+'\nvarying vec4 vCut;')+s.vertexShader
    .replace('#include <uv_vertex>','#include <uv_vertex>'+wrap(point));
  s.fragmentShader=wrap('uniform sampler2D textileTile; varying vec4 vCut;')+s.fragmentShader
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>'+wrap(fragment))
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>'+wrap(finish))
    .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+wrap(`
      vec3 surfaceDx=dFdx(-vViewPosition),surfaceDy=dFdy(-vViewPosition);
      vec3 sideX=cross(surfaceDy,normal),sideY=cross(normal,surfaceDx);
      float detSurface=dot(surfaceDx,sideX);
      vec3 slope=dFdx(reliefM)*sideX+dFdy(reliefM)*sideY;
      normal=normalize(normal-sign(detSurface)*slope/max(abs(detSurface),1.e-10));
    `));
}

export function textile(s){
  if(s.skinning)return; // Distant race proxies keep their two original draws.
  relief(s,'attribute vec4 cut;','vCut=vec4(cut.xyz*.125,cut.w);',`
    vec3 pCut=vCut.xyz;
    float kind=floor(vCut.w+.5);
    float covers=step(.5,kind);
    float jean=1.-step(.5,abs(kind-2.));
    float hideLayer=(1.-step(.5,abs(kind-6.)))+(1.-step(.5,abs(kind-10.)));
    float fleece=(1.-step(.5,abs(kind-5.)));
    vec2 yarn=vec2(pCut.x+.69*pCut.z,pCut.y+.18*pCut.z);
    vec4 wool=texture2D(textileTile,yarn/74.);
    vec4 wool2=texture2D(textileTile,vec2(pCut.x-.81*pCut.z,pCut.y-.16*pCut.z)/131.);
    float thread=mix(wool.r,wool.g,hideLayer)+.61*wool2.g-.805;
    // Clumps and finer strands stay on the collar through deformation.
    // Curl the grain around each tuft and filter out the fine pile first.
    float pile=0.;
    float fiber=thread;
    if(fleece>.5){
      vec2 nap=vec2(pCut.x-.37*pCut.y+.27*pCut.z,pCut.z+.61*pCut.y);
      vec4 locks=texture2D(textileTile,nap/106.);
      vec4 curls=texture2D(textileTile,(nap+vec2(wool.b,locks.b)*5.3)/44.);
      float curl=1.-smoothstep(.03,.25,abs(curls.b-.54));
      float fades=1.-smoothstep(1.4,5.4,length(fwidth(nap)));
      pile=(locks.b-.5)*.95+(curl-.54)*fades*.24;
      fiber=.37*thread+1.26*(curls.g-.5)+.65*(wool.g-.5);
    }
    float micro=1.-smoothstep(1.5,4.,fwidth(pCut.y));
    float seam=abs(pCut.z-16.*jean);
    float sidePanel=smoothstep(52.,130.,abs(pCut.x))*jean;
    float jog=abs(seam-mix(6.,9.,jean));
    float scaleEdge=clamp(.57*fwidth(seam),.24,2.5);
    float spacing=mix(5.,6.4,jean);
    float stepGap=abs(fract(pCut.y/spacing)-.5);
    float stitch=(1.-smoothstep(.65-scaleEdge,.65+scaleEdge,jog))*(1.-smoothstep(.27,.43,stepGap))*micro;
    float pipe=(1.-smoothstep(0.,3.4,seam))*micro;
    float join=kind==1.||kind==3.||kind>=6.?1.:sidePanel;
    stitch*=join;pipe*=join;
    float lineShade=dot(diffuseColor.rgb,vec3(.24,.64,.12));
    float reliefM=covers*(.00041*fiber+.0006*stitch-.00066*pipe+
      .00102*lineShade+.00013*(wool.b-.5)+.00158*pile);
    diffuseColor.rgb*=1.+covers*(fiber*.41-.22*pipe+.6*pile);
    diffuseColor.rgb+=stitch*(.10+lineShade*.43)*vec3(1.,.93,.79);
    if(kind==8.){
      // The ribbed lining wraps behind the zipper and under the shearling.
      float lining=smoothstep(470.,488.,pCut.y);
      float acrossNeck=pCut.x-.46*pCut.z;
      float threads=cos(1.9*acrossNeck)*(1.-smoothstep(.7,2.4,fwidth(acrossNeck)));
      float seamBand=1.-smoothstep(.4,1.9,abs(pCut.y-483.));
      vec3 knit=vec3(.057,.047,.049)*(1.+.15*threads+.51*fiber-.4*seamBand);
      diffuseColor.rgb=mix(diffuseColor.rgb,knit,lining);
      reliefM+=lining*(.00019*threads-.00052*seamBand);
    }
    float sheen=mix(.74-.22*hideLayer,.846,fleece);
    if(kind==8.||kind==11.)sheen=.48;
    roughnessFactor=mix(roughnessFactor,clamp(sheen-.19*fiber-.14*lineShade,.32,.92),covers);
    float hemSnow=jean*smoothstep(731.,922.,-pCut.y)*smoothstep(.59,.83,wool.b+.24*(wool2.b-.5));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.86,.99),hemSnow*.82);
    reliefM+=.00059*hemSnow;
    float teeth=0.;
    if((kind>5.5&&kind<9.5)||kind>11.5){
      // The front panels are centred on the metal zipper. Keep Zoe's
      // closure at the neck and stop the slider below the opening.
      float gold=1.-step(.5,abs(kind-8.));
      float halfZip=1.-step(.5,abs(kind-9.));
      vec2 track=vec2(vMapUv.x*1536.,(1.-vMapUv.y)*1024.);
      float rail=kind==6.?410.6:kind==7.?408.55:kind==8.?397.:kind==9.?401.7:
        mix(402.7,406.,smoothstep(196.,450.,track.y));
      float across=(track.x-rail)*2.21;
      float dxZ=abs(across);
      float widthZ=4.85+gold*3.05;
      float spaceZ=4.1+gold*1.5;
      float aa=clamp(fwidth(across)*.58,.24,3.);
      float rate=1.-smoothstep(2.,6.,fwidth(pCut.y));
      float zFront=1.-smoothstep(-64.,-20.,pCut.z);
      zFront*=smoothstep(177.+91.*gold,182.+91.*gold,track.y);
      zFront*=mix(1.,smoothstep(205.,208.,track.y)*(1.-smoothstep(224.,227.,track.y)),halfZip);
      float guardZ=zFront*(1.-smoothstep(widthZ+2.-aa,widthZ+2.+aa,dxZ));
      float stripZ=abs(fract(pCut.y/spaceZ+step(0.,across)*.5)-.5);
      float tooth=mix(.72,1.-smoothstep(.19,.42,stripZ),rate);
      teeth=zFront*tooth*(1.-smoothstep(widthZ-aa,widthZ+aa,dxZ));
      float hem=abs(dxZ-widthZ-6.);
      float stitchZ=zFront*micro*(1.-smoothstep(.6-aa,.6+aa,hem))*(1.-smoothstep(.27,.45,stepGap));
      vec3 alloy=mix(vec3(.58,.61,.66),vec3(.88,.46,.063),gold);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.033,.027,.028),guardZ*.87);
      diffuseColor.rgb=mix(diffuseColor.rgb,alloy,teeth*.89);
      diffuseColor.rgb+=.137*stitchZ;
      reliefM+=.00116*teeth-.00047*guardZ+.00039*stitchZ;
      roughnessFactor=mix(roughnessFactor,.29,teeth);
    }
  `,'metalnessFactor=mix(metalnessFactor,.68,teeth);');
}

export function hideSurface(s){
  relief(s,'','vCut=vec4(position*1000.,normal.y);',`
    // The rest shape stays fixed while the mitt blends between grasp poses.
    vec2 panel=vec2(vCut.x+.64*vCut.z,vCut.y-.28*vCut.z);
    vec4 hideNoise=texture2D(textileTile,panel/71.);
    vec4 fold=texture2D(textileTile,panel.yx/134.);
    float palm=1.-smoothstep(.08,.93,cloth.g);
    float abrasion=smoothstep(.5,.81,fold.b)*(.24+.51*palm)+.54*hideNoise.a;
    float surfaceGrain=hideNoise.g-.5;
    float rimShade=smoothstep(.12,.42,abs(cloth.r-.54));
    float threadEdge=smoothstep(.02,.36,fwidth(cloth.g))*(1.-smoothstep(.9,2.8,fwidth(panel.y)));
    float reliefM=.00025*surfaceGrain-.00021*abrasion+.00038*rimShade+.00053*threadEdge;
    diffuseColor.rgb*=1.+.22*surfaceGrain;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.259,.23),.146*abrasion);
    diffuseColor.rgb+=.048*threadEdge;
  `,`
    roughnessFactor=clamp(roughnessFactor+.106*surfaceGrain-.244*abrasion,.295,.82);
  `);
}

function finish(mat,key,shade){
  mat.customProgramCacheKey=()=>key;
  mat.onBeforeCompile=shade;
  return mat;
}

// Boots and bindings share one program. Use the existing hardware colours
// as material IDs, so the metal washers can reflect a light independently
// of the matte rubber, webbing, piping and painted leather around them.
export function hardware(mat,binding=false){
  return finish(mat,'snow-hardware',s=>{
    s.uniforms.bindingPart={value:binding?1:0};
    relief(s,'varying vec3 vWearAxis;','vCut=vec4(position*1000.,abs(normal.y));vWearAxis=abs(normal);',`
      vec3 rig=vCut.xyz;
      vec3 ratio=vWearAxis*vWearAxis;
      ratio/=max(dot(ratio,vec3(1.)),.0001);
      vec4 grain=ratio.x*texture2D(textileTile,rig.zy/83.)+
                 ratio.y*texture2D(textileTile,rig.xz/79.)+
                 ratio.z*texture2D(textileTile,rig.xy/89.);
      vec4 flake=texture2D(textileTile,vec2(rig.z-.58*rig.x,rig.y-.22*rig.x)/176.);
      float wearNoise=(grain.g-.5)+.25*(flake.g-.5);
      float salt=.74*grain.b+.26*flake.b+.16*(grain.g-.5);
      float roughEdge=grain.a+.32*flake.a;
      float steel=1.-smoothstep(.008,.044,min(distance(vColor.rgb,vec3(.617,.665,.753)),min(
        distance(vColor.rgb,vec3(.266,.314,.423)),distance(vColor.rgb,vec3(.407,.451,.474)))));
      float leather=smoothstep(44.,81.,rig.y)*(1.-bindingPart);
      float rubber=1.-smoothstep(14.,38.,rig.y);
      float grime=1.-smoothstep(.12,.42,salt);
      float cap=mix(1.-smoothstep(69.,194.,rig.y),1.-smoothstep(51.,241.,rig.y),bindingPart);
      float dust=smoothstep(.654,.844,salt+.081*cap+.058*vCut.w)*(.21+.79*cap);
      dust*=1.-.63*steel;
      float frost=clamp(dust*.72+.21*smoothstep(.81,.967,salt),0.,.84);
      float reliefM=.00024*wearNoise-.00014*roughEdge+.00051*dust;
      diffuseColor.rgb*=1.+.19*wearNoise-.30*grime;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.52,.56),roughEdge*.082);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.777,.861,.985),frost);
      roughnessFactor=clamp(.53+.29*rubber+.095*bindingPart-.09*leather+
        .21*wearNoise+.14*grime-.3*steel+.14*frost,.19,.91);
    `,'metalnessFactor=(.028+.81*steel)*(1.-frost);');
    s.fragmentShader='uniform float bindingPart; varying vec3 vWearAxis;\n'+s.fragmentShader;
  });
}

export function boardFinish(mat){
  return finish(mat,'waxed-deck',s=>relief(s,'','vCut=vec4(position*1000.,uv.x);',`
    vec2 along=vCut.xz;
    vec4 gouge=texture2D(textileTile,along/vec2(88.,211.));
    vec4 wax=texture2D(textileTile,vec2(along.x+.08*along.y,along.y)/vec2(156.,281.));
    float topCoat=1.-step(.5,vCut.w);
    float scrapes=clamp(gouge.a*.75+wax.a,0.,1.);
    float wear=smoothstep(81.,139.,abs(along.x));
    float stomp=(1.-smoothstep(93.,183.,abs(abs(along.y)-276.)))*topCoat;
    float powder=smoothstep(.688,.908,wax.b+.43*(gouge.b-.5)+.104*stomp);
    float cutLine=scrapes*(.29+.37*wear+.47*stomp);
    float reliefM=-.0004*cutLine+.00047*powder+.00005*gouge.g;
    diffuseColor.rgb*=.925+.143*wax.g;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.81,.9),cutLine*.38+powder*.64);
    roughnessFactor=clamp(.404-.158*topCoat+.17*(wax.b-.5)+.23*cutLine+.41*powder,.19,.83);
  `,'metalnessFactor*=1.-powder;'));
}
