import * as T from 'three';
import {reflectionPass} from './reflections.js?v=2';
import {createOcclusion} from './occlusion.js';

export function createVisibility(scene,viewer,limits,road,streetExtent,key,woman,alex,parked,mover) {
  const glass=scene.getObjectByName('Rain on windows');
  // The building spans x=-34..50 and the deepest point of its
  // doorway is z=-5.605. Free flight always stays in front of it.
  const facade=limits.min.x>-33 && limits.max.x<45 && limits.min.z>-3.2 && limits.max.y<16
    ? {left:-33,back:-5.67} : null;
  const asphalt=reflectionPass(road,.018,.081,facade);
  const panes=reflectionPass(glass,glass.userData.uvMargin,glass.userData.uvMargin);
  const occluded=createOcclusion(T,scene,limits);
  const main=new T.Frustum(), ground=new T.Frustum(), windows=new T.Frustum(), pass=new T.Frustum();
  const vp=new T.Matrix4(), clip=new T.Matrix4();
  const flipY=new T.Matrix4().makeScale(1,-1,1).setPosition(0,2*road.position.y,0);
  const flipZ=new T.Matrix4().makeScale(1,1,-1).setPosition(0,0,2*glass.position.z);
  const origin=key.position;
  const actors=new T.Box3();
  const hidden=[], entries=[];
  const track=(root,padding=0)=>{
    const box=new T.Box3().setFromObject(root).expandByScalar(padding);
    entries.push({root,box});
    return box;
  };
  const firstSeat=track(woman,.08),secondSeat=track(alex,.065);
  const parkedBox=track(parked,.08);
  const movingBox=track(mover,.12),localCar=movingBox.clone();
  track(scene.getObjectByName('Slatted bench'),.025);
  const shop=scene.getObjectByName('Ramen shop');
  for(const mesh of shop.children)track(mesh,.015);
  for(const mesh of scene.children)if(mesh.userData.solid)track(mesh,.03);

  woman.traverseVisible(mesh=>{
    if(!mesh.isSkinnedMesh || mesh.frustumCulled)return;
    const scale=mesh.getWorldScale(new T.Vector3());
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius+=.08/Math.min(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
    mesh.frustumCulled=true;
  });

  actors.union(firstSeat).union(secondSeat);
  const shadowZones=[];
  for(const caster of [firstSeat,secondSeat]){
    const high=origin.y-caster.max.y;
    if(high<=0){
      shadowZones.push(new T.Box3().setFromCenterAndSize(origin,new T.Vector3(2,2,2).multiplyScalar(key.distance)));
      break;
    }
    const step=(caster.max.y-Math.min(caster.min.y,-.22))/8;
    for(let i=0;i<8;i++){
      const top=caster.max.y-step*i, bottom=top-step;
      const scale=(origin.y-bottom)/high;
      const radius=Math.sqrt(Math.max(0,key.distance**2-(origin.y-top)**2));
      const box=caster.clone();
      for(const d of ['x','z']){
        const a=caster.min[d]-origin[d], b=caster.max[d]-origin[d];
        box.min[d]=origin[d]+Math.max(-radius,Math.min(a,a*scale));
        box.max[d]=origin[d]+Math.min(radius,Math.max(b,b*scale));
      }
      box.min.y=bottom;
      box.max.y=top;
      shadowZones.push(box.expandByScalar(.025));
    }
  }
  function reaches(frustum){
    if(!shadowZones.length)return true;
    for(const box of shadowZones)if(frustum.intersectsBox(box))return true;
    return false;
  }

  let first=true, refresh=true, roadVisible, glassVisible;
  let lastShadow=-Infinity, wasLit=false, wasClose=false;
  key.shadow.autoUpdate=false;
  function needed(box){
    return (main.intersectsBox(box)&&!occluded(viewer,box)) ||
      (roadVisible&&ground.intersectsBox(box)) || (glassVisible&&windows.intersectsBox(box));
  }
  const demand={};
  function update(direction,t){
    vp.multiplyMatrices(viewer.projectionMatrix,viewer.matrixWorldInverse);
    main.setFromProjectionMatrix(vp);
    const basis=viewer.matrixWorld.elements, projection=viewer.projectionMatrix.elements;
    const spread=Math.abs(basis[1]/projection[0])+Math.abs(basis[5]/projection[5]);
    roadVisible=road.visible=direction.y<=spread+.0001&&main.intersectsBox(streetExtent);
    glassVisible=glass.userData.inView(main,viewer);
    if(roadVisible){
      ground.setFromProjectionMatrix(clip.multiplyMatrices(vp,flipY));
      roadVisible=road.visible=asphalt.limit(main,clip,projection[8]);
    }
    if(glassVisible){
      windows.setFromProjectionMatrix(clip.multiplyMatrices(vp,flipZ));
      glassVisible=panes.limit(main,clip,projection[8]);
    }
    const moving=mover.parent.visible;
    if(moving){
      mover.parent.updateMatrix();
      movingBox.copy(localCar).applyMatrix4(mover.parent.matrix);
    }
    const lit=reaches(main)||(roadVisible&&reaches(ground))||(glassVisible&&reaches(windows));
    const close=actors.distanceToPoint(viewer.position)<2.25*projection[5];
    // At this texel size the smallest animated details move less than a
    // texel in 1/60 s. Avoid repeating an identical shadow on fast displays.
    const cadence=close?1/60:1/30;
    refresh=first||(lit&&(!wasLit||close!==wasClose||Math.abs(t-lastShadow)>=cadence-1e-6));
    wasLit=lit;
    wasClose=close;
    if(refresh)lastShadow=t;
    key.shadow.needsUpdate=refresh;
    demand.woman=refresh||needed(firstSeat);
    demand.alex=refresh||needed(secondSeat);
    demand.parked=first||needed(parkedBox);
    demand.mover=moving&&needed(movingBox);
    return demand;
  }

  function capture(renderer){
    glass.material.uniforms.street.value=0;
    if(refresh)renderer.shadowMap.needsUpdate=true;
    if(roadVisible)asphalt.draw(renderer,scene,viewer);
    if(glassVisible)panes.draw(renderer,scene,viewer);
  }

  function restore(){
    for(const root of hidden)root.visible=true;
    hidden.length=0;
  }
  scene.onBeforeRender=(renderer,world,camera)=>{
    restore();
    const direct=camera===viewer;
    if(direct)capture(renderer);
    if(!direct){
      if(camera===road.camera)asphalt.frame(camera);
      if(camera===glass.camera)panes.frame(camera);
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      pass.setFromProjectionMatrix(clip);
    }
    if(first&&renderer.shadowMap.needsUpdate)return;
    const frustum=direct?main:pass;
    for(const {root,box} of entries){
      if(!root.visible || (root===mover&&!mover.parent.visible))continue;
      if(renderer.shadowMap.needsUpdate&&box.distanceToPoint(origin)<=key.distance)continue;
      if(!frustum.intersectsBox(box)||occluded(camera,box)){
        root.visible=false;
        hidden.push(root);
      }
    }
  };
  scene.onAfterRender=(renderer,world,camera)=>{
    restore();
    if(camera===viewer)first=false;
  };
  return {update,restore};
}
