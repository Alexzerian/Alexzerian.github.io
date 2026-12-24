import * as T from 'three';

function spoilerPad(outline,height) {
  const shape=new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z)));
  const pad=new T.ExtrudeGeometry(shape,{depth:10,bevelThickness:.8,bevelSize:.9,bevelSegments:2});
  const p=pad.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=-p.getY(i);
    p.setXYZ(i,x,height(x,z)+p.getZ(i)-10,z);
  }
  pad.computeVertexNormals();
  return pad;
}

function stoneGuard(direction,stations) {
  const rings=stations.map(([x,y,z,depth,lip,rise])=>[
    [-2,-depth],[-2,-3],[-lip,rise-3],[-lip,rise+1],[-lip+1.5,rise+2.5],
    [1.8,3],[4,.8],[4,1-depth],[3,-depth]
  ].map(([u,v])=>[x+direction*u,y,z+v]));
  const n=rings[0].length,faces=[];
  for(let i=1;i<rings.length;i++){
    for(let j=0;j<n;j++){
      const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n;
      faces.push(a,b,b+n,a,b+n,a+n);
    }
  }
  for(const i of [0,rings.length-1]){
    const loop=rings[i].map(([x,,z])=>new T.Vector2(direction*x,z));
    const cap=T.ShapeUtils.triangulateShape(loop,[]).flat().map(j=>i*n+j);
    faces.push(...(i?cap.reverse():cap));
  }
  const shell=new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(rings.flat(2),3));
  shell.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(n*rings.length*2),2));
  shell.setIndex(direction>0?faces:faces.reverse());
  const guard=shell.toNonIndexed();
  guard.computeVertexNormals();
  return guard;
}

export function fitTrim(put,rubber,gunmetal) {
  function pair(material,geometry) {
    const right=geometry.scale(.001,.001,.001);
    const left=right.clone().scale(1,1,-1);
    if(left.index)left.index.array.reverse();
    else left.setIndex(Array.from({length:left.attributes.position.count},(_,i)=>left.attributes.position.count-1-i));
    put(material,right,0,0,0);
    put(material,left,0,0,0);
  }

  const inner=[[-2071,543],[-2069,561],[-2065,566],[-2053,572],[-2021,576],[-1987,573],
    [-1970,566],[-1962,555],[-1959,544],[-1964,526],[-1974,517],[-1986,510],
    [-2025,511],[-2054,515],[-2067,525]];
  const outer=[[-2066,651],[-2064,660],[-2057,665],[-1931,672.8],[-1808,680.6],
    [-1802,680],[-1798,676],[-1797.5,667],[-1801,663],[-1814,660],[-1939,652],
    [-2059,645],[-2064,646]];
  pair(rubber,spoilerPad(inner,(x,z)=>908.9+.016*(x+2060)-.045*(z-530)));
  pair(rubber,spoilerPad(outer,()=>906.1));

  const front=[
    [897.5,185,787.6,8,7,1.8],[897.5,191,795.5,15,12,3.1],[897.5,214,826.2,35,12,3.1],
    [897.5,241.7,833.1,42,12,3.1],[897.5,274.8,833.1,42,12,3.1],
    [915.1,343.2,841.4,37,10,2.6],[919.9,360,843.3,31,9,2.3],[921.3,364,843.8,26,6,1.6]
  ];
  const rear=[
    [-931.5,185,788.9,8,6,2.1],[-931.5,191,796.9,15,9,3.2],[-931.5,214.1,827.6,39,9,3.2],
    [-931.5,243.6,834.5,45,9,3.2],[-931.5,270,834.5,45,9,3.2],[-931.5,274.8,834.5,40,6,2.1]
  ];
  const bumper=[
    [-1707.6,275,780.5,16,19,8.9],[-1707,278.1,781.5,19,23,10.8],
    [-1705,288,785.5,19,18,6.5],[-1701,309,793.9,20,14,1.7],[-1692.3,353.2,811.6,26,14,1.7],
    [-1687.3,375,819.3,29,14,1.9],[-1681,396.5,827,29,13,1.9],
    [-1677,408,831.2,25,11,1.6],[-1675.6,412,832.6,21,7,1.1]
  ];
  pair(rubber,stoneGuard(1,front));
  pair(rubber,stoneGuard(-1,rear));
  pair(rubber,stoneGuard(1,bumper));

  const joint=new T.Shape([[185,789],[185,793],[214,831.5],[241,837.6],[246,837.6],
    [259,830.7],[263,829.9],[272,829.9],[272,825],[258,825],[244,833],[214,827]]
    .map(([y,z])=>new T.Vector2(-z,y)));
  pair(rubber,new T.ExtrudeGeometry(joint,{depth:2.4,bevelEnabled:false}).rotateY(Math.PI/2).translate(658.7,0,0));

  function fastener(x,y,z,angle) {
    pair(gunmetal,new T.CylinderGeometry(5,6,2.2,12).rotateZ(angle).translate(x,y,z));
    pair(rubber,new T.CylinderGeometry(3.4,3.9,1.7,6).rotateZ(angle).translate(x-1.6*Math.sin(angle),y+1.6*Math.cos(angle),z));
  }
  fastener(901.9,233,810,-Math.PI/2);
  fastener(912,314,812,-1.82);
  fastener(-935.9,240,810,Math.PI/2);
  fastener(-1679.9,385,806,-1.85);
}
