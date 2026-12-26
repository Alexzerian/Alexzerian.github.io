import * as T from 'three';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';

// Static course landmarks. The mesh pack stores one copy of each local
// mesh, its material slots and the placement matrices in metres.
export async function loadLandmarks() {
  const [data,sheet,badge]=await Promise.all([
    fetch('/snow/landmarks.bin').then(async r=>{
      if(!r.ok)throw Error('Could not load landmarks ('+r.status+')');
      const payload=gunzipSync(new Uint8Array(await r.arrayBuffer()));
      return JSON.parse(new TextDecoder().decode(payload));
    }),
    new T.ImageLoader().loadAsync('/snow/landmarks.webp'),
    new T.ImageLoader().loadAsync('/snow/sxtricky.svg').catch(()=>null)
  ]);
  return {...data,sheet,badge};
}

// Low firs have their own foliage mesh. The taller trees have separate
// trunks and a high canopy, so only the trunk narrows the riding line.
export function treeBarriers(models) {
  const trees=[];
  for(const {name,transforms} of models) {
    if(!/Tree.*(SnowLeaves|Trunk)/.test(name))continue;
    const fir=name.includes('SnowLeaves');
    for(const m of transforms) {
      const scale=Math.hypot(m[0],m[1],m[2]);
      trees.push({x:m[9],y:m[11],z:-m[10],top:m[11]+(fir?6:30)*scale,
        radius:1.1+(fir?2.3:1.1)*scale});
    }
  }
  return trees;
}

