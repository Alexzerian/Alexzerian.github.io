import * as T from 'three';

// Cosine-weighted rays traced in the seated pose. Rows 0–511 cover the
// building, then 288 rows for the seat, followed by the vertex streams.
// A second plane for skin records the falloff through the opposite wall.
// Near and far clothes share attributes, so both use the same fit.
const fit=[
  ['Black wool overcoat',21080,.81],
  ['Sweater buttons',6485,.65],
  ['Polo and ribbed cashmere',40677,.83],
  ['Black twill trousers',13870,.73],
  ['Low tops',6710,.64],
  ['Elastic laces and cream soles',11936,.64],
  ['Overcoat sleeves',10848,.73],
  ['Hands',11494,null],
  ['Chestnut',10070,.36],
  ['Portrait',20801,null],
  ['body',11158,null],
  ['Violet locks',54470,.32],
  ['Parted fringe',15288,.27],
  ['Ivory blouse',27126,.88],
  ['Collar and button band',9282,.79],
  ['Silk bow',7293,.69],
  ['White daisies',23838,.85],
  ['High waist and belt loops',3017,.76],
  ['Tailored black shorts',12172,.80],
  ['Turned hems',1780,.76],
  ['Exposed knee',1040,.87,0],
  ['Welt',910,.89,0],
  ['Exposed knee',1040,.87,1],
  ['Welt',910,.89,1]
];
const width=1024,rows=288,facade=512*width;
export const seatShadow=new T.DataTexture(new Uint8Array(width*rows),width,rows,T.RedFormat);
seatShadow.magFilter=T.LinearFilter;
seatShadow.minFilter=T.LinearMipmapLinearFilter;
seatShadow.generateMipmaps=seatShadow.needsUpdate=true;
let field;
export const transportReady=new T.ImageLoader()
  .loadAsync(new URL('./transport-b906774a39.webp',import.meta.url).href)
  .then(img=>{
    const canvas=document.createElement('canvas');
    canvas.width=img.width;canvas.height=img.height;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(img,0,0);
    const bytes=ctx.getImageData(0,0,img.width,img.height).data;
    field=new Uint8Array(bytes.length/4);
    for(let i=0;i<field.length;i++)field[i]=bytes[i*4];
    seatShadow.image.data.set(field.subarray(facade,facade+width*rows));
    seatShadow.needsUpdate=true;
  }).catch(()=>{field=null;});

// Fold the measured wall contacts into the existing weather layer. No
// additional draw or runtime sample, even in the window reflections.
export function fitWall(texture){
  transportReady.then(()=>{
    if(!field)return;
    const ctx=texture.image.getContext('2d');
    const ink=ctx.createImageData(width,512);
    for(let i=0;i<facade;i++){
      const f=field[i]/255;
      ink.data[i*4]=5;ink.data[i*4+1]=3;ink.data[i*4+2]=14;
      ink.data[i*4+3]=255*f*(1.31-.51*f);
    }
    const layer=document.createElement('canvas');
    layer.width=width;layer.height=512;
    layer.getContext('2d').putImageData(ink,0,0);
    ctx.save();ctx.resetTransform();ctx.drawImage(layer,0,0);ctx.restore();
    texture.needsUpdate=true;
  });
}

export function fitLight(scene){
  let at=facade+width*rows;
  for(const [name,count,strength,side] of fit){
    // Paired leg panels are built in the same order as the light bake.
    const mesh=side===undefined?scene.getObjectByName(name):scene.getObjectsByProperty('name',name)[side];
    const g=mesh?.geometry, n=g?.attributes.position.count;
    const start=at;
    at+=strength===null?count*2:count;
    if(!g)continue;
    const valid=field && n===count && at<=field.length;
    if(strength===null){
      const layers=new Uint8Array(n*2);
      if(valid)for(let i=0;i<n;i++){
        layers[i*2]=field[start+i];
        layers[i*2+1]=field[start+n+i];
      }
      g.setAttribute('tissue',new T.BufferAttribute(layers,2,true));
    }else if(valid){
      const c=g.attributes.color;
      if(!c)continue;
      // Reduce skylight under overlaps. Leave highlights to the surface
      // shader and allow a little coloured bounce in deep folds.
      for(let i=0;i<n;i++){
        const occlusion=field[start+i]*(strength/255);
        c.setXYZ(i,c.getX(i)*(1.-occlusion),c.getY(i)*(1.-occlusion*.982),c.getZ(i)*(1.-occlusion*.91));
      }
      c.needsUpdate=true;
    }
  }
  field=null;
}
