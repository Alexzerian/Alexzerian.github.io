import * as T from 'three';

const {PI,abs,pow,sin,cos}=Math;

// Both styles of lens share a dielectric top coat. Keep the sharp edge
// reflection independent of the tint and broaden it toward grazing angles.
export const coating=`
  vec3 coated(vec3 base,vec3 view,vec3 n,vec3 reflected,float edge){
    float grazing=1.-abs(dot(normalize(view),normalize(n)));
    float reflectance=.036+.88*pow(grazing,4.);
    float ring=smoothstep(.79,.96,edge)*(1.-smoothstep(.965,1.,edge));
    float band=reflected.y-.19-.12*reflected.x;
    float width=.019+min(.025,fwidth(band))*.74;
    float panel=(1.-smoothstep(.002,width,abs(band)))*
      (1.-smoothstep(.24,.65,abs(reflected.x+.15)));
    vec3 film=mix(vec3(.39,.64,.99),vec3(.75,.57,.98),grazing);
    vec3 reflection=film*(.16+.63*smoothstep(-.4,.93,reflected.y));
    return mix(base,reflection,reflectance)+vec3(.73,.91,1.)*
      (panel*.165+ring*(.035+.31*reflectance));
  }
`;

const metal=0xd5dcf0;
const v=p=>new T.Vector3(...p);

// The lens, rolled rim and hinge all follow the same wrap. Dimensions
// are in portrait millimetres, measured off the nose, brow and ear meshes.
const frames={
  0:{rim:0xe5e9f5,wire:1.55,depth:109,sweep:36,width:76,cy:116,
    path:[[9,122],[14,132],[30,137],[57,138],[70,133],[75,120],[72,105],
      [66,95],[54,91],[39,93],[25,100],[15,111]],
    arm:[[74.5,126,-75],[77,125,-60],[77,121,-39],[75.8,111,-24],[77.2,105.1,-13],[77.7,101.3,1],[78,100,3]],
    pad:[11.8,115,-102.14,-98.85],inset:[.28,1.79],drop:[-.78,.39]},
  1:{rim:0xe4efff,wire:2.2,depth:97.7,sweep:35,width:73,cy:114,
    path:[[7.8,117],[18,125],[49,131],[71,131],[70,116],[61,103],[45,99],[26,100],[14,106]],
    arm:[[71.7,123,-64],[74,122,-53],[73.6,119,-38],[71.7,112,-19],[72.9,110,-7],[74,110,3],[75,106,10],[76,95,18]],
    pad:[10.3,112,-88.76,-91.64],inset:[-.13,.76],drop:[2.8,3.84]},
  7:{rim:0x521525,wire:2.7,depth:104,sweep:33,width:77,cy:114,
    path:[[10,119],[17,128],[49,131],[73,130],[77,117],[69,99],[51,95],[28,97],[17,104]],
    arm:[[76.3,122,-71],[83,122,-61],[87.4,120,-43],[85.9,116,-34],[76.2,112,-20],[76,109,-8],[78,109,2],[80,106.5,8],[81,102,12]],
    pad:[12.6,115,-95.96,-96.96],inset:[.06,.18],drop:[1.25,1.37]},
  5:{rim:0x676169,wire:2.6,depth:106,sweep:39,width:80,cy:111,
    path:[[0,140,118],[6,140,117],[13,140,105],[20,140,96],[32,140,91],
       [55,138,91],[69,134,95],[76,129,100],[79,123,107],[80,116,116]],
    arm:[[79,121,-68.1],[81,120,-58],[80,117,-39],[76,110,-24],[78,107,-8],[81,106.5,1],[83,103,10],[84,95,18]],
    pad:[13.5,114,-95.37,-91.08],inset:[1.27,1.55],drop:[2.62,2.84]},
  4:{pad:[14,110,-114.2,-115.44],rim:0xdfbb88,wire:3.25,depth:124,sweep:47,width:99,cy:114,
    path:[[0,151,121],[8,151,119],[18,152,111],[29,153,98],[43,154,90],
       [63,152,85],[82,147,86],[93,140,91],[98,130,99],[99,114,114]]}
};

