// Called on the game worker. The frame is latched by the runtime only until
// the ssxFrame callback returns, so upload synchronously from that heap view.
const blit=`
struct Vertex { @builtin(position) position: vec4f, @location(0) uv: vec2f };
@vertex fn screen(@builtin(vertex_index) i: u32) -> Vertex {
  let uv = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Vertex(vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.0, 1.0), uv);
}
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var filtering: sampler;
@fragment fn display(v: Vertex) -> @location(0) vec4f {
  // The PS2 alpha channel is game state, never window transparency.
  return vec4f(textureSample(image, filtering, v.uv).rgb, 1.0);
}`;

// CT32 and CT24 share the same page layout. Decode directly into a texture
// for the presentation pass, with no intervening readback or CPU pixel loop.
const scanout=`
@group(0) @binding(0) var<storage,read> frame: array<u32>;
@group(0) @binding(1) var output: texture_storage_2d<rgba8unorm,write>;
fn rgb(p:u32)->vec3i {
  return vec3i(vec3u(p,p>>8u,p>>16u)&vec3u(255u));
}
@compute @workgroup_size(8,8)
fn decode(@builtin(global_invocation_id) id:vec3u) {
  let x=id.x;
  let y=id.y;
  if(x>=frame[0]||y>=frame[1]){return;}
  let page=(y>>5u)*frame[2]+(x>>6u);
  let index=(page<<11u)|(x&1u)|((y&1u)<<1u)|((x&6u)<<1u)|((y&6u)<<3u)|
    ((x&8u)<<3u)|((y&8u)<<4u)|((x&16u)<<4u)|((y&16u)<<5u)|((x&32u)<<5u);
  let flags=frame[3];
  let p=frame[frame[6]+index];
  var color=rgb(p);
  if((flags&1u)!=0u){
    let alpha=select(p>>24u,255u,(flags&2u)!=0u);
    let factor=i32(select(min(255u,alpha*2u),frame[4],(flags&8u)!=0u));
    var dest=frame[5];
    if((flags&16u)==0u){dest=frame[frame[7]+index];}
    // Only circuit one's alpha determines the source weight. Final alpha
    // is opaque. Keep the division signed for negative differences.
    let base=rgb(dest);
    color=base+((color-base)*factor)/vec3i(255);
  }
  textureStore(output,vec2i(id.xy),vec4f(vec3f(color)/255.0,1.0));
}`;

export async function createPresentation(canvas,onFailure,{verify=false}={}){
  const adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  if(!adapter||adapter.info?.isFallbackAdapter||adapter.isFallbackAdapter)
    throw Error('Hardware WebGPU unavailable');
  const {vendor='',architecture='',description=''}=adapter.info||{};
  const device=await adapter.requestDevice({label:'SSX Tricky display'});
  const context=canvas.getContext('webgpu');
  let texture,bindings,staging,closed=false,raw,planes;
  const close=()=>{
    if(closed)return;
    closed=true;
    texture?.destroy();raw?.destroy();
    context?.unconfigure();
    device.destroy();
  };
  const fail=why=>{if(!closed){close();onFailure(why)}};
  try{
    if(!context)throw Error('WebGPU canvas unavailable');
    const format=navigator.gpu.getPreferredCanvasFormat();
    const shader=device.createShaderModule({code:blit});
    const pipeline=await device.createRenderPipelineAsync({
      label:'Opaque PS2 display',layout:'auto',
      vertex:{module:shader,entryPoint:'screen'},
      fragment:{module:shader,entryPoint:'display',targets:[{format}]}
    });
    const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'});
    const compute=await device.createComputePipelineAsync({
      label:'GS display circuits',layout:'auto',
      compute:{module:device.createShaderModule({code:scanout}),entryPoint:'decode'}
    });
    context.configure({device,format,alphaMode:'opaque',colorSpace:'srgb'});
    device.lost.then(info=>fail('Device lost: '+info.reason));
    device.addEventListener('uncapturederror',e=>fail(e.error.message));
    function prepare(w,h,width,height){
      if(closed)throw Error('Display closed');
      if(!texture||texture.width!==w||texture.height!==h){
        texture?.destroy();
        texture=device.createTexture({label:'PS2 framebuffer',size:[w,h],format:'rgba8unorm',
          usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.STORAGE_BINDING|
            (verify?GPUTextureUsage.COPY_SRC:0)});
        planes=null;
        bindings=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
          {binding:0,resource:texture.createView()},{binding:1,resource:sampler}
        ]});
      }
      const limit=device.limits.maxTextureDimension2D;
      width=Math.min(limit,width||w);height=Math.min(limit,height||h);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
    }
    function transfer(pixels,upload){
      if(!staging){
        try{upload(pixels)}
        catch(error){
          // Some browsers reject ArrayBufferViews backed by shared Wasm memory.
          if(!(error instanceof TypeError))throw error;
          staging=new Uint8Array(pixels.length);
        }
      }
      if(staging){
        if(staging.length!==pixels.length)staging=new Uint8Array(pixels.length);
        staging.set(pixels);upload(staging);
      }
    }
    function display(encoder){
      const pass=encoder.beginRenderPass({colorAttachments:[{
        view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',
        clearValue:[0,0,0,1]
      }]});
      pass.setPipeline(pipeline);pass.setBindGroup(0,bindings);pass.draw(3);pass.end();
      device.queue.submit([encoder.finish()]);
      return staging?'staged':'direct';
    }
    function draw(heap,offset,w,h,width,height){
      prepare(w,h,width,height);
      transfer(heap.subarray(offset,offset+w*h*4),
        data=>device.queue.writeTexture({texture},data,{bytesPerRow:w*4},[w,h]));
      return display(device.createCommandEncoder());
    }
    function scan(heap,offset,n,width,height){
      if(n<64||offset%4||n%4||n>heap.byteLength-offset)throw Error('Malformed GS display buffer');
      const [w,h,stride,flags,,,base,second]=new Uint32Array(heap.buffer,heap.byteOffset+offset,8);
      const last=((Math.ceil(h/32)-1)*stride+Math.ceil(w/64))*2048;
      if(!w||!h||w>2048||h>2048||stride<Math.ceil(w/64)||base<16||base+last>n/4||
        ((flags&17)===1&&(second<16||second+last>n/4)))throw Error('Invalid GS display pages');
      prepare(w,h,width,height);
      if(!raw||raw.size<n){
        raw?.destroy();
        raw=device.createBuffer({label:'PS2 GS pages',size:n,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
        planes=null;
      }
      if(!planes)planes=device.createBindGroup({layout:compute.getBindGroupLayout(0),entries:[
        {binding:0,resource:{buffer:raw}},{binding:1,resource:texture.createView()}
      ]});
      transfer(heap.subarray(offset,offset+n),data=>device.queue.writeBuffer(raw,0,data));
      const encoder=device.createCommandEncoder();
      const pass=encoder.beginComputePass();
      pass.setPipeline(compute);pass.setBindGroup(0,planes);
      pass.dispatchWorkgroups(Math.ceil(w/8),Math.ceil(h/8));pass.end();
      return display(encoder);
    }
    return {device,info:{vendor,architecture,description},draw,scan,close,
      testTexture:verify?()=>texture:undefined};
  }catch(e){close();throw e}
}
