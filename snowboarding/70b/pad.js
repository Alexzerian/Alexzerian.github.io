// Process short taps at the next game poll. A release separates successive
// presses. Keeping four edges prevents a long backlog during loading screens.
export class PadQueue {
 constructor(){this.reset()}
 reset(){this.current=[255,255,128,128,128,128];this.edges=[]}
 feed(sample){
  const buttons=p=>65535^(p[0]|p[1]<<8);
  const prev=buttons(this.current),next=buttons(sample);
  if(prev!==next){
   if(this.edges.length&&prev&&(prev&next)===prev)this.edges[this.edges.length-1]=sample;
   else{if(this.edges.length>=4)this.edges.shift();this.edges.push(sample)}
  }
  this.current=sample;
 }
 poll(){
  if(!this.edges.length)return this.current;
  const next=this.edges.shift();
  return this.edges.length?next:this.current;
 }
}
