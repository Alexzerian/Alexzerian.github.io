import * as T from 'three';

// The booth and the race have different lights and fog. Share the idle
// budget within each lighting setup, including across late rider loads.
const tasks=new WeakMap();

export function prepareMaterials(renderer,scene,camera,screen,roots,upload=false){
  if(!renderer.extensions.has('KHR_parallel_shader_compile'))return;
  let task=tasks.get(scene);
  if(!task){
    task={queue:[],textures:[],uploaded:new WeakSet(),prepared:new WeakSet()};
    tasks.set(scene,task);
  }
  const {queue,textures,uploaded,prepared}=task;
  const idle=!queue.length&&!textures.length;
  function include(object){
    if(!(object.isMesh||object.isPoints))return;
    const material=object.material;
    if(prepared.has(material))return;
    prepared.add(material);
    queue.push(object);
    // The opening pan sees the riders' atlases together. Stage their
    // transfers individually while the title is up, reusing shared maps.
    if(upload)for(const tex of [material.map,material.normalMap,material.roughnessMap,material.alphaMap]){
      if(!tex?.image||tex.isRenderTargetTexture||uploaded.has(tex))continue;
      textures.push(tex);uploaded.add(tex);
    }
  }
  // Actors may be hidden in their booth until the current room changes.
  for(const root of roots)if(root)root.traverse(include);

  function schedule(){
    if(!queue.length&&!textures.length)return;
    if(window.requestIdleCallback)requestIdleCallback(link,{timeout:80});
    else setTimeout(link,16);
  }
  function link(){
    if(renderer.getContext().isContextLost())return;
    if(!queue.length){
      renderer.initTexture(textures.shift());
      schedule();return;
    }
    // Traversal only. Keep the scene hierarchy, rig transforms and
    // visibility intact. Let Three share identical shader programs.
    const batch=new T.Group();
    batch.children=queue.splice(0,7);
    const target=renderer.getRenderTarget();
    try{
      // Match finish.js's linear color pass using the existing monitor
      // target. compileAsync issues no draws and never presents a frame.
      if(renderer.extensions.has('EXT_color_buffer_float'))renderer.setRenderTarget(screen);
      renderer.compileAsync(batch,camera,scene).catch(err=>console.warn('Material warmup skipped',err));
    }finally{
      renderer.setRenderTarget(target);
    }
    schedule();
  }
  if(idle)schedule();
}
