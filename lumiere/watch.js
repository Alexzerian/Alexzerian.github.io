import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function wristwatch(root,envMap){
  const tau=2*Math.PI;
  const {cos,sin}=Math;
  const up=new T.Vector3(-.057,.934,.352).normalize();
  const wrist=new T.Vector3(-.308,-.349,.89).normalize();
  const across=new T.Vector3().crossVectors(up,wrist).normalize();
  up.crossVectors(wrist,across);
  const basis=new T.Matrix4().makeBasis(across,up,wrist).setPosition(168.4,634.8,368.8);
  function layer(name,geos,color,roughness,metalness,intensity){
    const geo=mergeGeometries(geos.map(g=>{
      g.deleteAttribute('uv');
      return g.index?g.toNonIndexed():g;
    }));
    geo.applyMatrix4(basis).scale(.001,.001,.001);
    const mat=new T.MeshStandardMaterial({color,roughness,metalness,envMap,envMapIntensity:intensity});
    const m=new T.Mesh(geo,mat);
    m.name=name;
    root.add(m);
  }
  const curve=new T.Shape();
  curve.moveTo(-9.7,-1.6);
  curve.lineTo(9.7,-1.6);
  curve.quadraticCurveTo(11,-1.6,11,-.3);
  curve.lineTo(11,.3);
  curve.quadraticCurveTo(11,1.6,9.7,1.6);
  curve.lineTo(-9.7,1.6);
  curve.quadraticCurveTo(-11,1.6,-11,.3);
  curve.lineTo(-11,-.3);
  curve.quadraticCurveTo(-11,-1.6,-9.7,-1.6);
  const section=curve.getPoints(5),positions=[],indices=[];
  for(let i=0;i<=90;i++){
    const angle=.435+(tau-.87)*i/90;
    for(let j=0;j<section.length;j++){
      const {x,y}=section[j];
      const lift=3.2*Math.max(0,cos(angle))**8;
      const a=positions.length/3,b=a+section.length;
      positions.push((35.7+y)*sin(angle),(26.5+y)*cos(angle)+lift,x);
      if(j+1<section.length&&i<90)indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const strap=new T.BufferGeometry();
  strap.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  strap.setIndex(indices);
  strap.computeVertexNormals();
  const band=[strap],rim=[],caseParts=[];
  const turned=pts=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),72);
  const box=(w,h,d,r,x,y,z)=>new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z);
  for(const s of [-1,1]){
    band.push(box(10.2,5.5,21.9,2.4,s*17.7,23.43,0).rotateZ(-s*.036));
    for(const z of [-1,1])rim.push(box(7.9,4.8,2.6,1.23,s*17.43,25.04,z*11.64));
  }
  band.push(box(6.2,3.45,26.3,1.47,0,-28.43,0));
  const holes=[];
  for(let i=0;i<5;i++){
    const a=3.50+.183*i;
    holes.push(new T.SphereGeometry(1,12,6).scale(1.32,.42,2.98).rotateZ(-a)
      .translate(37.29*sin(a),28.09*cos(a),0));
  }
  caseParts.push(turned([[0,22],[15.7,22],[19.6,23.57],[21.8,25.3],[22,26],[22,29.82],[21.8,30.2],[0,30.2]]));
  rim.push(turned([[21.75,25.1],[22.2,25.9],[22.26,28.9],[22.12,29.45],[21.9,29.63]]));
  rim.push(new T.CylinderGeometry(3.12,3.12,2.94,32).rotateX(Math.PI/2).translate(0,27.8,22.47));
  rim.push(new T.TorusGeometry(2.44,.3,6,30).translate(0,27.8,23.94));
  const lens=turned([[21.97,29.38],[21.83,30.21],[21.35,31.27],[20.51,32.03],[19.22,32.51],[17.61,32.76],[14,32.98],[9,33.18],[0,33.31]]);
  layer('Porcelain sport band',band,0xe6e4db,.59,0,.37);
  layer('Bezel and crown',rim,0x9b9b9e,.232,.86,1.28);
  layer('Watch housing',[...caseParts,...holes],0x111115,.31,.38,.94);
  layer('Smoked watch crystal',[lens],0x08090b,.126,.24,.85);
}
