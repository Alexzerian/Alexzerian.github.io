import * as T from 'three';
import {gunzipSync} from 'three/addons/libs/fflate.module.js';

// Static course landmarks. The mesh pack stores one copy of each local
// mesh, its material slots and the placement matrices in metres.
export async function loadLandmarks() {
  const [data,sheet]=await Promise.all([
    fetch('/snow/landmarks.bin').then(async r=>{
      if(!r.ok)throw Error('Could not load landmarks ('+r.status+')');
      const payload=gunzipSync(new Uint8Array(await r.arrayBuffer()));
      return JSON.parse(new TextDecoder().decode(payload));
    }),
    new T.ImageLoader().loadAsync('/snow/landmarks.webp')
  ]);
  return {...data,sheet};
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

// Store repeating textures as separate WebGL 2 layers, sharing one shader
// without sampling the neighbouring tiles at oblique angles or lower mip levels.
function sceneryMaterial(sheet,count) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const pixels=new Uint8Array(128*128*4*count);
  for(let i=0;i<count;i++) {
    ctx.clearRect(0,0,128,128);
    ctx.drawImage(sheet,(i%8)*128,Math.floor(i/8)*128,128,128,0,0,128,128);
    pixels.set(ctx.getImageData(0,0,128,128).data,i*128*128*4);
  }
  const atlas=new T.DataArrayTexture(pixels,128,128,count);
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.wrapS=atlas.wrapT=T.RepeatWrapping;
  atlas.generateMipmaps=true;
  atlas.minFilter=T.LinearMipmapLinearFilter;
  atlas.magFilter=T.LinearFilter;
  atlas.needsUpdate=true;
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,alphaTest:.32,roughness:.83});
  material.onBeforeCompile=shader=>{
    shader.uniforms.landmarks={value:atlas};
    shader.vertexShader='attribute float layer; varying vec3 propUv;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','propUv=vec3(uv / 4096.0,layer);');
    shader.fragmentShader='uniform highp sampler2DArray landmarks; varying vec3 propUv;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','diffuseColor*=texture(landmarks,propUv);');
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
      point.fromArray(pos,i).applyMatrix4(matrix).toArray(position,v);
      point.fromArray(norm,i).applyNormalMatrix(normalMatrix);
      normal[v]=Math.round(point.x*127);
      normal[v+1]=Math.round(point.y*127);
      normal[v+2]=Math.round(point.z*127);
    }
    coords.set(uv,offset*2);
    layers.fill(texture,offset,offset+pos.length/3);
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

export function createLandmarks(group,{models,textures,sheet}) {
  const material=sceneryMaterial(sheet,textures.length);
  const sections=new Map(),meshes=[];
  for(const {parts,transforms} of models)for(const m of transforms) {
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
