import * as T from 'three';

// Rounded single-line lettering, independent of the visitor's installed fonts.
// One 74 by 106 cell plus the stroke. The same numerals are used at three sizes.
const outlines={
  '0':'M37 0 C13 0 0 22 0 53 S13 106 37 106 S74 84 74 53 S61 0 37 0 Z',
  '1':'M10 22 L37 0 V106',
  '2':'M5 23 C16 -11 70 -6 70 26 C70 42 59 51 45 64 L4 106 H72',
  '3':'M5 18 C21 -10 69 -4 69 24 C69 39 55 51 35 51 C56 51 73 60 73 78 C73 110 20 117 4 89',
  '4':'M57 106 V0 L0 75 H74',
  '5':'M67 0 H14 L9 51 C31 31 71 41 71 73 C71 108 28 117 4 91',
  '6':'M52 0 L11 55 C6 62 4 67 4 74 C4 92 18 106 37 106 C56 106 70 92 70 74 C70 56 56 42 37 42 C26 42 17 47 11 55',
  '7':'M2 0 H72 L17 106',
  '8':'M37 49 C17 49 6 38 6 25 C6 11 19 0 37 0 S68 11 68 25 C68 38 57 49 37 49 C15 49 2 60 2 77 S16 106 37 106 S72 94 72 77 S59 49 37 49',
  '9':'M22 106 L63 51 C68 44 70 39 70 32 C70 14 56 0 37 0 C18 0 4 14 4 32 C4 50 18 64 37 64 C48 64 57 59 63 51',
  ',':'M30 105 L18 130',
  A:'M-3 106 L37 0 L77 106 M12 70 H62',
  D:'M2 0 V106 H24 C58 106 77 84 77 53 S58 0 24 0 Z',
  E:'M66 0 H7 V106 H66 M7 52 H60',
  F:'M66 0 H7 V106 M7 52 H60',
  H:'M0 0 V106 M74 0 V106 M0 52 H74',
  I:'M37 0 V106',
  M:'M-10 106 V0 L37 72 L84 0 V106',
  N:'M0 106 V0 L74 106 V0',
  O:'M37 0 C7 0 -12 24 -12 53 S7 106 37 106 S86 82 86 53 S67 0 37 0',
  R:'M4 106 V0 H37 C79 0 79 57 37 57 H4 M37 57 L74 106',
  S:'M68 13 C53 -9 6 -2 6 25 C6 55 69 44 69 78 C69 111 19 115 2 91',
  T:'M-1 0 H75 M37 0 V106',
  U:'M0 0 V68 C0 118 74 118 74 68 V0',
  W:'M-23 0 L7 106 L37 12 L67 106 L97 0'
};

