import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {dial} from './watch-face.js';

const {PI,sin,cos,max,min,sqrt,abs}=Math, turn=2*PI;
const {lerp,smoothstep}=T.MathUtils;

// A closed strip of cross sections. Keep the shared vertices along the seam
// so the reflection runs all the way around the crown and the band.
function loft(steps,rings,point,flip=false,cut){
  const vertices=[],indices=[];
  for(let j=0;j<=rings;j++){
    for(let i=0;i<steps;i++){
      vertices.push(...point(i,j));
      if(!j||cut?.(i,j-1))continue;
      const a=(j-1)*steps+i,b=(j-1)*steps+(i+1)%steps;
      if(flip)indices.push(a,a+steps,b,b,a+steps,b+steps);
      else indices.push(a,b,a+steps,b,b+steps,a+steps);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Rounded rectangle perimeter, going counterclockwise from the right edge.
function outline(w,h,r,n=5){
  const section=[];
  for(let q=0;q<4;q++){
    const x=(q===0||q===3?1:-1)*(w/2-r),y=(q<2?1:-1)*(h/2-r);
    for(let j=0;j<=n;j++){
      const t=(q+j/n)*PI/2;
      section.push([x+r*cos(t),y+r*sin(t)]);
    }
  }
  return section;
}

const turned=(pts,steps=96)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),steps);
const radius=y=>22.5-.018*max(0,29.75-y)**2;

// Follow the curvature of the case. A flat box cuts through at the ends of
// the side key and floats above the aluminum at the center.
function inset(angle,y,w,h,rise,bevel=.07){
  const edge=min(.49*min(w,h),1.05);
  const corners=outline(w,h,edge).flatMap((p,i,all)=>{
    const q=all[(i+1)%all.length],count=max(1,Math.ceil(abs(p[0]-q[0])/1.2));
    return Array.from({length:count},(_,k)=>[lerp(p[0],q[0],k/count),p[1]]);
  });
  const faces=[[0,-.12],[0,rise-bevel],[bevel*.35,rise-.15*bevel],[bevel,rise],[.5*min(w,h),rise]];
  return loft(corners.length,faces.length-1,(i,j)=>{
    const [x,v]=corners[i],[d,t]=faces[j];
    const squeeze=d/(.5*min(w,h));
    const a=angle+(x-squeeze*(x-T.MathUtils.clamp(x,edge-w/2,w/2-edge)))/22.5;
    const b=y+(1-squeeze)*v;
    const r=radius(b)+t;
    return [sin(a)*r,b,cos(a)*r];
  });
}

function hardware(silver,dark){
  const axis=29.96;
  // Scalloped edge and shallow convex cap of the haptic crown.
  const crown=[
    [1.66,22.18,0],[1.69,22.8,0],[2.7,22.8,0],[3.04,22.90,.02],
    [3.22,23.14,.053],[3.28,23.43,.066],[3.28,23.88,.066],[3.19,24.15,.047],
    [3.02,24.34,.025],[2.88,24.43,0],[2.80,24.46,0],[2.6,24.5,0],
    [1.85,24.55,0],[.96,24.58,0],[0,24.59,0]
  ];
  silver.push(loft(200,crown.length-1,(i,j)=>{
    const a=turn*i/200,[r,z,rib]=crown[j];
    const rho=r+rib*cos(40*a);
    return [rho*cos(a),axis+rho*sin(a),z];
  }));
  dark.push(new T.CylinderGeometry(2.04,2.04,.53,40).rotateX(PI/2).translate(0,axis,22.5));
  // Key above the crown, microphone below. The narrow release catches
  // continue into each end of the elastomer.
  dark.push(inset(.467,29.22,9.52,2.55,.066),inset(-.36,28.68,.90,.90,.08));
  silver.push(inset(.467,29.22,9.27,2.31,.34,.19));
  for(const sign of [-1,1]){
    const a=sign>0?PI-.757:-.757;
    dark.push(inset(a,28.54,5.65,3.98,.052));
    silver.push(inset(a,28.54,5.44,3.79,.105));
  }
  dark.push(inset(PI,29.04,20.8,2.36,.07),inset(PI,29.04,8.14,1,.14));
  for(const dx of [-8.77,-5.7,5.7,8.77]){
    silver.push(inset(PI+dx/22.5,29.04,1.52,1.49,.14));
  }
}

// A strap starts on a circular seat, flares into it across the full width,
// then narrows into a soft, round-edged band around the model's wrist.
function activeBand(band,silver){
  const side=10,across=12,count=2*(side+across);
  const wristX=35.14,wristY=25.97;
  const cap=(i,w,h)=>{
    const s=i<side+across?1:-1;
    i%=side+across;
    const a=PI*(i/side-.5);
    return i<side ? [s*(w-h+h*cos(a)),h*sin(a)*s]
      : [s*(w-h)*(1-2*(i-side)/across),s*h];
  };
  const bend=(a,s,u,v)=>[s*(wristX+v)*cos(a),-(wristY+v)*sin(a),u];
  const bez=(a,b,c,d,t)=>lerp(lerp(lerp(a,b,t),lerp(b,c,t),t),lerp(lerp(b,c,t),lerp(c,d,t),t),t);

  for(const s of [1,-1]){
    const tongue=s<0,w=tongue?9.52:10.8,h=tongue?1.6:1.78;
    band.push(loft(count,26,(i,j)=>{
      const t=j/26,flare=(1-t)**4;
      const [z,d]=cap(i,lerp(w,15.6,flare)+.86*(1-t)*sin(t*PI),lerp(h,1.96,flare));
      const x=sqrt(22.1**2-z*z);
      return [s*bez(x,x+(wristX-x)*.29,wristX+d,wristX+d,t),
        bez(28.53+d,27.4+d,10.32,0,t),z];
    },s>0));
    if(!tongue){
      // Raised end of the clasp bridges over the tucked-in strap.
      band.push(loft(count,34,(i,j)=>{
        const a=j/34*1.795,lip=smoothstep(a,1.21,1.53);
        const [u,v]=cap(i,w+1.66*lip-.73*smoothstep(a,1.68,1.795),h);
        return bend(a,s,u,v+lip*3.12);
      },true));
    }
    else {
      // Punch rounded adjustment slots through the full thickness. Each
      // aperture joins the same edge samples as the surrounding strip.
      const along=8,step=.225,total=5,offset=1,rows=offset+along*total;
      const point=(i,j)=>{
        const [u,v]=cap(i,w,h);
        return bend(step*j/along,s,u,v);
      };
      const flat=i=>i%(side+across)>=side;
      band.push(loft(count,rows+20,point,false,(i,j)=>j>=offset&&j<rows&&flat(i)));
      const border=[];
      for(let i=0;i<along;i++)border.push([1,2*i/along-1]);
      for(let i=0;i<across;i++)border.push([1-2*i/across,1]);
      for(let i=0;i<along;i++)border.push([-1,1-2*i/along]);
      for(let i=0;i<across;i++)border.push([2*i/across-1,-1]);
      const rim=[[0,h],[.34,h],[.11,h-.1],[0,h-.34],[0,-h+.34],[.11,-h+.1],[.34,-h],[0,-h]];
      for(let k=0;k<total;k++){
        const center=step*(k+.5+offset/along);
        band.push(loft(border.length,rim.length-1,(i,j)=>{
          const [x,y]=border[i],[pad,v]=rim[j],a=Math.atan2(y,x);
          if(j===0||j===rim.length-1)return bend(center+y*step/2,s,x*(w-h),v);
          const curve=t=>Math.sign(t)*Math.pow(abs(t),.62);
          return bend(center+curve(sin(a))*(1.68+pad)/(26+9*sin(center)**2),
            s,curve(cos(a))*(2.91+pad),v);
        },true));
      }
    }
  }
  // Rounded opening and the exposed silver post on the underside.
  const tip=outline(22.72,3.56,1.77,7);
  band.push(loft(tip.length,6,(i,j)=>{
    const a=j/6*PI/2,[u,v]=tip[i];
    return bend(1.795+sin(a)*.05,1,u,v*cos(a)+3.12);
  },true));
  const stud=outline(6.18,3.56,1.15);
  silver.push(loft(stud.length,4,(i,j)=>{
    const [u,v]=stud[i],d=[1,1,.99,.94,0][j];
    return bend(1.45+v*d/35,1,u*d,[4.18,5.08,5.23,5.36,5.38][j]);
  }));
}

// Pixel Watch 5, polished silver with Fog Active Band. Dimensions in mm,
// +Y is out of the dial, +X is twelve o'clock, +Z points toward the hand.
export function wristwatch(root,envMap,basis){
  function layer(name,parts,color,roughness,metalness,intensity){
    if(parts.length>1)for(const g of parts)g.deleteAttribute('uv');
    const geo=mergeGeometries(parts);
    geo.applyMatrix4(basis).scale(.001,.001,.001);
    const mat=new T.MeshStandardMaterial({color,roughness,metalness,envMap,envMapIntensity:intensity});
    const m=new T.Mesh(geo,mat);
    m.name=name;
    root.add(m);
    return m;
  }
  const silver=[],dark=[],band=[];
  activeBand(band,silver);
  hardware(silver,dark);

  // 45 mm across, 12.3 mm from sensor back to apex. One continuous piece
  // of glass rolls over the whole display to meet the polished case.
  dark.push(turned([[0,23.2],[8,23.2],[13,23.48],[17.2,24.14],[19.7,24.83],
    [20.75,25.34],[21.06,25.72],[21.13,25.95],[21.12,26.14]]));
  silver.push(turned([[20.82,25.87],[21.68,25.87],[21.93,25.91],[22.13,26.04],
    ...[26.23,26.8,27.5,28.5,29.75,31.28].map(y=>[radius(y),y]),
    [22.47,31.37],[22.37,31.42],[22.12,31.42],[22.12,31.34]],128));
  const glass=turned([[22.11,31.33],[22.32,31.4],[22.35,31.52],[22.29,32.06],
    [22.13,32.6],[21.9,33.06],[21.56,33.51],[21.11,33.89],[20.56,34.2],[19.9,34.45],
    [19.15,34.64],[18.24,34.81],[17,34.96],[15,35.1],[12.5,35.23],[10,35.33],
    [7.5,35.41],[5,35.46],[2.5,35.49],[0,35.5]],128);

  layer('Fog Active Band',band,0xd9e5e4,.62,0,.34);
  layer('Pixel Watch · polished aluminum',silver,0xd8d7d4,.224,.88,1.15);
  layer('Pixel Watch · sensor and insets',dark,0x16171b,.32,.23,.72);
  const {position,uv}=glass.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,.5+position.getZ(i)/45,.5+position.getX(i)/45);
  dial(layer('Pixel Watch · domed crystal',[glass],0x04060a,.143,.06,.48),basis);
}
