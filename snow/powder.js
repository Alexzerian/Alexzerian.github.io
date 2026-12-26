import * as T from 'three';

const {abs,min,max,ceil,floor,random}=Math;
const {lerp,clamp}=T.MathUtils;
const V=T.Vector3;
const waist=[.124,.120,.126,.125];

// Share strips between the riders. Full chunks stop uploading and are
// frustum culled as a unit. Reuse the oldest chunk on very long runs.
function trailPool(scene,small){
  // Snow displaced to both banks, a sharp shadow under each lip and a
  // slightly compacted bed between them. Distances in board half-widths.
  const section=[0,.72,.92,1,1.19,1.45,1.85];
  const height=[0,0,0,.008,.037,.019,0];
  const opacity=[.135,.27,.59,.6,.83,.35,0];
  const color=[0x809ec4,0x6e90b6,0x486789,0x819abb,0xffffff,0xddeafa,0xc6ddf8].map(c=>new T.Color(c));
  const half=section.length-1,cols=half*2+1,rows=256,limit=small?42:104;
  const chunks=[];
  const material=new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,vertexColors:true,side:T.DoubleSide,forceSinglePass:true,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
  });
  function chunk(){
    const g=new T.BufferGeometry(),points=rows*cols;
    const xyz=new T.BufferAttribute(new Float32Array(points*3),3);
    const rgba=new T.BufferAttribute(new Uint8Array(points*4),4,true);
    const index=new T.BufferAttribute(new Uint16Array(rows*(cols-1)*6),1);
    g.setAttribute('position',xyz.setUsage(T.DynamicDrawUsage));
    g.setAttribute('color',rgba.setUsage(T.DynamicDrawUsage));
    g.setIndex(index.setUsage(T.DynamicDrawUsage));
    g.boundingSphere=new T.Sphere();
    const mesh=new T.Mesh(g,material);
    mesh.name='Carved banks';mesh.visible=false;mesh.renderOrder=1;
    scene.add(mesh);
    return {g,xyz,rgba,index,mesh};
  }
  let part=null,cursor=0;
  function clear(){
    for(const c of chunks){
      c.drawn=0;c.mesh.visible=false;
      c.g.setDrawRange(0,0);
    }
    cursor=0;part=null;
  }
  function start(p){
    part=chunks[cursor]??=chunk();
    cursor=(cursor+1)%limit;
    part.used=part.drawn=part.sent=part.sentIndices=0;
    part.g.setDrawRange(0,0);
    for(const attr of [part.xyz,part.rgba,part.index])attr.clearUpdateRanges();
    part.g.boundingSphere.set(p,.5);
    part.mesh.visible=false;
  }
  function upload(){
    if(!part||part.sent===part.used)return;
    const {g,mesh,xyz,rgba,index,used,drawn,sent,sentIndices}=part;
    for(const attr of [xyz,rgba]){
      attr.addUpdateRange(sent*cols*attr.itemSize,(used-sent)*cols*attr.itemSize);
      attr.needsUpdate=true;
    }
    if(drawn>sentIndices){
      index.addUpdateRange(sentIndices,drawn-sentIndices);
      index.needsUpdate=true;
      g.setDrawRange(0,drawn);mesh.visible=true;
    }
    part.sent=used;part.sentIndices=drawn;
  }
  function row(lane,p,right,width,pressure,bias,ground){
    // A sideways scrub widens the bed while the ridges stay narrow.
    const lip=min(.144,width);
    const span=width+lip*(section[half]-1);
    let left=p.y-right.y*span,outer=p.y+right.y*span;
    if(ground){
      left=ground(p.x-right.x*span,p.z-right.z*span,p.y);
      outer=ground(p.x+right.x*span,p.z+right.z*span,p.y);
      // At a gap or an overpass, never bridge onto another layer.
      if(!Number.isFinite(left+outer)||max(abs(left-p.y),abs(outer-p.y))>.43){
        lane.part=null;return;
      }
    }
    if(!part||part.used>=rows-1){
      upload();start(p);
    }
    const {xyz,rgba,index,g}=part;
    // A rider's previous row may be in a completed chunk. Copy that one
    // row to join the strips without a seam, never the entire history.
    if(lane.part&&lane.part!==part){
      const from=lane.first,to=part.used++*cols;
      for(let j=0;j<cols;j++){
        xyz.copyAt(to+j,lane.part.xyz,from+j);
        rgba.copyAt(to+j,lane.part.rgba,from+j);
      }
      lane.first=to;
    }
    const first=part.used++*cols,bank=lane.rival?.74:1;
    const bounds=g.boundingSphere;
    bounds.radius=max(bounds.radius,bounds.center.distanceTo(p)+.85);
    for(let j=0;j<cols;j++){
      const n=abs(j-half),s=j<half?-1:1;
      const load=clamp(.64+.38*pressure-.5*bias*s,.38,1.5);
      const crumbled=1+(n>3?(random()-.5)*.19:0);
      const u=section[n]*crumbled;
      const w=n?s*(width+lip*(u-1)):0;
      const surface=lerp(p.y,s<0?left:outer,abs(w)/span);
      const bankHeight=height[n]*load*crumbled;
      xyz.setXYZ(first+j,p.x+right.x*w,surface+.007+bankHeight,p.z+right.z*w);
      const tint=color[n];
      rgba.setXYZW(first+j,tint.r,tint.g,tint.b,min(.95,opacity[n]*bank*(.55+.58*load)*crumbled));
      if(lane.part&&j){
        const a=lane.first+j,b=first+j,k=part.drawn;
        const ix=index.array;
        ix[k]=a-1;ix[k+1]=a;ix[k+2]=b;
        ix[k+3]=b;ix[k+4]=b-1;ix[k+5]=a-1;
        part.drawn+=6;
      }
    }
    lane.part=part;lane.first=first;
  }
  function finish(center){
    upload();
    const horizon=small?85:155;
    for(const c of chunks){
      const b=c.g.boundingSphere;
      c.mesh.visible=c.drawn>0&&center.distanceToSquared(b.center)<(horizon+b.radius)**2;
    }
  }
  return {row,clear,finish};
}