// The arrow fences are slanted quads. Index them in the same world space
// as the course. A rider on a bridge can pass over a fence on a lower run.
export function fenceField(models){
  const cells=new Map(),size=16;
  const key=(x,z)=>x*65536+z;
  for(const {name,parts,transforms} of models){
    if(!name.startsWith('Fnc_'))continue;
    for(const m of transforms)for(const {pos} of parts){
      if(pos.length!==12)continue;
      const ends=[0,3,6,9].map(j=>{
        const x=pos[j],y=pos[j+1],z=pos[j+2];
        return {x:m[9]+m[0]*x+m[3]*y+m[6]*z,
          y:m[11]+m[2]*x+m[5]*y+m[8]*z,
          z:-m[10]-m[1]*x-m[4]*y-m[7]*z};
      });
      const xs=ends.map(p=>p.x),zs=ends.map(p=>p.z);
      const left=Math.floor((Math.min(...xs)-1)/size),right=Math.floor((Math.max(...xs)+1)/size);
      const near=Math.floor((Math.min(...zs)-1)/size),far=Math.floor((Math.max(...zs)+1)/size);
      for(let x=left;x<=right;x++)for(let z=near;z<=far;z++){
        const k=key(x,z);
        if(!cells.has(k))cells.set(k,[]);
        cells.get(k).push(ends);
      }
    }
  }
  return (x,y,z)=>{
    const group=cells.get(key(Math.floor(x/size),Math.floor(z/size)));
    if(!group)return false;
    for(const [a,b,c,d] of group){
      const dx=d.x-c.x,dz=d.z-c.z;
      const f=T.MathUtils.clamp(((x-c.x)*dx+(z-c.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const low=c.y+f*(d.y-c.y),high=a.y+f*(b.y-a.y);
      if(y>high||y+1.35<low)continue;
      const t=T.MathUtils.clamp((y+.56-low)/(high-low||1),0,1);
      const ax=c.x+t*(a.x-c.x),az=c.z+t*(a.z-c.z);
      const u=d.x+t*(b.x-d.x)-ax,v=d.z+t*(b.z-d.z)-az;
      const along=T.MathUtils.clamp(((x-ax)*u+(z-az)*v)/(u*u+v*v||1),0,1);
      const rx=x-ax-u*along,rz=z-az-v*along;
      if(rx*rx+rz*rz<.56*.56)return true;
    }
    return false;
  };
}

// The event screens share the source mesh and UV layout. Keep the sharper
// art in a small second array so the many terrain tiles stay at native size.
const displays=[17,36,22,6,25,38];
const layerFor=new Map(displays.map((tile,i)=>[tile,240+i]));
function signFace(ctx,tile,badge){
  // Draw in a common artboard coordinate system regardless of atlas size.
  const rect=(c,...box)=>{ctx.fillStyle=c;ctx.fillRect(...box);};
  function chevron(x,y,w,h,color){
    ctx.fillStyle=color;ctx.beginPath();
    ctx.moveTo(x,y);ctx.lineTo(x+w*.45,y);ctx.lineTo(x+w,y+h*.5);
    ctx.lineTo(x+w*.45,y+h);ctx.lineTo(x,y+h);ctx.lineTo(x+w*.54,y+h*.5);ctx.fill();
  }
  function stripe(x,y,w,h) {
    const blue=ctx.createLinearGradient(0,y,0,y+h);
    blue.addColorStop(0,'#0383c5');blue.addColorStop(1,'#07174a');
    rect(blue,x,y,w,h);
    for(const s of [-1,1]){
      ctx.save();
      ctx.translate(x+(s<0?w:0),y);ctx.scale(s,1);
      for(let i=0;i<4;i++)chevron((.024+i*.064)*w,h*.09,w*.092,h*.82,i===3?'#ffb932':'#39d6ff');
      ctx.restore();
    }
  }
  if(tile===6){
    stripe(0,0,512,74);
    if(badge)ctx.drawImage(badge,217,3,78,66);
    return;
  }
  if(tile===25){
    for(let x=0;x<512;x+=256){
      stripe(x,0,256,151);
      if(badge)ctx.drawImage(badge,x+9,11,238,129);
      stripe(x,151,256,129);
      rect('#ffb52b',x,148,256,6);
    }
    return;
  }
  if(tile===38){
    rect('#081124',0,216,512,296);
    for(let j=0;j<8;j++)for(let i=0;i<14;i++){
      if((i+j)%2===0)rect('#fafcff',i*37,216+j*37,37,37);
    }
    rect('#f7faff',63,385,380,104);rect('#0d265d',69,391,368,92);
    ctx.fillStyle='#ffd547';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='italic 1000 85px "Arial Black",Arial,sans-serif';
    ctx.fillText('FINISH',253,443,338);
    // The mesh reuses the bottom quarter of the sponsor panel for its sides.
    rect('#102c5b',267,0,241,210);
    if(badge)ctx.drawImage(badge,272,12,229,131);
    stripe(268,152,240,56);
    for(const x of [39,203]){
      ctx.save();ctx.translate(x,106);ctx.rotate(Math.PI/2);
      rect('#efefff',-106,-41,212,82);rect('#0b2859',-101,-33,202,66);
      ctx.font='italic 1000 50px "Arial Black",Arial,sans-serif';
      ctx.fillStyle='#ffe56e';ctx.fillText('FINISH',0,4,182);
      ctx.restore();
    }
    return;
  }
  rect('#060e19',0,0,512,512);
  ctx.save();
  ctx.shadowBlur=12;
  if(tile===22){
    // Each quarter of the original display addresses a different obstacle.
    for(const [i,caption] of ['CLIFF','ICE','GAP','JUMP'].entries()){
      const x=128+(i%2)*256,y=i>1?384:128;
      ctx.font='1000 91px "Arial Black",Arial,sans-serif';
      ctx.fillStyle=ctx.shadowColor='#ffdb43';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(caption,x,y+5,217);
      for(const dy of [-71,59])for(let j=0;j<8;j++){
        const c=x-76+19*j;
        ctx.beginPath();ctx.moveTo(c,y+dy);ctx.lineTo(c+12,y+dy);
        ctx.lineTo(c+6,y+dy+12);ctx.lineTo(c-6,y+dy+12);ctx.fill();
      }
    }
  }else {
    const palette=tile===17?['#9aefff','#17cdfb','#1178d8']:['#ffb664','#ff3842','#c01239'];
    for(let j=0;j<3;j++){
      ctx.shadowColor=palette[j];
      chevron(215+119*j,99,-163,314,palette[j]);
    }
  }
  ctx.restore();
  // A dark diode grille is visible up close and resolves to a solid stroke
  // at racing speed as the atlas filters down.
  for(let i=0;i<512;i+=5){
    rect('#09112266',i,0,1,512);rect('#09112266',0,i,512,1);
  }
}

// Store repeating textures as separate WebGL 2 layers, sharing one shader
// without sampling the neighbouring tiles at oblique angles or lower mip levels.
function tiles(sheet,size,slots,badge) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const stride=size*size*4,pixels=new Uint8Array(stride*slots.length);
  ctx.scale(size/512,size/512);
  slots.forEach((tile,i)=>{
    ctx.clearRect(0,0,512,512);
    ctx.drawImage(sheet,(tile%8)*128,Math.floor(tile/8)*128,128,128,0,0,512,512);
    if(size>128)signFace(ctx,tile,badge);
    if(tile===24){
      // Turn the pale, stretched support sails into dark anodised struts.
      ctx.save();ctx.globalCompositeOperation='source-atop';
      ctx.fillStyle='#122849db';ctx.fillRect(0,0,512,512);
      for(const y of [132,354,423]) {
        ctx.fillStyle='#41bad1';ctx.fillRect(0,y,512,5);
        ctx.fillStyle='#aec6d9';ctx.fillRect(0,y+7,512,3);
      }
      ctx.restore();
    }
    pixels.set(ctx.getImageData(0,0,size,size).data,i*stride);
  });
  const atlas=new T.DataArrayTexture(pixels,size,size,slots.length);
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping;
  atlas.generateMipmaps=true;
  atlas.minFilter=T.LinearMipmapLinearFilter;
  atlas.magFilter=T.LinearFilter;
  atlas.anisotropy=4;
  atlas.needsUpdate=true;
  return atlas;
}
function sceneryMaterial(sheet,count,badge,weather) {
  const atlas=tiles(sheet,128,Array.from({length:count},(_,i)=>i));
  const signs=tiles(sheet,384,displays,badge);
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,alphaTest:.32,roughness:.83});
  material.onBeforeCompile=shader=>{
    shader.uniforms.landmarks={value:atlas};
    shader.uniforms.weather={value:weather};
    shader.uniforms.signs={value:signs};
    shader.vertexShader='attribute float layer; varying vec3 propUv,propPos,propN;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','propUv=vec3(uv / 4096.0,layer);propPos=position;propN=normal;');
    shader.fragmentShader='uniform highp sampler2DArray landmarks,signs; uniform sampler2D weather; varying vec3 propUv,propPos,propN;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        if(propUv.z>238.5){
          vec4 pixel=texture(signs,vec3(propUv.xy,propUv.z-240.0));
          diffuseColor*=pixel;
          if(propUv.z<242.5){
            totalEmissiveRadiance=pixel.rgb*.88;
            diffuseColor.rgb*=.28;
          }
         }else diffuseColor*=texture(landmarks,propUv);
        float layer=floor(propUv.z+.5);
        bool stone=layer==0.||layer==37.||layer==40.;
        bool timber=layer==2.||layer==15.||layer==33.;
        bool steel=layer==9.||layer==10.||layer==12.||layer==16.||layer==24.||layer==30.||layer==35.;
        vec2 point=vec2(propPos.x+propPos.z*.76,propPos.y+propPos.z*.37);
        vec4 pock=texture2D(weather,point*vec2(.092,.166));
        vec4 grit=texture2D(weather,point*(timber?vec2(1.84,.21):vec2(.58)));
        float stain=smoothstep(.47,.78,grit.b*.5+pock.b*.5);
        vec2 border=abs(fract(propUv.xy)-.5);
        float edge=smoothstep(.44,.5,max(border.x,border.y));
        float oxide=steel?stain*(.39+.29*edge):0.;
        float ice=smoothstep(.48,.91,propN.y+.35*(pock.b-.5));
        if(layer<239.){
          diffuseColor.rgb*=mix(.94,1.04,grit.a);
          if(stone){
            diffuseColor.rgb*=mix(vec3(.39,.47,.57),vec3(1.),pock.b);
            diffuseColor.rgb*=.75+.47*grit.b;
          }
          if(timber)diffuseColor.rgb*=mix(vec3(.48,.33,.26),vec3(1.22,1.11,.94),grit.b);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.095,.037),oxide);
          if(steel)diffuseColor.rgb+=edge*.068;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.82,.94),ice*(stone?.88:.59));
        }
      `)
      .replace('#include <roughnessmap_fragment>',`
        float roughnessFactor=clamp((steel?.34:stone?.8:.64)+.17*(grit.b-.5)+.19*ice+.26*oxide,.27,.95);
      `)
      .replace('#include <metalnessmap_fragment>',`
        float metalnessFactor=steel?.53*(1.-ice)*(1.-oxide):0.;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec2 detail=(pock.rg-.5)*.65+(grit.rg-.5);
        float depth=stone?.73:timber?.36:steel?.16:.052;
        vec3 grain=mat3(viewMatrix)*vec3(detail.x,detail.y,detail.y*.37+detail.x*.76);
        normal=normalize(normal+grain*depth*(1.-.72*ice));
      `);
  };
  return material;
}

// Bake each course section into one draw. Positions stay full precision;
// normals and repeating texture coordinates use the compact mesh format.
function sectionGeometry(section) {
  const {vertices,indices,parts}=section;
  const position=new Float32Array(vertices*3),normal=new Int8Array(vertices*3);
  const coords=new Int16Array(vertices*2),layers=new Uint8Array(vertices);
  const faces=vertices<65536?new Uint16Array(indices):new Uint32Array(indices);
  const point=new T.Vector3(),normalMatrix=new T.Matrix3(),matrix=new T.Matrix4();
  let offset=0,at=0;
  for(const {part,m} of parts) {
    // Z-up source to the game's Y-up world.
    matrix.set(m[0],m[3],m[6],m[9],
               m[2],m[5],m[8],m[11],
              -m[1],-m[4],-m[7],-m[10],
               0,0,0,1);
    const reverse=matrix.determinant()<0;
    normalMatrix.getNormalMatrix(matrix);
    const {pos,norm,uv,index,texture}=part;
    for(let i=0;i<pos.length;i+=3) {
      const v=offset*3+i;
      point.fromArray(pos,i);
      if(texture===24 && point.z<15 && Math.min(Math.abs(point.x),Math.abs(point.y))>10.3){
        // Taper the stage's flared lower legs into the anchor collars. Leave
        // the suspension cables, upper crossmembers and source data intact.
        const axis=10.56+.248*point.z;
        point.x=.18*point.x+.82*Math.sign(point.x)*axis;
        point.y=.18*point.y+.82*Math.sign(point.y)*axis;
      }
      point.applyMatrix4(matrix).toArray(position,v);
      point.fromArray(norm,i).applyNormalMatrix(normalMatrix);
      normal[v]=Math.round(point.x*127);
      normal[v+1]=Math.round(point.y*127);
      normal[v+2]=Math.round(point.z*127);
    }
    coords.set(uv,offset*2);
    layers.fill(layerFor.get(texture)??texture,offset,offset+pos.length/3);
    for(let i=0;i<index.length;i+=3) {
      faces[at++]=offset+index[i];
      faces[at++]=offset+index[i+(reverse?2:1)];
      faces[at++]=offset+index[i+(reverse?1:2)];
    }
    offset+=pos.length/3;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(position,3));
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  g.setAttribute('uv',new T.BufferAttribute(coords,2));
  g.setAttribute('layer',new T.BufferAttribute(layers,1));
  g.setIndex(new T.BufferAttribute(faces,1));
  g.computeBoundingSphere();
  return g;
}

export function createLandmarks(group,{models,textures,sheet,badge},weather) {
  const material=sceneryMaterial(sheet,textures.length,badge,weather);
  const sections=new Map(),meshes=[];
  for(const {name,parts,transforms} of models)for(const m of transforms) {
    if(name.includes('Tree'))continue; // Instanced firs in alpine.js
    const key=Math.floor(m[9]/110)*65536+Math.floor(m[10]/110);
    if(!sections.has(key))sections.set(key,{vertices:0,indices:0,parts:[]});
    const section=sections.get(key);
    for(const part of parts) {
      section.vertices+=part.pos.length/3;
      section.indices+=part.index.length;
      section.parts.push({part,m});
    }
  }
  for(const section of sections.values()) {
    const mesh=new T.Mesh(sectionGeometry(section),material);
    mesh.receiveShadow=true;
    meshes.push(mesh);
    group.add(mesh);
  }
  sections.clear();
  return (x,y,z)=>{
    for(const mesh of meshes) {
      const {center:p,radius}=mesh.geometry.boundingSphere;
      mesh.visible=(x-p.x)**2+(y-p.y)**2+(z-p.z)**2<(radius+320)**2;
    }
  };
}

// Open up the narrow sightlines in Garibaldi's shortcut chutes and gates.
// Each correction moves the complete object, including attached sign faces
// or tree canopies. Coordinates are X and Z in metres in the Y-up scene.
export function clearSightlines(models,track) {
 const map=new Map(models.map(m=>[m.name.slice(4),m.transforms]));
 function shift(key,entries) {
  const copies=map.get(key);
  for(const [i,x,z] of entries) {
   const m=copies?.[i];if(!m)continue;
   const before=track.ground(m[9],-m[10],m[11]);
   m[9]+=x;m[10]-=z;
   const after=track.ground(m[9],-m[10],m[11]);
   if(Number.isFinite(after-before)&&Math.abs(after-before)<5)m[11]+=after-before;
  }
 }
 shift('Barricade_CrashBagA_2',[[1,1.8,-2.4],[2,3.2,-2.2],[0,4.9,-1.5],[3,5.6,-.65],[13,0,4.9],[16,0,-3.8],[19,-6.4,0]]);
 shift('TreeI_SnowLeaves_2',[[5,2.3,-.3],[6,1.6,-.25],[15,-4.5,-1],[34,-3.9,-1.1]]);
 shift('TreeH_SnowLeaves_7',[[6,3.4,-.4],[7,2.6,-.45],[125,-2.1,-4.2],[141,-1.3,-3.7]]);
 shift('Rock_Midrock2_2',[[0,-4.3,-1.1]]);
 shift('RockBoulder_AlpsA_Snow_2',[[3,-4,-1.2],[4,-4.8,-.5],[5,-10.3,-1.8]]);
 shift('RockBoulder_AlpsE_SharpSnow_2',[[2,-5.7,-.6]]);
 shift('MediaTower_Tall_2000',[[0,5.4,6.5]]);
 shift('DirectionalSignStand_1000',[[37,-2.7,2.6]]);
 shift('WarningSign_Jump_1000',[[13,-2.7,2.6]]);
 for(const part of ['Trunk','Leaves']){
  shift('Tree_Bushy'+part+'_1000',[[16,-2.3,-.2],[56,3.4,3.8],[58,-5.5,-3.8],[93,-6.7,3.6],[89,-7.8,1.3],[31,-.9,-5.6],[30,.95,2.4],[51,2.15,1.45],[104,4.65,-3.25],[102,-2.6,1.8],[103,-2.7,2.4],[101,-1.5,1.8]]);
  shift('Tree_Sparce'+part+'_1000',[[173,-2.9,-1.5],[119,8.2,2.9],[120,-3.3,-1.9],[121,-5,-2.1],[85,3.7,2.85],[88,-3.1,-.3],[83,5.7,3],[84,-2.3,-1.3],[184,-.75,-2.5],[188,2.7,3.3],[92,-4.6,-4.5]]);
 }
}