function screenPainter(ctx){
  const glyphs=Object.fromEntries(Object.entries(outlines).map(([key,path])=>[key,new Path2D(path)]));
  const width=c=>({M:139,W:148,I:56,'1':68,',':43,' ':47,O:139}[c]??112);
  const blue='#0099ff',ice='#459cfe',cobalt='#0258ef';
  const pad=n=>String(n).padStart(2,'0');

  function label(str,x,y,size,color,center=false,weight=24){
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(size,size);
    ctx.strokeStyle=color;
    ctx.lineWidth=weight;
    let cursor=center?-[...str].reduce((w,c)=>w+width(c),0)*.5:0;
    for(const c of str){
      const w=width(c);
      ctx.save();
      ctx.translate(cursor+w/2-37+(c==='1'?10:c===','?15:0),-53);
      if(glyphs[c])ctx.stroke(glyphs[c]);
      ctx.restore();
      cursor+=w;
    }
    ctx.restore();
  }
  function tile(x,y,w,h,r,color){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.roundRect(x,y,w,h,r);
    ctx.fill();
  }
  function digits(n,y){
    const pair=pad(n);
    ctx.save();
    ctx.translate(140,y-53);
    ctx.strokeStyle=ice;
    ctx.lineWidth=16.5;
    ctx.stroke(glyphs[pair[0]]);
    ctx.translate(106,0);
    ctx.stroke(glyphs[pair[1]]);
    ctx.restore();
  }

  // Reference complications are illustrative values, never live device data.
  const icons=[
    'M-16 -6 L-10 -14 Q-8 -17 -5 -13 L0 -6 L3 -6 L9 3 L14 7 Q18 11 12 14 L7 12 L-5 1 L-10 -4 Z M-17 -2 L-11 -1 L5 14 Q1 17 -3 13 L-16 1 Z',
    'M0 -8 C-7 -19 -22 -9 -14 2 L0 16 L14 2 C22 -9 7 -19 0 -8',
    'M-3 -16 H3 V-13 H6 Q8 -13 8 -11 V13 Q8 16 6 16 H-6 Q-8 16 -8 13 V-11 Q-8 -13 -6 -13 H-3 Z',
    'M-12 -4 L-9 -10 Q-8 -12 -5 -12 H5 Q8 -12 9 -10 L12 -4 H15 V0 H13 V10 H8 V7 H-8 V10 H-13 V0 H-15 V-4 Z M-9 -3 H9 L6 -9 H-6 Z M-9 0 V3 H-4 V1 Z M9 0 V3 H4 V1 Z'
  ].map(d=>new Path2D(d));
  const stats=['1,117','92','99','166 MI'];
  const weekdays=['SUN','MON','TUE','WED','THU','FRI','SAT'];
  ctx.setTransform(ctx.canvas.width/700,0,0,ctx.canvas.height/700,0,0);
  ctx.lineCap=ctx.lineJoin='round';
  return date=>{
    ctx.fillStyle='#000';
    ctx.fillRect(0,0,700,700);
    label(weekdays[date.getDay()],302,125,.238,cobalt,true,23);
    tile(357,98,76,54,10,'#082478');
    label(String(date.getDate()),395,125,.24,cobalt,true);
    digits(date.getHours()%12||12,274);
    digits(date.getMinutes(),413);
    for(let i=0;i<4;i++){
      const y=230+i*72;
      ctx.save();
      ctx.translate(381,y);
      ctx.fillStyle=blue;
      ctx.fill(icons[i],'evenodd');
      ctx.restore();
      label(stats[i],407,y,.234,ice,false,26);
    }
    tile(286,530,128,85,42.5,'#053992');
    label(pad(date.getSeconds()),350,572,.334,'#007eff',true,26);
  };
}

// A single emissive texture lies under the crystal reflections. Redraw only
// on a new wall-clock second and only when the wearer is close enough.
export function dial(mesh,basis){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)return;
  const paint=screenPainter(ctx);
  const mat=mesh.material;
  mat.emissiveMap=new T.CanvasTexture(canvas);
  mat.emissiveMap.colorSpace=T.SRGBColorSpace;
  mat.emissiveMap.anisotropy=4;
  mat.emissive.setRGB(.86,.97,1.43);
  mat.emissiveIntensity=0;
  // The anti-reflective center keeps the numbers legible under the street
  // lights. Leave the rolled perimeter glossy.
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float film=.24+.76*smoothstep(.28,.48,length(vEmissiveMapUv-.5));
      outgoingLight-=(1.-film)*(reflectedLight.directSpecular+reflectedLight.indirectSpecular);
      #include <opaque_fragment>`);
  };
  const center=new T.Vector3(0,34,0).applyMatrix4(basis).multiplyScalar(.001);
  const normal=new T.Vector3(0,1,0).transformDirection(basis);
  const ray=new T.Vector3(),axis=new T.Vector3(),pos=new T.Vector3();
  let last=-1;
  mesh.onBeforeRender=(_,scene,camera)=>{
    pos.copy(center).applyMatrix4(mesh.matrixWorld);
    ray.setFromMatrixPosition(camera.matrixWorld).sub(pos);
    // Approach in world space. A change of zoom or phone orientation
    // alone must never wake a watch across the street.
    const awake=1-T.MathUtils.smoothstep(ray.length(),1.28,1.82);
    const view=ray.normalize().dot(axis.copy(normal).transformDirection(mesh.matrixWorld));
    mat.emissiveIntensity=awake*T.MathUtils.smoothstep(view,.045,.52);
    if(!mat.emissiveIntensity)return;
    const now=Date.now(),second=Math.floor(now/1000);
    if(second===last)return;
    paint(new Date(now));
    mat.emissiveMap.needsUpdate=true;
    last=second;
  };
}
