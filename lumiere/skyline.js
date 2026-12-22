import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

const PI=Math.PI, TAU=2*PI;
const V=T.Vector3;
const box=(w,h,d,r)=>new RoundedBoxGeometry(w,h,d,2,r);
const drum=(r,h)=>new T.CylinderGeometry(r,r,h,48).rotateX(PI/2);
const hoop=(r,t)=>new T.TorusGeometry(r,t,8,72);

// All four wheels share these local-space parts. +Z faces out, the axle
// runs through the origin and the tyre rests at the old contact height.
function wheel(M, envMap) {
  const group=new T.Group();
  const bins=new Map();
  function put(m,geo) {
    if (!bins.has(m)) bins.set(m,[]);
    bins.get(m).push(geo.index?geo.toNonIndexed():geo);
  }
  const bead=new T.MeshStandardMaterial({color:0x93939b,metalness:.87,roughness:.25,envMap});
  const sidewall=new T.MeshStandardMaterial({color:0x151519,metalness:.05,roughness:.53,envMap});
  const inset=new T.MeshStandardMaterial({color:0x08090d,roughness:.72});
  const profile=[[.217,.079],[.229,.085],[.247,.086],[.275,.081],[.294,.071],
    [.307,.054],[.315,.03],[.317,.014],[.317,-.124],[.31,-.151],[.292,-.172],
    [.254,-.183],[.217,-.175],[.212,-.12],[.212,.067],[.217,.079]];
  const tyre = new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),80).rotateX(PI/2);
  sidewall.side=T.DoubleSide;
  put(sidewall,tyre);
  for (const [r,h] of [[.238,.085],[.248,.086],[.272,.082],[.28,.079]])
    put(M.tire,hoop(r,.0013).translate(0,0,h));
  for (const z of [-.112,-.074,-.036,.002])
    put(inset,hoop(.3155,.0027).translate(0,0,z));
  for(let j=0;j<78;j++) {
    const a=j*TAU/78;
    for (const d of [-1,1]) put(M.tire,new T.BoxGeometry(.007,.0028,.065)
      .rotateY(d*.43).translate(0,.314,d*.068-.047).rotateZ(a));
  }
  put(M.rim,new T.CylinderGeometry(.219,.218,.172,72,1,true).rotateX(PI/2).translate(0,0,-.014));
  put(M.rim,hoop(.219,.008).translate(0,0,.079));
  put(bead,hoop(.223,.0017).translate(0,0,.083));
  put(M.rim,hoop(.206,.003).translate(0,0,.075));
  put(M.brake,drum(.165,.019).translate(0,0,.017));
  put(M.rim,drum(.053,.048).translate(0,0,.043));
  put(bead,drum(.026,.008).translate(0,0,.069));
  put(bead,drum(.019,.006).translate(0,0,.074));
  for (let j=0;j<10;j++) {
    const a=TAU*j/10;
    // Concave forged spokes taper where they meet the rim.
    const spoke=box(.030,.183,.025,.005), pos=spoke.attributes.position;
    for(let i=0;i<pos.count;i++) {
      const y=pos.getY(i),t=y/.183+.5;
      pos.setXYZ(i,pos.getX(i)*(1.-.62*t)+.009*Math.sin(PI*t),y+.128,pos.getZ(i)+.049+.021*Math.sin(t*2.1));
    }
    spoke.computeVertexNormals();
    put(M.rim,spoke.rotateZ(a));
    if(j%2===0) {
      put(inset,drum(.009,.007).translate(0,.039,.066).rotateZ(a+PI/10));
      put(bead,new T.CylinderGeometry(.0057,.0057,.012,6).rotateX(PI/2).translate(0,.039,.069).rotateZ(a+PI/10));
    }
    for(let i=0;i<4;i++) put(inset,new T.CircleGeometry(.0033,7).translate(0,.128+.018*(i%2),.027).rotateZ(a+i*.145));
  }
  for(const [mat,parts] of bins) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.receiveShadow=mesh.castShadow=true;
    group.add(mesh);
  }
  return group;
}
export function fitSkyline(root,M,lit,envMap) {
  M.rim.color.setHex(0x2a2b32);
  M.rim.roughness=.253;
  M.rim.metalness=.68;
  M.rim.envMapIntensity=1.85;
  M.paint.clearcoatRoughness=.096;
  M.paint.roughness=.225;
  M.paint.metalness=.48;
  M.paint.envMapIntensity=1.16;
  M.paint.clearcoatNormalScale.setScalar(.24);
  if(!lit) {
    M.paint.color.setHex(0x0060db);
    M.paint.emissive.setHex(0x001238);
    M.paint.emissiveIntensity=.51;
    M.lens.emissiveIntensity=2.26;
    M.orange.emissiveIntensity=.83;
    M.glass.opacity=.81;
    M.glass.color.setHex(0x202d3d);
    M.glass.envMapIntensity=1.27;
    M.glass.emissiveIntensity=.3;
    M.interior.color.setHex(0x171824);
    // The shop windows and the darker awning reflect below the shoulder line.
    // Compute their elevation from the reflected ray, so the bands move
    // with the camera along the curved doors and quarter panels.
    M.paint.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float facing=smoothstep(.15,.72,abs(ray.z));
        float h=ray.y;
        float shop=smoothstep(-.27,-.125,h)*(1.-smoothstep(-.06,.047,h));
        float trim=exp(-abs(h-.063)*92.);
        float shade=smoothstep(.065,.115,h)*(1.-smoothstep(.20,.26,h));
        outgoingLight*=1.-.43*facing*shade;
        outgoingLight+=vec3(.024,.064,.117)*facing*(shop+.34*trim);
        #include <opaque_fragment>`);
    };
  }
  const rollers=[];
  root.traverse(o=>{
    if(!o.isMesh)return;
    if(o.material===M.rim||o.material===M.tire||o.material===M.brake||o.material===M.caliper)
      o.visible=false;
    if(!lit && o.parent.name==='jpnumberplate002') o.visible=false;
  });
  const template=wheel(M,envMap);
  for(const s of [-1,1]) {
    for(const x of [1.284,-1.3215]) {
      const mount=new T.Group(), disk=template.clone();
      disk.rotation.y=s<0?PI:0;
      mount.position.set(x,.3172,s*.789);
      mount.add(disk);
      root.add(mount);
      rollers.push(mount);
      const caliper=new T.Mesh(box(.054,.139,.046,.014),M.caliper);
      caliper.position.set(x-.133,.333,s*.814);
      root.add(caliper);
    }
    // Wiper blades, arms and pivots lie along the bottom of the screen.
    const arm = new T.Mesh(box(.019,.014,.38,.005),M.black);
    arm.position.set(.793,.885,s*.326);
    arm.rotation.y=s*.116;
    const blade=new T.Mesh(box(.026,.019,.49,.005),M.black);
    blade.position.set(.78,.901,s*.303);
    blade.rotation.y=s*.086;
    root.add(arm,blade);
    const marker = new T.Mesh(box(.058,.021,.009,.004),M.orange);
    marker.position.set(.806,.511,s*.855);
    root.add(marker);
  }
  for(let j=0;j<3;j++){
    const fin=new T.Mesh(box(.033,.012,.563,.004),M.rim);
    fin.position.set(2.177-j*.011,.574+j*.031,0);
    root.add(fin);
  }
  root.userData.rollers=rollers;
}
