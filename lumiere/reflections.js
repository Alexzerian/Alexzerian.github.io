import * as T from 'three';

export function reflectionPass(mirror,radiusX,radiusY,facade){
  const target=mirror.getRenderTarget();
  const draw=mirror.onBeforeRender.bind(mirror);
  mirror.onBeforeRender=()=>{};
  target.resolveDepthBuffer=false;
  const points=mirror.geometry.getAttribute('position');
  const quads=[];
  mirror.updateWorldMatrix(true,false);
  for(let i=0;i<points.count;i+=4){
    quads.push([0,1,3,2].map(j=>new T.Vector3().fromBufferAttribute(points,i+j).applyMatrix4(mirror.matrixWorld)));
  }
  // Suppress the patch of reflected street that lies inside the solid
  // building. Retain the open strip beyond the west end of the facade.
  // This is a bound for the capture only, never a cut in the visible mesh.
  if(facade && quads.length===1){
    const box=new T.Box3().setFromPoints(quads.pop()), {min,max}=box;
    const V=T.Vector3;
    function section(l,r,back){
      quads.push([new V(l,min.y,back),new V(r,min.y,back),
        new V(r,max.y,max.z),new V(l,max.y,max.z)]);
    }
    section(min.x,facade.left,min.z);
    section(facade.left,max.x,facade.back);
  }
  const scratch=()=>Array.from({length:12},()=>new T.Vector3());
  let src=scratch(), dst=scratch();
  const uv=new T.Vector4(), crop=new T.Matrix4();
  function limit(view,reflected,offset){
    let left=1,right=0,bottom=1,top=0;
    for(const quad of quads){
      for(let j=0;j<4;j++)src[j].copy(quad[j]);
      let n=4;
      for(const plane of view.planes){
        let count=0, a=src[n-1], da=plane.distanceToPoint(a);
        for(let j=0;j<n;j++){
          const b=src[j],db=plane.distanceToPoint(b);
          if((da>=0)!==(db>=0))dst[count++].lerpVectors(a,b,da/(da-db));
          if(db>=0)dst[count++].copy(b);
          a=b;
          da=db;
        }
        const swap=src;src=dst;dst=swap;
        n=count;
        if(!n)break;
      }
      for(let j=0;j<n;j++){
        const p=src[j];
        uv.set(p.x,p.y,p.z,1).applyMatrix4(reflected);
        if(uv.w<=.001){
          left=bottom=0;
          right=top=1;
          break;
        }
        const u=T.MathUtils.clamp(.5-.5*uv.x/uv.w-offset,0,1);
        const v=T.MathUtils.clamp(.5+.5*uv.y/uv.w,0,1);
        left=Math.min(left,u);right=Math.max(right,u);
        bottom=Math.min(bottom,v);top=Math.max(top,v);
      }
    }
    if(right<left)return false;
    const {width:w,height:h}=target;
    const x=Math.max(0,Math.floor((left-radiusX)*w)-2);
    const y=Math.max(0,Math.floor((bottom-radiusY)*h)-2);
    const x1=Math.min(w,Math.ceil((right+radiusX)*w)+2);
    const y1=Math.min(h,Math.ceil((top+radiusY)*h)+2);
    target.scissor.set(x,y,x1-x,y1-y);
    // Keep the exact texel addressing of the full mirror, but give the
    // virtual camera only the portion that can reach the screen. A scissor
    // alone leaves the vertex work for off-screen heads and clothing.
    target.viewport.copy(target.scissor);
    target.scissorTest=x>0||y>0||x1<w||y1<h;
    crop.set(w/(x1-x),0,0,(w-x1-x)/(x1-x),
      0,h/(y1-y),0,(h-y1-y)/(y1-y),
      0,0,1,0,
      0,0,0,1);
    return true;
  }
  function frame(camera){
    // Reflector has already saved the full projection in the glass texture
    // matrix. The camera itself is rebuilt on every capture.
    camera.projectionMatrix.premultiply(crop);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  return {draw,limit,frame};
}
