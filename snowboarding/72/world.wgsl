// SSX compact materials v1
// One invocation owns one CT24/Z24 pixel. Each tile visits its submissions
// in GS order, including equal-depth fragments and transparent overlaps.
@group(0) @binding(0) var<storage,read> data: array<u32>;
@group(0) @binding(1) var<storage,read_write> dst: array<u32>;
fn val(i:u32)->f32 {return bitcast<f32>(data[i]);}
fn pair(i:u32)->vec2f {return vec2f(val(i),val(i+1u));}
fn rgba(x:u32)->vec4u {
    return vec4u(x,x>>8u,x>>16u,x>>24u)&vec4u(255u);
}
fn rgb(c:vec3u)->u32 {
    return c.x|(c.y<<8u)|(c.z<<16u);
}
fn alphaPass(test:u32,a:u32)->bool {
    if((test&1u)==0u){return true;}
    let op=(test>>1u)&7u;
    let v=(test>>4u)&255u;
    switch op {
        case 0u: {return false;}
        case 1u: {return true;}
        case 2u: {return a<v;}
        case 3u: {return a<=v;}
        case 4u: {return a==v;}
        case 5u: {return a>=v;}
        case 6u: {return a>v;}
        default: {return a!=v;}
    }
}
fn wrapCoord(c:i32,extent:u32,mode:u32,region:u32)->u32 {
    if(mode==0u){return u32(c)&(extent-1u);}
    if(mode==1u){return u32(clamp(c,0,i32(extent)-1));}
    let lo=region&65535u;
    let hi=region>>16u;
    if(mode==2u){return u32(min(max(c,i32(lo)),i32(hi)));}
    return (u32(c)&lo)|hi;
}
// Native WebGPU division can miss a texel by one ulp. For normal values,
// compare the estimated quotient times the denominator against the exact
// scaled numerator. The products are 48-bit, but the residual is tiny
// (at most a few ulps), so modulo 2^32 subtraction is exact here.
fn divideRounded(a:f32,b:f32)->f32 {
    let guess=a/b;
    let num=bitcast<u32>(a);
    let den=bitcast<u32>(b);
    let ma=(num&0x7fffffu)|0x800000u;
    let mb=(den&0x7fffffu)|0x800000u;
    let ea=(num>>23u)&255u;
    let eb=(den>>23u)&255u;
    let shift=select(23u,24u,ma<mb);
    let exponent=ea+150u-eb-shift;
    if(ea==0u||eb==0u||ea==255u||eb==255u||exponent==0u||exponent>=255u){return guess;}
    let estimate=bitcast<u32>(guess);
    let m=(estimate&0x7fffffffu)-((exponent-1u)<<23u);
    let r=i32((ma<<shift)-m*mb);
    // A halfway tie would require mb divisible by 2^(shift+1).
    let steps=(u32(abs(r))+(mb>>1u))/mb;
    return bitcast<f32>(select(estimate-steps,estimate+steps,r>=0));
}
// Apply the captured palette to each neighbor before bilinear filtering.
fn atlasColor(base:u32,offset:u32)->vec4u {
    if((base&0x80000000u)==0u){return rgba(data[base+offset]);}
    let start=base&0x7fffffffu;
    let indices=data[start+256u+(offset>>2u)];
    return rgba(data[start+((indices>>((offset&3u)*8u))&255u)]);
}
fn texel(b:u32,attr:u32,spec:u32,flags:u32,w:vec3f,pixel:vec2u)->vec4u {
    let base=data[spec+0u];
    let dim=data[spec+1u];
    let modes=data[spec+2u];
    let width=dim&65535u;
    let height=dim>>16u;
    let wu=modes&3u;
    let wv=(modes>>2u)&3u;
    let ru=data[spec+3u];
    let rv=data[spec+4u];
    var uv:vec2f;
    if((flags&128u)!=0u){
        let start=pair(b);
        let extent=pair(b+2u);
        let center=(vec2f(pixel)-start)+vec2f(0.5);
        let t=vec2f(divideRounded(center.x,extent.x),divideRounded(center.y,extent.y));
        let a0=pair(attr+4u);
        let a1=pair(attr+6u);
        uv=a0+(a1-a0)*t;
        if((flags&64u)!=0u){
            uv=vec2f(clamp(vec2i(uv*16.0+vec2f(0.5)),vec2i(0),vec2i(65535)))*0.0625;
        }
    }else{
        let st=pair(attr+4u)*w.x+pair(attr+7u)*w.y+pair(attr+10u)*w.z;
        if((flags&64u)!=0u){
            uv=vec2f(vec2i(st)&vec2i(65535))*0.0625;
        }else{
            let q=val(attr+6u)*w.x+val(attr+9u)*w.y+val(attr+12u)*w.z;
            var invQ=1.0;
            if(abs(q)>1.0e-8){invQ=divideRounded(1.0,q);}
            uv=(st*invQ)*vec2f(f32(width),f32(height));
        }
    }
    if((flags&32u)==0u){
        let x=wrapCoord(i32(uv.x),width,wu,ru);
        let y=wrapCoord(i32(uv.y),height,wv,rv);
        return atlasColor(base,y*width+x);
    }
    let p=uv-vec2f(0.5);
    let c=vec2i(floor(p));
    let f=p-vec2f(c);
    let x0=wrapCoord(c.x,width,wu,ru);
    let x1=wrapCoord(c.x+1,width,wu,ru);
    let y0=width*wrapCoord(c.y,height,wv,rv);
    let y1=width*wrapCoord(c.y+1,height,wv,rv);
    let a=vec4f(atlasColor(base,y0+x0));
    let d=vec4f(atlasColor(base,y0+x1));
    let e=vec4f(atlasColor(base,y1+x0));
    let h=vec4f(atlasColor(base,y1+x1));
    let top=a+(d-a)*f.x;
    let bot=e+(h-e)*f.x;
    let filtered=top+(bot-top)*f.y;
    return (vec4u(filtered+filtered)+vec4u(1u))>>vec4u(1u);
}
fn combine(v:vec4u,t:vec4u,flags:u32)->vec4u {
    let tfx=(flags>>10u)&3u;
    let modulated=(t*v)>>vec4u(7u);
    var c=modulated.rgb+vec3u(select(0u,v.a,tfx>=2u));
    if(tfx==1u){c=t.rgb;}
    var a=v.a;
    if((flags&512u)!=0u){
        a=select(t.a+select(0u,v.a,tfx==2u),modulated.a,tfx==0u);
    }
    return min(vec4u(c,a),vec4u(255u));
}
fn pick(op:u32,src:vec3i,old:vec3i)->vec3i {
    if(op==0u){return src;}
    if(op==1u){return old;}
    return vec3i(0);
}

