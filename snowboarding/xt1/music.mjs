// Restore the game's original 28-sample EA-XA frames as its streaming
// mixer requests them. Each SCDl resets history independently.
const c0=[0,240,460,392],c1=[0,0,-208,-220];
export function channel(samples,at,count,target,pos){
 const end=at+count;
 let last=at?samples[at-1]:0,prev=at>1?samples[at-2]:last;
 target[pos++]=last;target[pos++]=last>>8;
 target[pos++]=prev;target[pos++]=prev>>8;
 while(at<end){
  const n=Math.min(28,end-at);
  let cost=Infinity,predictor=0,shift=0;
  for(let mode=0;mode<4;mode++){
   let x=last,y=prev,peak=0,err=0;
   const a=c0[mode],b=c1[mode];
   for(let j=0;j<n;j++){
    const s=samples[at+j];
    const d=Math.abs(s-((a*x+b*y+128)>>8));
    err+=d;peak=Math.max(peak,d);y=x;x=s;
   }
   const score=peak*5+err;
   if(score<cost){
    cost=score;predictor=mode;
    shift=Math.min(12,Math.max(0,Math.ceil(Math.log2(Math.max(1,peak)/7.3))));
   }
  }
  target[pos++]=(predictor<<4)|(12-shift);
  const a=c0[predictor],b=c1[predictor],inv=1/(1<<shift);
  for(let j=0;j<28;j++){
    const prediction=(a*last+b*prev+128)>>8;
    const nib=j<n?Math.max(-8,Math.min(7,Math.round((samples[at+j]-prediction)*inv))):0;
    prev=last;last=Math.max(-32768,Math.min(32767,prediction+(nib<<shift)));
    if(j&1)target[pos++]|=nib&15;else target[pos]=nib<<4;
  }
  at+=n;
 }
}
