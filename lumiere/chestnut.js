import {fibreCoverage} from './brows.js';
import * as T from 'three';
import {fibreLighting,fibreInputs,fibreWindows} from './fibres.js';

const {sin,cos,exp,PI}=Math;
const {smoothstep:fade,lerp}=T.MathUtils;
const sq=x=>x*x;
const vec=(...xyz)=>new T.Vector3(...xyz);

function crestHeight(x,y,z){
  const crown=fade(y,49,110),top=fade(z,-153,-55);
  return crown*(3.2+top*(8.1-4.91*fade(z,-46,14)+3.16*exp(-sq((x+19)/20))-.041*x))+.86*fade(y,34,75);
}

function scalp(hair){
  const g=hair.geometry,{position,color}=g.attributes;
  // The continuous scalp precedes the individually modelled spikes in the GLB.
  const count=10070;
  const end=g.index.array.findIndex(i=>i>=count);
  if(end<0||count>position.count)return;
  const p=vec(),tone=new T.Color();
  const points=new Float32Array(3*count),colors=new Float32Array(3*count);
  for(let i=0;i<count;i++){
    p.fromBufferAttribute(position,i).multiply(hair.scale).add(hair.position);
    const {x,y,z}=p,a=Math.abs(x),s=Math.sign(x);
    const flank=fade(a,58,78),temple=flank*fade(z,-78,-52)*(1-fade(y,-4,27));
    const fore=fade(z,-53,1),crown=fade(y,61,109);
    const nape=(1-fade(z,-145,-104))*(1-fade(y,-45,8));
    const wave=.86*sin(.16*x+.113*z)+.66*cos(.21*y+.09*x+.067*z);
    p.x+=s*flank*(-3.6*fade(y,-2,54)+.68*wave)+crown*1.63*sin(.083*z);
    p.y+=fore*fade(y,31,61)*(3.05+.72*wave)-crown*(3.6+4.6*exp(-sq((z+85)/26))-wave)
      -temple*(3.1+1.41*s+1.23*wave)-nape*(5.71+wave);
    p.z+=fore*(2.7*fade(y,59,84)+wave)+temple*(6.05+1.22*s)+nape*(1.61+wave+13.64*fade(z,-173,-118)*fade(-y,17,55));
    p.x-=s*temple*1.4;
    p.y+=crestHeight(p.x,p.y,p.z);
    // Tuck the foundation under the lifted forelock. A flush scalp here
    // catches the shop light in a hard triangle between the two curls.
    const root=exp(-sq((p.x+6)/17)-sq((p.y-70)/11))*fade(p.z,-2,11);
    p.z-=4.85*root;
    p.y+=1.84*root;
    p.toArray(points,3*i);
    const light=.76+.18*wave+.19*fore+.16*crown;
    tone.fromBufferAttribute(color,i).lerp(toneBase,.94).multiplyScalar((.96+.71*temple)*light);
    tone.toArray(colors,3*i);
  }
  const base=new T.BufferGeometry();
  base.setAttribute('position',new T.BufferAttribute(points,3));
  base.setAttribute('color',new T.BufferAttribute(colors,3));
  base.setAttribute('flow',new T.BufferAttribute(new Float32Array(count*3),3));
  base.setIndex(new T.BufferAttribute(g.index.array.slice(0,end),1));
  base.computeVertexNormals();
  const tangent=new T.BufferAttribute(new Float32Array(3*count),3);
  for(let i=0;i<count;i++){
    p.fromBufferAttribute(base.attributes.position,i);
    tangent.setXYZ(i,-.36*(1+sin(.092*p.z)),.012*(p.z+69),-.009*p.y);
  }
  base.setAttribute('axis',tangent);
  hair.geometry=base;
  hair.scale.setScalar(1);
  hair.position.set(0,0,0);
  g.dispose();
}

