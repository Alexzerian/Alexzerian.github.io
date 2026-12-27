// This reader is deliberately for the verified NTSC-U build only. It mounts
// directory entries as read-only regions of a browser File or course package.
export async function indexDisc(iso,reader) {
 const b=2048, names=['/GameFiles.iso'], files=[iso], seen=new Set(), visited=new Set();
 if(!iso||iso.size!==2902425600)throw Error('Choose an unmodified US PS2 disc image of SSX Tricky (SLUS-20326).');
 const chunk=(offset,len)=>{
   if(offset<0||offset+len>iso.size||len<1||len>1048576)throw Error('Invalid ISO directory');
   return new DataView(reader.readAsArrayBuffer(iso.slice(offset,offset+len)));
 };
 const text=(d,i,n)=>new TextDecoder().decode(new Uint8Array(d.buffer,i,n));
 const pvd=chunk(16*b,b);
 if(text(pvd,1,5)!=='CD001'||pvd.getUint8(0)!==1||pvd.getUint16(128,true)!==b)throw Error('Incorrect disc format');
 function visit(d,i,base,depth) {
   const start=d.getUint32(i+2,true)*b,len=d.getUint32(i+10,true);
   if(depth>12||start+len>iso.size||start<16*b||names.length>300||visited.size>50)throw Error('Invalid disc entry');
   if((d.getUint8(i+25)&0x82)===0){
     if(seen.has(base))throw Error('Duplicate disc entry');
     seen.add(base);names.push(base);files.push(iso.region ? iso.region(start,start+len) : iso.slice(start,start+len));return;
   }
   if(visited.has(start))throw Error('Bad directory tree');
   visited.add(start);
   const z=chunk(start,len);
   for(let a=0;a<len;) {
     const size=z.getUint8(a);
     if(size===0){a=(Math.floor(a/b)+1)*b; continue}
     const n=z.getUint8(a+32);
     if(size<33+n||a+size>len)throw Error('Truncated directory');
     if(!(n===1&&z.getUint8(a+33)<2)){
       const name=text(z,a+33,n).replace(/;[0-9]+$/,'').replace(/[.]$/,'');
       if(!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(name)||name.includes('..'))throw Error('Invalid disc name '+name);
       visit(z,a,base+'/'+name,depth+1);
     }
     a+=size;
   }
 }
 visit(pvd,156,'/disc',0);
 const elf=files[names.indexOf('/disc/SLUS_203.26')];
 if(!elf||elf.size>4194304||files.length!==262)throw Error('This build needs SLUS-20326, got '+files.length+' files');
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',reader.readAsArrayBuffer(elf.slice(0,elf.size))));
 if(Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('')!=='494f94e0e4cebf09e282c4747f6426857b770ed0a11dc6568725fe39755bcf66')throw Error('Game version mismatch');
 return {names,files};
}
