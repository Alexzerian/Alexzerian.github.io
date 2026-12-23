export const surfaceWater = `
  uniform float rainTime;

  vec3 rainHash(vec3 c) {
    vec3 v=fract(c*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yxz+33.33);
    return fract((v.xxy+v.yxx)*v.zyx);
  }

  void mist(vec3 p,vec3 n,float px,float damp,inout vec3 normalBend,inout vec2 light) {
    const float pitch=.00565;
    const mat3 axes=mat3(.8,.6,0.,-.48,.64,.6,.36,-.48,.8);
    vec3 q=axes*p/pitch;
    vec3 base=floor(q-.5);
    vec3 lit=normalize(vec3(-.47,.8,.41));
    vec3 hotSpot=(lit-n*dot(n,lit))*.46;
    float aa=min(.00065,px*.49);
    float visibility=1.-smoothstep(.0012,.0039,px);
    for(int i=0;i<8;i++) {
      vec3 cell=base+vec3(i&1,(i>>1)&1,i>>2);
      vec3 seed=rainHash(cell);
      vec3 d=((q-cell-seed)*axes)*pitch;
      float d2=dot(d,d);
      if(d2>.00000799)continue;
      vec3 pick=rainHash(cell.yzx+71.51);
      float density=smoothstep(-.105,.105,damp-pick.x);
      if(density==0.)continue;
      float age=fract(rainTime*(.086+.169*pick.z)+pick.y);
      float life=smoothstep(.0,.043,age)*(1.-smoothstep(.77,1.,age));
      float size=fract(dot(seed,vec3(11.37,17.45,25.41))+floor(rainTime*(.086+.169*pick.z)+pick.y)*.618);
      float radius=(.00037+.00174*size*size)*sqrt(life)*(.84+.16*age);
      if(d2>(radius+aa)*(radius+aa))continue;
      float h=dot(n,d);
      vec3 offset=d-h*n;
      float r=sqrt(max(0.,radius*radius-h*h));
      float coverage=density*life*visibility*smoothstep(.0,px,r*1.85);
      float bead=(1.-smoothstep(r-aa,r+aa,length(offset)))*coverage;
      vec3 slope=offset/max(.0001,r);
      float bright=max(0.,1.-length(slope-hotSpot));
      normalBend+=slope*bead;
      light+=vec2(bead,bead*bright*bright*bright*.83);
    }
  }

  vec4 runoff(vec2 uv, vec2 spacing, float radius, float fall, float salt, float px,float damp) {
    vec2 tile=uv/spacing;
    tile.x+=.137*sin(39.*uv.x+salt)+.087*sin(14.*uv.y+39.*uv.x);
    tile.y+=rainHash(vec3(floor(tile.x),salt,7.71)).y+uv.x*1.86;
    vec2 cell=floor(tile);
    vec3 seed=rainHash(vec3(cell,salt));
    float clock=rainTime*mix(.15,.43,seed.y)+seed.x;
    float age=fract(clock);
    vec3 shape=rainHash(vec3(cell+salt,floor(clock)+salt));
    float life=smoothstep(.0,.076,age)*(1.-smoothstep(.75,1.,age))
      *smoothstep(-.14,.13,damp-fract(19.37*seed.z+shape.x));
    float scale=.255+.745*shape.y*shape.y;
    float full=radius*scale;
    float r=full*sqrt(life)*(.66+.34*smoothstep(.05,.48,age));
    float aa=min(full*.49,.52*px);
    vec2 v=(fract(tile)-.5)*spacing;
    float slide=smoothstep(.07,.76,fract(shape.x+seed.z))*fall;
    float travel=(spacing.y-3.74*full)*slide*(.27+.73*shape.y);
    float start=(shape.z-.5)*(spacing.y-3.74*full-travel)-.5*travel;
    float t=max(0.,(age-.22)/.78);
    float y=start+travel*t*t;
    float drift=.36*full*slide;
    float x=(shape.x-.5)*(spacing.x-3.8*full);
    float dx=v.x-x-drift*sin((v.y-start)*152.+salt);
    float dy=v.y-y;
    vec2 rel=vec2(dx+dy*.083*(seed.z-.5),dy/(.95+.126*seed.x+t*slide*.46));
    float contour=1.-smoothstep(r-aa,r+aa+.00001,length(rel));
    vec2 slope=rel/max(.0001,r);
    float cap=contour*life*smoothstep(0.,px,2.*r);
    float trail=clamp(travel*t*t,.001,.071);
    float weight=smoothstep(-trail,0.,dy)*(1.-smoothstep(-max(.00001,r),0.,dy+.00001));
    float ridge=.85+.19*sin(uv.y*371.+seed.x*23.)+.12*sin(uv.y*823.+seed.z*21.);
    float width=r*(.115+.26*weight)*ridge;
    float film=(1.-smoothstep(width-aa,width+aa+.00001,abs(dx)))*weight*life*slide*sqrt(t);
    float glint=cap*pow(max(0.,1.-length(slope-vec2(-.29,-.32))),3.3);
    float edge=clamp(dx/(width+.0001),-1.,1.);
    float sheen=(.032+.082*(1.-abs(edge+.33)))*ridge;
    return vec4(slope*cap+.63*film*vec2(edge,0.),cap+.43*film,glint+sheen*film);
  }
`;