const toneBase=new T.Color(0x30221a);
export function chestnut(hair,head){
  scalp(hair);
  let seed=14294;
  function random(){
    seed=Math.imul(1664525,seed)+1013904223|0;
    return (seed>>>0)/4294967296;
  }
  const noise=()=>2*random()-1;
  // Write each lock straight into its vertex buffer. Keep the thicker strands
  // first in the index so the wide street view can skip the fine hairs.
  const body=[],tiers=Array.from({length:32},()=>[]),stride=16;
  // Round-robin by strand, never by vertex. Even the sparsest tier keeps
  // stray hairs over the whole silhouette, with the same seed and cut.
  let number=0;
  const tier=()=>tiers[(number++*13)%tiers.length];
  let data=new Float32Array(131072*stride),cursor=0;
  const tone=new T.Color(),v=vec(),n=vec(),w=vec(),p=vec(),edge=vec();
  function lock(path,width=8,height=3.4,density=1,wisps=false){
    const arc=new T.CatmullRomCurve3(path.map(a=>vec(...a)));
    // Spend curve samples at the quiff and the temples where kinks show
    // against the sky. Keep the denser mass at the back economical.
    const front=path[0][2]>-39 && path[0][1]>21 || path.some(([x,y,z])=>y>94&&z>-51);
    const steps=front ? (path.length>6?34:22) : path.length>6?19:path.length>4?16:12;
    const guide=[];
    for(let j=0;j<=steps;j++)guide.push(arc.getPoint(j/steps));
    const side=[],up=[],along=[];
    for(let j=0;j<=steps;j++){
      const q=guide[j];
      v.subVectors(guide[Math.min(steps,j+1)],guide[Math.max(0,j-1)]).normalize();
      along.push(v.clone());
      n.set(q.x*.013,.009*(q.y+7),(q.z+81)*.0098).normalize();
      w.crossVectors(v,n);
      if(w.lengthSq()<.07)w.copy(j?side[j-1]:vec(1,0,0));
      if(j&&w.dot(side[j-1])<0)w.negate();
      side.push(w.clone().normalize());
      up.push(n.clone());
    }
    let length=0;
    for(let j=1;j<=steps;j++)length+=guide[j].distanceTo(guide[j-1]);
    const phase=PI*noise(),gust=noise();
    const sideWave=fade(Math.abs(guide[0].x),43,71)*fade(guide[0].y,11,58);
    const coarse=wisps?0:Math.ceil(5*density),hairs=Math.ceil((wisps?10:9.4)*density);
    const children=3;
    const needed=cursor+2*stride*(steps+1)*(coarse*(1+children)+hairs);
    if(needed>data.length){
      const larger=new Float32Array(Math.max(data.length*2,needed));
      larger.set(data);
      data=larger;
    }
    const shade=.85+noise()*.15;
    for(let i=0;i<coarse+hairs;i++){
      const strand=i>=coarse,indices=strand?tier():body;
      const across=strand?noise():(i+.5+.3*noise())*2/coarse-1;
      const widthAtRoot=strand?(.042+.061*random())*(wisps?1.53:1):width*(.146+.127*random())/coarse;
      const loose=strand&&random()<.34;
      const bend=noise(),turn=noise(),warp=noise(),twist=noise();
      const high=height*((strand?.78+random()*1.18:.27+random()*.68)-.46*sq(across))+(loose?6.68*random():0);
      const wobble=(strand?2.49:1.54)*(loose?1.98:1);
      const fiber=31*random(),jitter=random()*PI*2;
      const change=noise()*.48;
      const hairline=guide[0].z>-24&&guide[0].y<69;
      const root=wisps?.96:hairline?4.82:4.3;
      const first=cursor;
      tone.setHex(strand?0x4b3c2d:0x39291e).multiplyScalar(shade*(.99+change+.29*random()));
      for(let j=0;j<=steps;j++){
        const t=j/steps,envelope=sin(PI*t),taper=(1-fade(t,.31+.18*bend,1))*fade(t,0,.33+.1*turn);
        const curve=sin(PI*2*t+phase),ripple=sin(PI*3.43*t+jitter);
        const drift=across*width*(.63+.44*envelope)+sideWave*(3.7*curve+twist*7.39*t)+wobble*(bend*curve+.63*turn*ripple)+twist*t*width*.47;
        const lift=high*envelope+wobble*envelope*(.72*ripple+.4*warp*curve)+(.98*gust+turn)*t-root*(1-fade(t,0,.29))
          +(loose&&front?envelope*(2.57+2.24*twist+1.43*ripple):0);
        p.copy(guide[j]).addScaledVector(side[j],drift).addScaledVector(up[j],lift);
        p.y+=crestHeight(p.x,p.y,p.z);
        const feather=hairline&&!strand ? .09+.91*fade(t,.26,.68) : 1;
        const radius=widthAtRoot*(.84+.16*envelope)*(.007+.993*taper)*feather;
        const scale=.67+.39*envelope+.24*t+(hairline?.78*(1-fade(t,0,.46)):0);
        const index=cursor/stride;
        edge.copy(side[j]).addScaledVector(up[j],.29*twist+.16*curve).normalize();
        for(let d=-1;d<=1;d+=2){
          v.copy(p).addScaledVector(edge,d*radius);
          v.toArray(data,cursor);
          along[j].toArray(data,cursor+3);
          n.copy(up[j]).addScaledVector(side[j],.34*across+d*(strand?.11:.21)+.22*ripple*warp).normalize();
          n.toArray(data,cursor+6);
          data[cursor+9]=tone.r*scale;
          data[cursor+10]=tone.g*scale;
          data[cursor+11]=tone.b*scale;
          data[cursor+12]=d;
          data[cursor+13]=t*length;
          data[cursor+14]=fiber;
          data[cursor+15]=strand?-.1:widthAtRoot;
          cursor+=stride;
        }
        if(j)indices.push(index-2,index-1,index,index,index-1,index+1);
      }
      // Keep a dense core in the distant mesh. A near view adds three
      // independent fine fibres along its edges with staggered, lifted ends.
      // Derive these from the guide, preserving the original seeded haircut.
      if(!strand)for(let c=0;c<children;c++){
        const fine=tier();
        const phase=fiber*3.73+c*2.36, separation=.69+.39*sin(phase);
        const radius=.056+.019*cos(phase*15.77);
        const shift=c===1?.17*sin(phase):c-1;
        const toneShift=1.18+.62*sin(phase*3.1);
        for(let j=0;j<=steps;j++){
          const t=j/steps, envelope=sin(t*PI), start=first+j*stride*2;
          const width=.016+Math.abs(widthAtRoot)*envelope;
          const amount=shift*(1.04+.28*cos(t*7+phase))+.29*sin(t*11+phase);
          const displace=separation*envelope*(1.28+.79*cos(5*t+phase)+.67*shift);
          const offset=(amount*1.68+.65*sin(12*t+phase))*width;
          const r=radius*Math.sqrt(Math.max(0,envelope))*(1.-.6*t*t);
          const index=cursor/stride;
          for(let d=-1;d<=1;d+=2){
            for(let k=0;k<3;k++){
              data[cursor+k]=.5*(data[start+k]+data[start+stride+k])
                +side[j].getComponent(k)*(offset+d*r)+up[j].getComponent(k)*displace;
              data[cursor+6+k]=data[start+6+k]+.16*(d+shift)*side[j].getComponent(k);
              data[cursor+9+k]=data[start+9+k]*toneShift;
            }
            data[cursor+12]=d;data[cursor+13]=t*length;
            data[cursor+14]=phase;data[cursor+15]=-radius;
            cursor+=stride;
          }
          if(j)fine.push(index-2,index-1,index,index,index-1,index+1);
        }
      }
      // Recompute the tangent from the actual lifted fibre, so each
      // highlight follows its curve rather than lighting the whole lock.
      const step=stride*2;
      for(let base=first;base<cursor;base+=(steps+1)*step){
        for(let j=0;j<=steps;j++){
          const k=base+step*j,prev=j?k-step:k,next=j<steps?k+step:k;
          v.fromArray(data,next).sub(n.fromArray(data,prev)).normalize();
          v.toArray(data,k+3);v.toArray(data,k+stride+3);
        }
      }
    }
  }
  function band(rows,count,section,height,density=1,sign=1,wisps=false){
    for(let i=0;i<count;i++){
      const t=(i+.5+.28*noise())/count*(rows.length-1);
      const k=Math.min(rows.length-2,Math.floor(t)),q=t-k;
      const off=noise()*2.3,phase=noise()*PI;
      const path=rows[k].map(([x,y,z],j)=>{
        const [a,b,c]=rows[k+1][j];
        return [sign*(lerp(x,a,q)+1.82*noise()+off*sin(.82*j+phase)),
          lerp(y,b,q)+1.59*noise()+off,lerp(z,c,q)+1.72*noise()+1.8*cos(1.33*j+phase)];
      });
      lock(path,section*(1+.22*noise()),height*(1+.37*noise()),density,wisps);
    }
  }
  // The front rises in broad uneven waves, with a shorter return over each temple.
  band([
    [[-61,32,-20],[-68,49,-11],[-77,59,-19],[-79,66,-33],[-68,77,-44],[-59,83,-48],[-52,78,-54]],
    [[-52,42,-9],[-57,54,1],[-67,64,-1],[-65,76,-11],[-54,83,-15],[-47,86,-25],[-47,80,-34]],
    [[-44,53,2],[-47,63,11],[-57,70,9],[-58,79,1],[-43,91,-3],[-31,95,-14],[-37,89,-33]],
    [[-33,60,8],[-35,65,15],[-46,75,18],[-45,86,13],[-34,97,5],[-21,101,-10],[-28,96,-24]],
    [[-21,64,12],[-21,69,19],[-32,78,21],[-30,92,16],[-13,100,10],[-7,104,-3],[-15,96,-19]],
    [[-8,62,13],[-9,68,21],[-19,77,24],[-15,89,20],[2,94,17],[12,103,3],[2,97,-21]],
    [[5,63,14],[4,70,23],[-3,80,27],[4,90,24],[21,97,13],[18,103,1],[4,97,-18]],
    [[17,64,10],[21,69,20],[23,81,24],[18,92,17],[16,101,5],[25,104,-8],[36,87,-29]],
    [[26,62,9],[33,68,18],[38,79,17],[34,89,11],[29,98,3],[38,97,-12],[46,82,-29]],
    [[39,55,2],[46,62,13],[52,72,11],[50,84,5],[42,91,-7],[42,87,-19],[56,75,-38]],
    [[48,43,-5],[55,55,5],[66,65,2],[67,73,-9],[59,79,-18],[53,84,-31],[59,76,-42]],
    [[59,30,-17],[69,41,-9],[79,53,-13],[77,65,-23],[66,70,-36],[66,78,-46],[68,68,-57]]
  ],24,7.67,2.98,1.33);
  band([
    [[-49,51,-1],[-46,61,7],[-39,64,13],[-32,67,12]],
    [[-32,57,7],[-29,63,14],[-20,64,15],[-14,64,13]],
    [[-13,63,11],[-7,63,19],[1,63,18],[5,71,14]],
    [[7,64,11],[8,66,18],[14,69,19],[21,71,11]],
    [[28,57,7],[33,62,14],[41,66,11],[41,70,7]],
    [[46,43,-6],[49,49,2],[47,57,5],[42,61,3]]
  ],15,4.8,.74,1,1,true);
  for(const s of [-1,1]){
    band([
      [[40,54,2],[51,58,4],[60,62,-1],[69,66,-12],[73,61,-23]],
      [[48,45,-3],[55,53,3],[65,53,-3],[77,58,-15],[78,55,-30]],
      [[54,37,-6],[61,42,-4],[67,49,-6],[77,54,-16],[75,52,-27]],
      [[57,32,-9],[64,36,-8],[72,46,-13],[75,48,-27],[76,46,-41]],
      [[59,21,-13],[68,32,-12],[70,42,-16],[75,38,-23],[76,32,-37]],
      [[64,10,-14],[69,23,-14],[70,33,-18],[77,30,-30],[76,23,-42]],
      [[65,2,-19],[71,12,-17],[74,23,-22],[77,26,-26],[78,15,-33]]
    ],12,5.93,1.79,.75,s);
    band([
      [[47,65,2],[53,52,3],[57,44,-3],[56,34,-4]],
      [[61,44,-9],[66,33,-5],[63,25,-7],[61,18,-10]],
      [[69,31,-17],[72,22,-14],[68,13,-18],[62,12,-6]],
      [[71,19,-20],[72,8,-19],[73,-6,-24],[71,-12,-25]],
      [[74,16,-34],[75,3,-31],[77,-13,-34],[73,-23,-31]]
    ],8,3.61,1.39,.7,s,true);
  }

  // Successive waves cross the crown towards the left, then break over the back.
  for(let row=0;row<5;row++)for(let i=0;i<9;i++){
    const x=-60+i*15+4.2*noise(),z=-24-row*25+5*noise();
    const spin=.58+.42*cos(.042*x+.37*row);
    const loft=(x,z)=>114-.0055*x*x-.00000046*x*x*x*x
        -.00313*sq(z+76)-.00122*sq(Math.min(0,z+108))-.00000032*sq(sq(z+86))
        -5*exp(-sq((z+83)/18));
    const phase=noise()*PI;
    const path=[];
    for(let k=0;k<7;k++){
      const t=k/6,h=sin(PI*t),s=sin(2*PI*t+phase);
      const u=.98*x+spin*(14-29*t)+7.6*s+1.7*noise(),v=z+(t-.58)*44+2.2*s;
      const fore=fade(v,-46,9);
      const y=loft(u,v)+fore*(7+15.1*fore)-8+10.9*h+1.43*noise()+1.74*s;
      path.push([u,y,v]);
    }
    lock(path,9.21,2.63,.84);
  }
  for(const s of [-1,1]){
    band([
      [[52,78,-18],[65,75,-26],[77,66,-30],[79,59,-18],[74,47,-20],[70,36,-28]],
      [[56,83,-34],[70,79,-43],[81,69,-47],[83,56,-39],[79,45,-33],[76,31,-34]],
      [[56,88,-57],[73,80,-63],[83,73,-67],[88,63,-58],[86,51,-51],[79,38,-55]],
      [[61,84,-83],[74,79,-85],[86,66,-87],[87,55,-81],[87,42,-74],[81,32,-83]],
      [[60,87,-100],[77,78,-105],[87,67,-103],[90,56,-104],[84,41,-102],[80,25,-109]],
      [[54,87,-119],[67,82,-121],[84,69,-125],[80,58,-130],[82,47,-133],[72,26,-128]],
      [[40,92,-131],[51,86,-147],[67,68,-149],[73,58,-144],[72,40,-148],[57,19,-153]]
    ],14,8.17,2.46,.91,s);
    band([
      [[61,41,-19],[69,36,-16],[72,24,-18],[69,14,-20],[67,9,-21],[67,5,-18]],
      [[67,49,-28],[74,37,-24],[77,25,-23],[72,13,-24],[71,3,-25],[69,-6,-19]],
      [[73,43,-39],[79,31,-34],[77,19,-36],[79,9,-33],[75,-5,-35],[73,-18,-29]],
      [[77,40,-48],[82,30,-45],[81,16,-42],[80,2,-43],[79,-12,-44],[77,-23-2*s,-34]],
      [[79,40,-58],[83,28,-56],[82,14,-54],[81,-1,-50],[79,-16,-48],[76,-27-2*s,-44]],
      [[78,36,-71],[82,23,-68],[84,11,-67],[79,1,-63],[77,-11,-61],[74,-22,-56]],
      [[80,33,-83],[84,27,-83],[84,18,-82],[80,10,-79],[77,6,-75],[75,5,-72]],
      [[78,38,-98],[86,32,-93],[85,22,-90],[80,16,-87],[79,10,-84],[76,8,-81]]
    ],16,6.81,1.53,.81,s);
    band([
      [[81,41,-89],[86,31,-105],[84,17,-107],[83,5,-104],[82,-7,-105],[78,-20,-105],[75,-31,-113]],
      [[79,38,-115],[83,23,-116],[82,5,-122],[80,-9,-117],[79,-26,-114],[76,-39,-115],[69,-43,-123]],
      [[73,39,-131],[78,21,-133],[73,4,-140],[77,-12,-135],[77,-25,-134],[69,-43,-134],[63,-55,-129]],
      [[69,45,-144],[68,29,-153],[65,8,-153],[62,-9,-155],[68,-25,-148],[64,-45,-143],[49,-58,-136]],
      [[54,43,-157],[56,25,-166],[48,7,-173],[50,-9,-169],[52,-29,-168],[50,-50,-154],[39,-63,-145]],
      [[32,54,-169],[36,26,-177],[32,6,-182],[34,-8,-181],[39,-29,-176],[33,-52,-167],[24,-69,-152]],
      [[1,51,-176],[7,33,-185],[3,9,-186],[9,-13,-187],[5,-29,-183],[12,-55,-176],[2,-72,-157]]
    ],16,9.32,2.46,.81,s);
    band([
      [[65,65,-126],[68,64,-150],[70,48,-155],[66,34,-150],[65,17,-146]],
      [[49,84,-132],[57,74,-152],[53,61,-165],[59,42,-169],[56,25,-158]],
      [[25,89,-144],[32,84,-159],[39,65,-173],[35,40,-181],[36,17,-175]],
      [[-7,94,-147],[9,83,-170],[7,65,-179],[-2,56,-185],[6,27,-181]]
    ],9,11.6,2.71,.7,s);
  }
  // A few locks fall across the grain. The return above the ears connects
  // the lifted top to the shorter strands against the sides of the head.
  for(const s of [-1,1]){
    band([
      [[54,83,-23],[68,76,-28],[74,67,-21],[77,55,-20],[75,37,-21],[71,19,-27],[70,11,-23]],
      [[59,84,-40],[73,79,-49],[79,63,-47],[82,51,-35],[81,35,-37],[81,21,-41],[79,6,-39]],
      [[65,85,-64],[79,76,-61],[85,61,-66],[84,46,-61],[86,32,-55],[81,19,-58],[78,7,-67]],
      [[71,77,-87],[82,69,-79],[85,54,-84],[89,43,-93],[86,31,-84],[84,18,-81],[80,10,-71]],
      [[68,80,-108],[83,70,-104],[86,55,-100],[89,42,-108],[85,25,-103],[87,15,-95],[81,5,-100]],
      [[61,80,-123],[77,68,-124],[83,50,-122],[85,37,-119],[81,19,-120],[82,5,-114],[80,-5,-108]],
      [[59,74,-136],[74,63,-132],[77,46,-141],[76,33,-141],[78,19,-135],[75,7,-139],[63,-3,-148]]
    ],14,7.11,2.13,.74,s);
  }
  band([
    [[-57,73,-33],[-65,81,-19],[-71,70,-9],[-63,62,1],[-49,65,11],[-40,74,12]],
    [[-29,96,-26],[-38,95,-6],[-58,84,1],[-55,74,13],[-39,76,16],[-27,86,14]],
    [[-11,99,-24],[-25,102,0],[-43,91,12],[-43,77,17],[-23,75,22],[-19,84,19]],
    [[16,103,-22],[10,107,0],[-12,100,13],[-25,84,24],[-10,74,28],[3,82,24]],
    [[31,96,-28],[29,103,-9],[9,104,7],[-8,98,20],[-8,84,25],[9,86,27]],
    [[54,85,-38],[46,98,-18],[33,102,3],[16,92,19],[16,76,27],[30,77,20]]
  ],10,6.38,1.85,.68);
  band([
    [[1,76,17],[-5,80,30],[-1,88,28],[12,95,21],[28,94,14],[35,84,11]],
    [[11,75,21],[15,74,27],[29,83,25],[42,82,15],[43,72,9],[39,64,9]],
    [[31,65,13],[42,67,16],[57,74,15],[65,73,5],[69,64,-5],[63,56,-9]]
  ],6,5.78,1.63,.74);
  // Fine crossing hairs break the silhouette at the roots and at the nape.
  for(const s of [-1,1]){
    band([
      [[30,71,5],[36,64,9],[41,58,8],[47,53,1],[50,47,-4]],
      [[43,62,3],[48,54,4],[52,48,-1],[56,42,-6],[55,36,-8]],
      [[49,56,-3],[54,49,-3],[60,39,-8],[59,31,-9],[61,26,-12]],
      [[56,43,-9],[62,37,-11],[64,26,-14],[62,22,-13],[63,15,-13]],
      [[64,35,-15],[65,23,-12],[68,12,-18],[66,6,-14],[62,8,-12]],
      [[68,23,-18],[72,12,-18],[72,3,-18],[69,-3,-16],[67,-8,-14]],
      [[73,12,-25],[76,1,-27],[75,-13,-24],[73,-19,-24],[72,-23,-19]],
      [[77,12,-34],[79,1,-36],[79,-14,-33],[78,-23,-28],[74,-34,-28]]
    ],17,4.09,1.1,.86,s,true);
    band([
      [[81,4,-110],[80,-17,-114],[74,-33,-114],[70,-41,-109],[65,-45,-102]],
      [[78,7,-123],[79,-22,-119],[74,-39,-121],[66,-49,-114],[58,-50,-108]],
      [[76,3,-132],[79,-23,-127],[74,-42,-125],[65,-53,-119],[54,-56,-123]],
      [[74,2,-134],[72,-36,-132],[65,-53,-125],[52,-61,-119],[42,-54,-114]],
      [[65,-19,-150],[64,-41,-145],[60,-55,-135],[44,-62,-129],[41,-57,-121]],
      [[53,-24,-161],[55,-43,-156],[47,-58,-141],[39,-65,-142],[36,-62,-136]]
    ],11,8.77,1.63,.84,s);
    band([
      [[37,83,7],[47,78,12],[53,80,11],[64,73,4],[68,61,-11]],
      [[57,81,-31],[68,82,-18],[83,78,-24],[87,68,-28],[83,54,-37]],
      [[69,78,-66],[77,83,-54],[87,76,-46],[92,58,-58],[87,52,-72]],
      [[73,75,-88],[78,76,-78],[91,70,-82],[93,57,-97],[89,46,-101]],
      [[65,78,-115],[73,81,-104],[85,77,-113],[91,67,-117],[83,48,-124]]
    ],7,8.02,1.83,.87,s,true);
  }
  // The top curls tip back towards the hairline instead of ending in a straight seam.
  band([
    [[-43,85,-69],[-61,96,-55],[-69,86,-40],[-64,81,-22],[-56,78,-12],[-52,68,-6]],
    [[-29,96,-68],[-51,104,-46],[-50,98,-31],[-36,98,-14],[-40,89,-7],[-46,76,6]],
    [[-11,101,-61],[-34,110,-41],[-31,105,-23],[-16,102,-11],[-11,93,4],[-21,78,19]],
    [[17,103,-49],[2,114,-34],[-5,108,-22],[2,105,-12],[7,97,4],[-8,85,21]],
    [[37,92,-42],[23,110,-39],[17,110,-24],[20,102,-7],[28,90,5],[31,79,16]],
    [[51,81,-56],[40,98,-38],[39,103,-30],[43,98,-13],[53,82,0],[49,70,8]],
    [[62,76,-59],[57,88,-49],[53,97,-31],[56,87,-18],[61,79,-4],[58,68,2]]
  ],13,8.17,2.1,.84);
  // Detached tips above the quiff, short curls along the hairline and
  // wind-lifted ends at the sides. Follow the cut, with no solid ribbons.
  const whorls=[
    [[-75,59,-51],[-85,75,-28],[-74,91,-15],[-58,91,-4],[-51,83,9]],
    [[-50,75,5],[-66,94,-8],[-52,104,-21],[-32,101,-40]],
    [[-28,89,15],[-43,107,3],[-32,112,-14],[-22,105,-18]],
    [[-31,93,-2],[-22,115,-12],[-4,116,-30],[9,103,-39]],
    [[-6,91,14],[0,108,6],[22,114,-12],[33,102,-28]],
    [[14,96,-40],[26,110,-33],[35,113,-18],[48,100,-14],[49,86,-3]],
    [[32,82,13],[47,94,16],[64,96,2],[72,83,-16]],
    [[51,83,-33],[68,87,-24],[80,79,-14],[84,64,-10],[73,49,-19]],
    [[-54,63,2],[-43,61,8],[-33,55,8],[-22,62,12]],
    [[10,72,11],[20,66,13],[33,57,8],[40,62,7]]
  ];
  for(const points of whorls)lock(points,4.15,3.8,1.2,true);
  for(const s of [-1,1])for(let i=0;i<5;i++){
    const z=-33-i*18;
    lock([[76*s,69,z],[90*s,59,z-6],[94*s,40,z],[89*s,25,z+14],
      [82*s,15+5*noise(),z+13]],3.6,2.27,.51,true);
  }
  const g=new T.BufferGeometry();
  // Only positions need floats. The two draw groups use the last three
  // shorts for different things. The flyaways need a half width vector.
  // The solid locks need the signed strand ID, distance and root radius.
  const count=cursor/stride;
  const points=new Float32Array(count*3),surface=new Int16Array(count*12);
  for(let i=0;i<count;i++){
    const a=i*stride,b=i*3,c=i*12;
    for(let j=0;j<3;j++)points[b+j]=data[a+j];
    for(let j=0;j<9;j++)surface[c+j]=Math.round(32767*Math.min(1,Math.max(-1,data[a+3+j])));
    if(data[a+15]<0){
      const other=i%2?a-stride:a+stride;
      for(let j=0;j<3;j++)surface[c+9+j]=Math.round(16383.5*(data[a+j]-data[other+j]));
    }else{
      surface[c+9]=Math.round(1000*data[a+12]*(1+data[a+14]));
      surface[c+10]=Math.round(Math.min(32767,80*data[a+13]));
      surface[c+11]=Math.round(Math.min(32767,8192*data[a+15]));
    }
  }
  data=null;
  const vertices=new T.BufferAttribute(points,3),attributes=new T.InterleavedBuffer(surface,12);
  g.setAttribute('position',vertices);
  g.setAttribute('flow',new T.InterleavedBufferAttribute(attributes,3,9,true));
  for(const [key,offset] of [['axis',0],['normal',3],['color',6],['halfSpan',9]]){
    g.setAttribute(key,new T.InterleavedBufferAttribute(attributes,3,offset,true));
  }
  const order=new Uint32Array(tiers.reduce((n,a)=>n+a.length,body.length));
  order.set(body);
  const counts=[body.length];
  for(const tier of tiers){
    order.set(tier,counts.at(-1));
    counts.push(counts.at(-1)+tier.length);
  }
  g.setIndex(new T.BufferAttribute(order,1));
  g.addGroup(0,body.length,0);
  g.addGroup(body.length,order.length-body.length,1);
  const silk=new T.MeshBasicMaterial({vertexColors:true});
  silk.onBeforeCompile=flyawayLight;
  const locks=new T.Mesh(g,silk);
  locks.name='Temple hair';
  fibreCoverage(locks,silk);
  locks.material=[hair.material,silk];
  // Only the opaque locks cast a shadow. The transparent flyaways are
  // subpixel even in the key light's map, where they used to cast solid lines.
  const opaqueCount=body.length;
  let savedRange;
  locks.onBeforeShadow=()=>{
    savedRange=g.drawRange.count;
    g.setDrawRange(0,opaqueCount);
  };
  locks.onAfterShadow=()=>g.setDrawRange(0,savedRange);
  head.add(locks);
  hair.material.side=T.DoubleSide;
  hair.material.onBeforeCompile=hairSurface;
  return (close,samples)=>{
    // Area on screen is proportional to focal length squared / distance squared.
    const level=close?Math.min(tiers.length,Math.max(2,Math.round(samples*tiers.length))):0;
    g.setDrawRange(0,counts[level]);
  };
}