// Two 32-bit words hold an unsigned integer and its 32 fractional bits.
// Split the two 24-bit factors into 16-bit halves. Each cross product
// fits in a uint, including the sum of the two middle products.
fn add64(a:vec2u,b:vec2u)->vec2u {
    let low=a.x+b.x;
    return vec2u(low,a.y+b.y+select(0u,1u,low<a.x));
}
fn product(z:u32,w:f32)->vec2u {
    let bits=bitcast<u32>(w);
    let mant=0x800000u|(bits&0x7fffffu);
    let exponent=(bits>>23u)&255u;
    if (exponent<=70u || z==0u) {return vec2u(0u);}
    let p=(z&65535u)*(mant&65535u);
    let mid=(z>>16u)*(mant&65535u)+(mant>>16u)*(z&65535u);
    let mul=add64(vec2u(p,(z>>16u)*(mant>>16u)),vec2u(mid<<16u,mid>>16u));
    var result=mul;
    if(exponent>118u) {
        let s=exponent-118u;
        result=vec2u(mul.x<<s,(mul.y<<s)|(mul.x>>(32u-s)));
    } else if(exponent<118u) {
        let s=118u-exponent;
        if(s>=32u){result=vec2u(mul.y>>(s-32u),0u);}
        else {result=vec2u((mul.x>>s)|(mul.y<<(32u-s)),mul.y>>s);}
    }
    if((bits>>31u)!=0u) {result=add64(~result,vec2u(1u,0u));}
    return result;
}
fn depth24(z:vec3f,w:vec3f)->u32 {
    let a=product(u32(z.x),w.x);
    let b=product(u32(z.y),w.y);
    let c=product(u32(z.z),w.z);
    let sum=add64(add64(a,b),add64(c,vec2u(0x80000000u,0u)));
    // The rasterizer accepts small negative edge weights. On those edges
    // truncate toward zero to match the CPU cast, even below zero depth.
    return sum.y+select(0u,1u,i32(sum.y)<0&&sum.x!=0u);
}

