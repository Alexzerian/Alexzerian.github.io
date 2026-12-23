export function createOcclusion(T,scene,limits){
  const walls=[], eye=new T.Vector3(), clip=new T.Matrix4();
  const corners=Array.from({length:6},()=>new T.Vector3());
  const box=new T.Box3(), normal=new T.Vector3(), edge=new T.Vector3();
  const shop=scene?.getObjectByName('Ramen shop');
  const district=scene?.getObjectByName('Far buildings');
  const region=limits?.clone();
  if(region && shop)region.union(box.setFromObject(shop));

  function collect(mesh){
    const {geometry,material}=mesh;
    if(!material.depthWrite || material.transparent || material.alphaTest)return;
    const {position}=geometry.attributes, index=geometry.index;
    mesh.updateWorldMatrix(true,false);
    for(let i=0;i+5<(index?.count??position.count);i+=6){
      for(let j=0;j<6;j++)corners[j].fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(mesh.matrixWorld);
      const {min,max}=box.setFromPoints(corners);
      if(max.y-min.y<3 || (region && !region.intersectsBox(box)))continue;
      const side=min.x===max.x;
      const u=side?'z':'x', d=side?'x':'z';
      if(min[d]!==max[d] || max[u]-min[u]<.6)continue;
      const [a,b,c,e,f,g]=corners;
      if(!(a.equals(e)&&c.equals(f)&&a[u]===g[u]&&a.y===b.y&&b[u]===c[u]&&c.y===g.y) &&
         !(b.equals(e)&&c.equals(g)&&a[u]===b[u]&&a.y===c.y&&b.y===f.y&&c[u]===f[u]))continue;
      normal.subVectors(b,a).cross(edge.subVectors(c,a));
      const facing=material.side===T.DoubleSide?0:Math.sign(normal[d])*(material.side===T.BackSide?-1:1);
      walls.push({mesh,side,d,u,facing,plane:min[d],left:min[u]+.03,right:max[u]-.03,low:min.y+.03,high:max.y-.03});
    }
  }
  if(district)collect(district);
  if(shop)for(const mesh of shop.children){
    if(mesh.material?.customProgramCacheKey()==='weathered-brick')collect(mesh);
  }

  function insideDepth(camera,side,plane,left,right,low,high){
    const m=clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
    const u=side?8:0, d=side?0:8;
    for(let sign=-1;sign<=1;sign+=2){
      const a=m[u+3]+sign*m[u+2], b=m[7]+sign*m[6];
      const c=(m[d+3]+sign*m[d+2])*plane+m[15]+sign*m[14];
      if(!(c+a*(a>0?left:right)+b*(b>0?low:high)>.0001))return false;
    }
    return true;
  }

  return function occluded(camera,target){
    if(!camera.isPerspectiveCamera || target.isEmpty())return false;
    eye.setFromMatrixPosition(camera.matrixWorld);
    const {min,max}=target;
    for(let i=0;i<walls.length;i++){
      const {mesh,side,d,u,facing,plane,left,right,low,high}=walls[i];
      const depth=eye[d], delta=plane-depth;
      if(facing*delta>0 || Math.abs(delta)<.08)continue;
      if(delta>0 ? min[d]<plane+.08 : max[d]>plane-.08)continue;
      const t0=delta/(min[d]-depth), t1=delta/(max[d]-depth);
      const x=eye[u], y=eye.y, a=min[u]-x, b=max[u]-x;
      const l=x+Math.min(t0*a,t1*a), r=x+Math.max(t0*b,t1*b);
      if(l<=left || r>=right)continue;
      const bottom=y+Math.min(t0*(min.y-y),t1*(min.y-y));
      const top=y+Math.max(t0*(max.y-y),t1*(max.y-y));
      if(bottom<=low || top>=high || !mesh.visible || !mesh.parent?.visible || !mesh.material.visible || !mesh.layers.test(camera.layers))continue;
      if(insideDepth(camera,side,plane,l,r,bottom,top))return true;
    }
    return false;
  };
}