// Fine flyaways occupy a fraction of a pixel. Evaluate their two main
// reflections per vertex instead of evaluating every street light twice.
function flyawayLight(shader){
  shader.vertexShader='attribute vec3 axis;\n'+shader.vertexShader.replace('#include <color_vertex>',`
    #include <color_vertex>
    vec3 V=normalize(-(modelViewMatrix*vec4(position,1.)).xyz);
    vec3 K=mat3(viewMatrix)*normalize(vec3(-.52,.79,.62));
    vec3 R=mat3(viewMatrix)*normalize(vec3(.81,.46,-.45));
    vec3 N=normalize(normalMatrix*normal);
    vec3 tangent=normalize(normalMatrix*axis+vec3(.00001));
    float warm=dot(tangent,normalize(V+K+vec3(.00001)));
    float cool=dot(tangent,normalize(V+R+vec3(.00001)));
    float key=smoothstep(-.28,.81,dot(N,K));
    float rim=smoothstep(-.32,.68,dot(N,R));
    float edge=1.-saturate(dot(N,V));
    vColor.xyz*=vec3(.41,.43,.49)+vec3(.54,.45,.36)*key+vec3(.18,.22,.48)*rim;
    float glint=.79+.21*sin(position.x*2.74+position.z*.92);
    vColor.xyz+=vec3(.159,.113,.073)*key*glint*exp2(-99.*pow2(warm-.05));
    vColor.xyz+=vec3(.054,.071,.185)*rim*exp2(-60.*pow2(cool+.08));
    float sky=smoothstep(-.23,.79,dot(N,mat3(viewMatrix)*normalize(vec3(-.77,.62,-.73))));
    vColor.xyz+=vec3(.04,.026,.019)*edge+vec3(.091,.25,.46)*sky*(.24+.91*edge);
    vColor.xyz+=vec3(.33,.085,.13)*rim*edge*glint;
  `);
}