// Snow crystals, small chunks and soft mist use a single instanced draw.
// Integrate their ballistic paths in the vertex shader, uploading only
// new births. A lighter cloud lingers behind the faster, denser grains.
function sprayPool(scene,small){
  const capacity=small?448:960;
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0
  ],3));
  g.setIndex([0,1,2,0,2,3]);
  function attribute(name){
    const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    g.setAttribute(name,attr.setUsage(T.DynamicDrawUsage));return attr;
  }
  const origin=attribute('origin'),motion=attribute('motion'),shape=attribute('shape');
  const clock={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      uniform float clock;
      attribute vec4 origin,motion,shape;
      varying vec2 snowUV;
      varying vec4 tint;
      varying float mist;
      void main(){
        float age=clock-origin.w;
        if(age>=motion.w||age<0.){
          gl_Position=vec4(2.,2.,2.,1.);return;
        }
        float t=age/motion.w;
        mist=step(.09,shape.x);
        vec3 p=origin.xyz+motion.xyz*age*(1.-mix(.23,.59,mist)*t);
        p.y-=age*age*mix(5.4,1.62,mist);
        vec4 eye=viewMatrix*vec4(p,1.);
        float spin=shape.w+t*mix(4.,.83,mist);
        float c=cos(spin),s=sin(spin);
        vec2 pos=position.xy;
        pos.y*=mix(.68,1.,mist);
        eye.xy+=mat2(c,s,-s,c)*pos*(shape.x+t*shape.y);
        gl_Position=projectionMatrix*eye;
        snowUV=position.xy*2.;
        float fade=(1.-t*t)*(1.-t)*smoothstep(.54,1.85,-eye.z);
        vec3 shade=mix(vec3(.31,.51,.78),vec3(1.),clamp(.48+.55*sin(shape.w)+.48*pos.y,0.,1.));
        tint=vec4(shade,shape.z*fade);
      }`,
    fragmentShader:`
      varying vec2 snowUV;
      varying vec4 tint;
      varying float mist;
      void main(){
        vec2 v=snowUV;
        float r=dot(v,v);
        float dust=1.-r;
        if(mist>.5){
          // Irregular, overlapping lobes keep the cloud soft even
          // when a landing briefly fills the foreground.
          dust+=.18*sin(v.x*7.+v.y*4.)*sin(v.y*9.-v.x*2.);
          dust=clamp(dust,0.,1.);
          dust*=dust*(1.-smoothstep(.68,1.,r));
        }else{
          dust=1.-smoothstep(.18,.9,r+.26*abs(v.x*v.y));
        }
        gl_FragColor=vec4(tint.rgb,tint.a*dust);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(g,material);
  mesh.name='Powder spray';mesh.renderOrder=2;mesh.visible=false;
  g.boundingSphere=new T.Sphere(new V(),54);
  scene.add(mesh);
  let next=0,born=0,last=0;
  function add(p,v,birth,force,weight){
    const choice=random(),dust=choice<.38,chunk=choice>.77;
    const size=dust?.165+.23*random():chunk?.029+.047*random():.009+.021*random();
    const life=(dust?.46:chunk?.28:.2)+random()*.23;
    origin.setXYZW(next,p.x,p.y,p.z,birth);
    motion.setXYZW(next,v.x,v.y,v.z,life);
    shape.setXYZW(next,size,dust?.85+force*1.45:0,(dust?.42+.34*force:.96)*weight,random()*6.283);
    next=(next+1)%capacity;born++;last=max(last,birth+life);
  }
  function upload(center){
    mesh.visible=clock.value<last;
    g.boundingSphere.center.copy(center);
    if(!born)return;
    g.instanceCount=min(capacity,g.instanceCount+born);
    const count=min(capacity,born),begin=(next+capacity-count)%capacity,first=min(capacity-begin,count);
    for(const attr of [origin,motion,shape]){
      attr.addUpdateRange(4*begin,4*first);
      if(count>first)attr.addUpdateRange(0,4*(count-first));
      attr.needsUpdate=true;
    }
    born=0;
  }
  function clear(){
    next=born=last=clock.value=g.instanceCount=0;
    for(const attr of [origin,motion,shape])attr.clearUpdateRanges();
    mesh.visible=false;
  }
  return {clock,add,upload,clear};
}

// A tiled volume in world space. Only the bounds follow the board.
// Snow drifts past the lens instead of sticking to it during turns.
function snowfall(scene,small){
  const count=small?240:760;
  const g=new T.BufferGeometry(),xyz=new Float32Array(count*3);
  for(let i=0;i<xyz.length;i++)xyz[i]=random()*39;
  g.setAttribute('position',new T.BufferAttribute(xyz,3));
  g.boundingSphere=new T.Sphere(new V(),30);
  const clock={value:0};
  const material=new T.ShaderMaterial({
    uniforms:{clock},depthWrite:false,transparent:true,toneMapped:false,
    vertexShader:`
      uniform float clock;
      varying float alpha;
      void main(){
        float seed=fract(position.x*.71+position.z*.29);
        vec3 drift=vec3(clock*.51+sin(.91*clock+position.z)*.42,
          -clock*(.55+.57*seed),clock*.24+.26*cos(.66*clock+position.y));
        vec3 cell=vec3(34.,18.,34.);
        vec3 p=mod(position+drift-modelMatrix[3].xyz,cell)-.5*cell;
        vec4 view=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp((14.+seed*11.)/max(.1,-view.z),1.,3.1);
        float edge=1.-smoothstep(.72,1.,length(p/(cell*.5)));
        alpha=(.28+.47*seed)*edge*smoothstep(1.8,6.,-view.z);
      }`,
    fragmentShader:`
      varying float alpha;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(.95,.98,1.,alpha*(1.-smoothstep(.08,1.,dot(uv,uv))));
        #include <colorspace_fragment>
      }`
  });
  const snow=new T.Points(g,material);
  snow.name='Drifting snowfall';snow.renderOrder=3;snow.visible=false;
  scene.add(snow);
  return (center,now)=>{
    snow.visible=!!center;
    if(center){snow.position.copy(center);clock.value=now}
  };
}

function path(rival){
  return {rival,previous:new V(),end:new V(),part:null,carry:0,moving:false};
}
function cut(lane){
  lane.part=null;lane.carry=0;lane.moving=false;
}
export function createPowder(scene,{small=false,reduced=false}={}){
  const tracks=trailPool(scene,small),spray=sprayPool(scene,small);
  const flakes=reduced?null:snowfall(scene,small);
  const player=path(false),pack=[];
  const center=new V(),p=new V(),back=new V(),right=new V(),up=new V(),travel=new V();
  const jet=new V(),velocity=new V(),sample=new V();
  function reset(){
    tracks.clear();spray.clear();flakes?.(null);
    cut(player);pack.forEach(cut);
  }
  reset();
  function mark(lane,dt,board,speed,turn,down,land=0,ground,brake=0){
    // Use the actual board pose. Spin and board-release animations can
    // move it independently of the rider's centre of mass.
    if(!down||speed<=1){cut(lane);return}
    if(lane.rival)board.updateWorldMatrix(true,false);
    p.setFromMatrixPosition(board.matrixWorld);
    const y=ground?ground(p.x,p.z,p.y):p.y;
    if(!Number.isFinite(y)||abs(y-p.y)>.36){cut(lane);return}
    p.y=y;
    back.setFromMatrixColumn(board.matrixWorld,2).normalize();
    right.set(back.z,0,-back.x).normalize();
    up.crossVectors(back,right);
    const pace=min(1,speed/21);
    const distance=p.distanceTo(lane.previous);
    const continuous=lane.moving&&distance<min(5,.46+1.65*speed*dt);
    const impact=lane.moving?0:clamp(land,0,1);
    const edge=min(1,abs(turn)+brake*.89);
    const pressure=min(1,edge+.47*land);
    const size=board.matrixWorld.getMaxScaleOnAxis()||1;
    const width=(waist[board.userData.model]||waist[0])*size;
    const contactWidth=width*(1+.07*edge)+.31*size*brake;
    // For a sideslip, the cut runs across the path of travel while the
    // crystals still fly off the raised, rotating edge of the board.
    const gap=lane.end.distanceTo(p);
    const step=lane.rival?.48:small?.35:.265;
    if(!continuous){
      cut(lane);
      tracks.row(lane,p,right,contactWidth,pressure,turn,ground);
      lane.end.copy(p);
    }else if(gap>=step){
      travel.subVectors(lane.end,p).normalize();
      travel.set(travel.z,0,-travel.x).normalize();
      // A hard stop can yaw the deck past 90 degrees. Keep left and
      // right consistent down the path so the strip never flips over.
      travel.lerp(right,.32*(1-brake)*max(0,travel.dot(right))).normalize();
      const segments=min(14,ceil(gap/(step*1.61)));
      for(let j=1;j<=segments;j++){
        sample.lerpVectors(lane.end,p,j/segments);
        if(j<segments&&ground){
          const h=ground(sample.x,sample.z,sample.y);
          if(!Number.isFinite(h)||abs(h-sample.y)>.35){lane.part=null;continue}
          sample.y=h;
        }
        tracks.row(lane,sample,travel,contactWidth,pressure,turn,ground);
      }
      lane.end.copy(p);
    }
    // Distance-based emission keeps a fast carve populated at low frame
    // rates. Interpolate birth times so the result is not a stack of fans.
    const multiplier=(lane.rival?.43:1)*(small?.58:1)*(reduced?.6:1);
    const strength=max(pressure,impact);
    lane.carry+=multiplier*(continuous?distance*(13+35*pressure)*pace:121*impact);
    const count=floor(lane.carry);
    lane.carry-=count;
    for(let i=0;i<count;i++){
      const t=(i+random())/count;
      const side=random()<.5-.4*turn*(1-impact)?1:-1;
      const kick=(.74+strength*5.63)*(.35+random())*pace;
      jet.copy(p);
      if(continuous)jet.lerp(lane.previous,1-t);
      jet.addScaledVector(right,side*width).addScaledVector(up,.025)
        .addScaledVector(back,size*lerp(.2+.36*random(),t*1.28-.64,max(brake,impact)));
      velocity.copy(right).multiplyScalar(side*kick)
        .addScaledVector(back,-speed*(.14+.33*random())*(1-brake))
        .addScaledVector(up,(.68+random()*(1.77+strength*5.4))*(.22+.78*pace));
      spray.add(jet,velocity,spray.clock.value-(continuous?dt*(1-t):0),strength,lane.rival?.74:1);
    }
    lane.previous.copy(p);lane.moving=true;
  }
  function update(dt,board,speed,turn,grounded,land=0,ground=null,brake=0,bots=null){
    if(!(dt>0))return;
    if(dt>.25)reset();
    const now=spray.clock.value+=dt;
    board.updateWorldMatrix(true,false);
    center.setFromMatrixPosition(board.matrixWorld);
    mark(player,dt,board,speed,turn,grounded,land,ground,brake);
    for(let i=0;i<max(pack.length,bots?.length||0);i++){
      const lane=pack[i]??=path(true);
      const b=bots?.[i];
      if(!b?.actor?.root.visible){cut(lane);continue}
      const s=b.run.state;
      mark(lane,dt,b.actor.board,s.speed,s.turn,s.grounded&&!s.grind&&!s.impact,s.land,ground,s.braking);
    }
    tracks.finish(center);spray.upload(center);flakes?.(center,now);
  }
  return {update,reset};
}