// 64x32 pixels per GS page. Z24 uses the same columns and XORs the
// block number with 24 (1536 words). The upper byte belongs to other GS data.
fn colorWord(x:u32,y:u32)->u32 {
    return (((y>>5u)*8u+(x>>6u))*2048u) | (x&1u) | ((y&1u)<<1u) |
           ((x&6u)<<1u) | ((y&6u)<<3u) | ((x&8u)<<3u) | ((y&8u)<<4u) |
           ((x&16u)<<4u) | ((y&16u)<<5u) | ((x&32u)<<5u);
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id:vec3u,@builtin(workgroup_id) wg:vec3u){
    let bin=wg.x+64u*wg.y;
    // Bit 30 denotes the compact browser stream. Legacy linear and raw
    // 36-word captures retain their original offsets.
    let compact=(data[0]&0x40000000u)!=0u;
    let rawPages=(data[0]&0x80000000u)!=0u;
    let ci=select(2u*(id.x+512u*id.y),colorWord(id.x,id.y),rawPages);
    let zi=select(ci+1u,229376u+(ci^1536u),rawPages);
    let initialColor=dst[ci];
    let initialDepth=dst[zi];
    var color=initialColor&0xffffffu;
    var depth=initialDepth&0xffffffu;
    let end=data[bin+1u];
    for(var j=data[bin]&0x3fffffffu;j<end;j++){
        let start=data[j];
        let rangeBase=select(start+10u,start,compact);
        let xRange=data[rangeBase];
        let yRange=data[rangeBase+1u];
        if(id.x<(xRange&65535u)||id.x>(xRange>>16u)||
           id.y<(yRange&65535u)||id.y>(yRange>>16u)){continue;}
        let b=select(start,start+3u,compact);
        let material=select(start+12u,data[start+2u],compact);
        let flags=data[material];
        let sprite=(flags&128u)!=0u;
        let method=(flags>>12u)&3u;
        var w=vec3f(1.0,0.0,0.0);
        var z=data[b+select(6u,4u,compact&&sprite)];
        if((flags&128u)==0u){
            let x=(f32(id.x)+0.5)-val(b+4u);
            let y=(f32(id.y)+0.5)-val(b+5u);
            let inv=val(b+9u);
            w.x=(val(b)*x+val(b+1u)*y)*inv;
            w.y=(val(b+2u)*x+val(b+3u)*y)*inv;
            w.z=1.0-w.x-w.y;
            if(min(w.x,min(w.y,w.z)) < -0.0001){continue;}
            z=depth24(vec3f(val(b+6u),val(b+7u),val(b+8u)),w);
        }
        if(method==0u||(method>=2u&&(z<depth||(method==3u&&z==depth)))){continue;}
        let attr=select(start+16u,b+select(10u,3u,sprite),compact);
        let spec=select(start+29u,material+4u,compact);
        var shade=rgba(data[attr+2u]);
        if((flags&2u)!=0u){
            let v=vec4f(rgba(data[attr+0u]))*w.x+vec4f(rgba(data[attr+1u]))*w.y+vec4f(shade)*w.z;
            shade=vec4u(clamp(v,vec4f(0.0),vec4f(255.0)));
        }
        if((flags&1u)!=0u){shade=combine(shade,texel(b,attr,spec,flags,w,id.xy),flags);}
        let test=data[material+1u];
        let fail=(test>>12u)&3u;
        let accepted=alphaPass(test,shade.a);
        if((accepted||fail==2u)&&(flags&256u)==0u){depth=z&0xffffffu;}
        if(!accepted&&(fail&1u)==0u){continue;}
        var c=shade.rgb;
        if((flags&4u)!=0u){
            let f=vec3f(rgba(data[attr+3u]).xyz);
            let fog=f.x*w.x+f.y*w.y+f.z*w.z;
            let k=u32(clamp(fog,0.0,255.0));
            c=((c*k)>>vec3u(8u))+((rgba(data[material+3u]).rgb*(255u-k))>>vec3u(8u));
        }
        if((flags&8u)!=0u&&((flags&16u)==0u||(shade.a&128u)!=0u)){
            let old=vec3i(rgba(color).rgb);
            let src=vec3i(c);
            let blend=data[spec+5u];
            let a=pick(blend&3u,src,old);
            let sub=pick((blend>>2u)&3u,src,old);
            let mode=(blend>>4u)&3u;
            let factor=i32(select(select((blend>>8u)&255u,128u,mode==1u),shade.a,mode==0u));
            let add=pick((blend>>6u)&3u,src,old);
            c=vec3u(clamp((((a-sub)*factor)>>vec3u(7u))+add,vec3i(0),vec3i(255)));
        }
        let bits=data[material+2u];
        color=(rgb(c)&~bits)|(color&bits);
    }
    dst[ci]=(initialColor&0xff000000u)|(color&0xffffffu);
    dst[zi]=(initialDepth&0xff000000u)|(depth&0xffffffu);
}