function hairSurface(shader){
  shader.vertexShader='attribute vec3 flow; attribute vec3 axis; varying vec3 fibre; varying vec4 comb; varying vec3 point;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\ncomb=vec4(sign(flow.x),409.5875*flow.y,abs(flow.x)*32.767-1.,3.99988*flow.z);point=position;fibre=normalMatrix*axis;');
  shader.fragmentShader=fibreInputs+'varying vec4 comb; varying vec3 point,fibre;\n'+shader.fragmentShader.replace(
    '#include <lights_physical_pars_fragment>',fibreLighting)
    .replace('#include <opaque_fragment>',fibreWindows+`
      // Keep the foundation in shadow under the outer locks.
      outgoingLight*=mix(.52,1.,layer);
      #include <opaque_fragment>`)
    .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 p=point;
    float top=smoothstep(48.,97.,p.y);
    float tone=0.;
    if(comb.w==0.){
      float slant=mix(p.z+.28*p.y,p.x+.29*p.z,top);
      float grain=slant+2.27*sin(.15*p.y+.088*p.z+.11*p.x)+.27*sin(slant*.41);
      tone=.19*cos(grain*1.5)+.165*cos(grain*.7)+.24*cos(grain*5.1)*(1.-smoothstep(.14,.86,fwidth(grain)));
    }else{
      normal*=faceDirection;
      float strand=comb.x;
      float u=comb.z+strand*abs(comb.w);
      float v=comb.y;
      float wave=u+.092*sin(v*.24+comb.z)+.042*sin(.9*v+u*4.3);
      float fine=1.-smoothstep(.072,.58,fwidth(u));
      float lines=sin(20.4*wave+cos(wave*5.3))+.82*sin(33.8*wave+.132*v);
      float gloss=sin(v*.246+1.3*comb.z+.54*wave);
      tone=.134*gloss+.152*sin(wave*5.41+gloss*.4)+.368*lines*fine;
      if(comb.w>0.){
        tone-=.48*strand*strand;
        tone+=.113*sin(wave*10.43+1.34*gloss+.059*v);
      }else tone+=.25*gloss;
    }
    vec3 view=normalize(vViewPosition);
    float edge=pow(1.-clamp(abs(dot(view,normal)),0.,1.),3.);
    float layer=step(.0001,abs(comb.w));
    float tip=smoothstep(1.,28.,comb.y)*layer;
    float wisp=1.-step(0.,comb.w);
    float variation=sin(4.53*comb.z+.137*comb.y+.43*tone);
    float bright=saturate(.5+.46*tone+.21*variation);
    float root=mix(.45,.611+.266*tip+.212*wisp,layer);
    diffuseColor.rgb*=max(.14,1.+tone)*root*vec3(1.12+.084*variation,1.053,1.016);
    combDirection=normalize(fibre+normal*(.079*variation+.143*tone)+vec3(.00001));
    shellDirection=normal;
    cuticleTint=vec3(.064,.054,.048);
    coreTint=vec3(.0137,.0073,.0037);
    float cuticle=(1.-.68*layer*comb.x*comb.x)*(.78+.33*variation+.13*sin(23.71*comb.z));
    strandGlint=(.371+.51*layer)*(.26+1.22*bright)*(.59+.48*tip)*cuticle;
    strandLight=mix(.12,1.22+.69*tip,layer)+1.18*wisp;
    angularWidth=mix(107.,227.,layer*bright);
    roughnessFactor=clamp(.645-.18*tone,.48,.8);
    totalEmissiveRadiance+=vec3(.017,.011,.007)*edge*(.81+tone);
    if(comb.w<0.)totalEmissiveRadiance+=vec3(.003,.0017,.0009)*(.75+.35*top+tone);
  `);
}