// Molded temples taper to a narrow curved earpiece. Orient the wide
// section vertically even where the arm turns in towards the head.
function armature(i,s,kit,add,oval,grid){
  const aviator=i===0;
  const arm=new T.CatmullRomCurve3(kit.arm.map(([x,y,z])=>new T.Vector3(s*x,y,z)));
  const rings=29,sides=8,steel=aviator?metal:kit.rim;
  const p=new T.Vector3(),axis=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
  add(grid(sides,rings,(u,t,k,j)=>{
    if(!k){
      arm.getPoint(t,p);arm.getTangent(t,axis);
      p.x-=s*kit.inset[s>0?1:0]*T.MathUtils.smoothstep(t,.24,.53);
      p.y-=kit.drop[s>0?1:0]*T.MathUtils.smoothstep(t,i===0?.45:.55,i===0?.7:.74);
      right.set(axis.z*s,0,-axis.x*s).normalize();up.crossVectors(axis,right).normalize();
    }
    const hinge=T.MathUtils.smoothstep(t,0,.71);
    const taper=1-.83*T.MathUtils.smoothstep(t,.935,1);
    const x=cos(2*PI*u)*(aviator?1.5:3.14-hinge*1.09)*taper;
    const y=sin(2*PI*u)*(aviator?1.66:5.65-hinge*3.2)*taper;
    return [...p.clone().addScaledVector(right,x).addScaledVector(up,y).toArray(),steel,.87+.12*sin(2*PI*u)];
  }));
  const seat=arm.getPoint(.049);
  const a=aviator?2.2:3.7,b=aviator?2.2:5.1;
  oval(steel,seat.x,seat.y,seat.z,a,b,5.6);
  const pin=arm.getPoint(.15);
  oval(metal,pin.x+s*(a-.35),pin.y,pin.z,.94,1.6,aviator?1.8:3);
}

function pads(i,s,kit,oval,line){
  const [w,y]=kit.pad,z=kit.pad[s<0?2:3];
  const x=w+(s>0&&i===5?-1.4:0);
  const c=i===0?metal:kit.rim;
  oval(i===0?0xb9a79a:i===1?0xb8bbc4:0x231926,s*x,y,z,2.6,6.7,3.65,-s*.33,s*.51);
  line(c,i===0?1.1:i===4?3.4:2.03,[[s*(i===0?10.8:i===5?8:x+1.1),i===0?116.6:i===5?115:y+3.3,-kit.depth+(i===0?.72:1.5)],[s*(x+.1),y+2,z-3.5],[s*x,y,z-1]]);
}

export function eyewear(i,{add,lenses,oval,line,grid}) {
  const spec=frames[i];
  if(!spec)return;
  const {rim,wire,depth,width,sweep,path,cy}=spec;
  const profile=(x,y)=>-depth+sweep*pow(abs(x)/width,2.55)+(y-cy)**2*.0023;
  if(i===4||i===5){
    const rows=new T.CatmullRomCurve3(path.map(v));
    const surface=(u,t)=>{
      const f=2*u-1,{x,y:high,z:low}=rows.getPoint(abs(f));
      const y=low+(high-low)*t;
      return new T.Vector3(Math.sign(f)*x,y,profile(x,y));
    };
    const lens=grid(48,12,(u,t)=>[...surface(u,t).toArray(),0xffffff]);
    const uv=lens.attributes.uv;
    for(let k=0;k<uv.count;k++)uv.setY(k,Math.max(abs(uv.getX(k)*2-1),abs(uv.getY(k)*2-1)));
    lenses.push(lens);
    const outline=[];
    for(let k=0;k<48;k++)outline.push(surface(k/48,1));
    for(let k=48;k>0;k--)outline.push(surface(k/48,0));
    const frame=new T.CatmullRomCurve3(outline,true);
    add(new T.TubeGeometry(frame,96,wire,8,true),rim);
    if(i===4){
      // A recessed gasket and narrow inner lip catch different highlights
      // as the curved mirrored lens turns into and out of the sun.
      const bevel=outline.map(p=>new T.Vector3(p.x*.973,114+.931*(p.y-114),p.z-1.64));
      add(new T.TubeGeometry(new T.CatmullRomCurve3(bevel,true),96,1.53,6,true),0x33211e);
      const seal=outline.map(p=>p.clone().add(new T.Vector3(0,0,7)));
      add(new T.TubeGeometry(new T.CatmullRomCurve3(seal,true),96,7.9,8,true),0x241c16);
      for(const s of [-1,1]){
        line(0x31241e,6.75,[[s*96,126,profile(96,126)],[s*106,128,-67],[s*112,131,-56]]);
        oval(0x40251c,s*111,131,-55,6.4,11,9,0,-s*.41);
        oval(0xe1b884,s*117,131,-57,1.7,3.6,3.6,0,-s*.41);
      }
    }
  }else{
    for(const s of [-1,1]){
      const frame=new T.CatmullRomCurve3(path.map(([x,y])=>new T.Vector3(s*x,y,profile(x,y))),true);
      add(new T.TubeGeometry(frame,48,wire,8,true),rim);
      lenses.push(grid(48,9,(u,t)=>{
        const p=frame.getPoint(u),x=width*.535*s*(1-t)+p.x*t,y=cy+(p.y-cy)*t;
        return [x,y,profile(x,y)-3.1*(1-t*t),0xffffff];
      }));
    }
    const low=path[0][1]+1;
    line(rim,wire,[[-11,low,-depth+1],[0,low+3.6,-depth-.5],[11,low,-depth+1]]);
    if(i===0)line(rim,1.27,[[-24,136,-107],[0,138,-108],[24,136,-107]]);
  }
  for(const s of [-1,1]){
    if(i!==4)armature(i,s,spec,add,oval,grid);
    pads(i,s,spec,oval,line);
  }
}
