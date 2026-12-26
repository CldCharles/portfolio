// La forge : items 3D originaux, dessinés par calcul (raymarching WebGL). Aucune image du jeu.
(function () {
  const COMMON = `precision highp float;
uniform vec2 R; uniform float T; uniform vec2 rot; uniform vec3 gem; uniform float V;
float gE;
float h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r;}
float ell(vec3 p,vec3 r){float k=length(p/r);return (k-1.)*min(r.x,min(r.y,r.z));}
float octa(vec3 p,float s){p=abs(p);return (p.x+p.y+p.z-s)*.577;}
float tor(vec3 p,float a,float b){return length(vec2(length(p.xz)-a,p.y))-b;}
float cyl(vec3 p,float r,float h){return max(length(p.xz)-r,abs(p.y)-h);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec2 G(vec2 a,float d){gE=min(gE,d);return U(a,vec2(d,3.));}
`;
  const MAIN = `
vec3 env(vec3 r){vec3 c=vec3(.025,.024,.03);
 c+=vec3(1.25,.86,.5)*smoothstep(.55,.98,dot(r,normalize(vec3(-.55,.7,.5))));
 c+=vec3(.22,.42,.7)*smoothstep(.45,1.,dot(r,normalize(vec3(.9,.05,-.15))));
 c+=vec3(.5,.2,.08)*smoothstep(.5,1.,dot(r,normalize(vec3(-.3,-.9,.3))));
 return c+vec3(.13,.12,.12)*smoothstep(-.2,.7,r.y);}
void main(){
 vec2 uv=(2.*gl_FragCoord.xy-R)/R.y*V;
 vec3 ro=vec3(0,0,6),rd=normalize(vec3(uv,-6.));
 mat2 ry=r2(rot.x),rx=r2(rot.y);
 ro.yz=rx*ro.yz;rd.yz=rx*rd.yz;ro.xz=ry*ro.xz;rd.xz=ry*rd.xz;
 float t=4.2,glow=0.;vec2 h=vec2(1.,0.);bool hit=false;
 for(int i=0;i<84;i++){gE=9.;h=map(ro+rd*t);glow+=.011/(.02+gE*gE*9.);
  if(h.x<.0016){hit=true;break;}t+=h.x*.78;if(t>8.)break;}
 vec3 col=vec3(0.);float a=0.;
 if(hit){vec3 p=ro+rd*t;vec2 e=vec2(.0018,-.0018);
  vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
  float w=noise(p*7.)*.6+noise(p*19.)*.4;
  float m=h.y;float bump=m==3.?0.:(m==4.?.28:.13);
  n=normalize(n+bump*(vec3(noise(p*17.),noise(p*17.+7.),noise(p*17.+13.))-.5));
  float ao=clamp(.35+map(p+n*.06).x*6.+map(p+n*.18).x*1.8,0.,1.);
  vec3 vn=n,vr=reflect(rd,n);
  vn.xz=vn.xz*ry;vn.yz=vn.yz*rx;vr.xz=vr.xz*ry;vr.yz=vr.yz*rx;
  float fr=pow(1.-max(dot(-rd,n),0.),4.);
  float key=max(dot(vn,normalize(vec3(-.55,.7,.6))),0.),rim=max(dot(vn,normalize(vec3(.9,.1,-.2))),0.);
  vec3 base=vec3(.42,.43,.47);float met=1.;
  if(m==2.)base=vec3(.95,.62,.27);
  if(m==4.){base=vec3(.20,.105,.06);met=.12;}
  if(m==5.){base=vec3(.50,.42,.32);met=.15;}
  base*=mix(.38,1.15,w);
  col=base*(key*vec3(1.25,1.,.78)*mix(.9,.28,met)+rim*vec3(.2,.34,.55)*.5+.05);
  col+=env(vr)*mix(vec3(.12),base*1.7,met)*mix(.5,1.35,w);
  col+=fr*vec3(.22,.32,.46)*.6;col*=ao;
  if(m==3.){float f=.5+.5*sin(p.y*9.+p.x*7.+T*1.7);
   col=gem*(.32+.55*f*max(dot(-rd,n),0.))+env(vr)*.9+gem*fr*1.6;}
  if(m==6.){float lv=.02+.03*sin(p.x*6.+T*2.2);float liq=smoothstep(lv+.02,lv-.02,p.y+.3);
   float sw=noise(vec3(p.xy*5.,T*.5))*.7+noise(vec3(p.xy*11.,-T*.8))*.5;
   col=mix(vec3(.03,.035,.045),gem*(.25+.95*sw),liq)+env(vr)*.75+fr*(gem*.5+.18);}
  a=1.;}
 vec3 g=gem*min(glow*.55,1.1);
 col+=g*(hit?.35:1.);a=max(a,min(max(g.r,max(g.g,g.b)),1.));
 col=col/(1.+col*.32);col=pow(col,vec3(.82));
 gl_FragColor=vec4(min(col,vec3(1.))*(hit?1.:a),a);
}`;

  const SHAPES = {
    bow: [1.42, [0.5, 0.05], `vec2 map(vec3 p){float s=min(abs(p.y)/1.3,1.05),s2=s*s;
 float cx=-.36+.75*s2-.45*s2*s2,sl=(1.5*s-1.8*s2*s)/1.3;vec2 q=vec2((p.x-cx)/sqrt(1.+sl*sl),p.z);
 float th=mix(.105,.028,s);float spk=.05*pow(abs(cos(p.y*7.5)),14.)*smoothstep(.2,.4,s);
 vec2 r=vec2(max(length(q*vec2(1.,.85))-th-spk*smoothstep(.05,-.1,q.x),abs(p.y)-1.3)*.8,1.);
 r=U(r,vec2(max(length(q)-.118-.008*sin(p.y*80.),abs(p.y)-.2)*.8,4.));
 r=U(r,vec2(max(length(q)-th-.045,min(abs(abs(p.y)-.24)-.035,abs(abs(p.y)-.72)-.03))*.8,2.));
 r=U(r,vec2(octa(p-vec3(-.08,sign(p.y)*1.3,0.),.1),2.));
 r=G(r,octa((p-vec3(-.45,0.,.04))*vec3(1.,.6,1.),.12));
 r=G(r,max(length(p.xz-vec2(-.06,0.))-.009,abs(p.y)-1.28));
 r=U(r,vec2(cap(p,vec3(-.62,.0,.12),vec3(.42,.0,.12),.017),5.));
 r=G(r,octa((p-vec3(-.7,0.,.12))*vec3(.45,1.2,1.6),.085));
 r=U(r,vec2(box(p-vec3(.36,0.,.12),vec3(.1,.075*(1.-smoothstep(.2,.5,p.x)*.4),.006)),5.));return r;}`],
    quiver: [1.35, [0.35, 0.1], `vec2 map(vec3 p){p.xy=r2(-.28)*p.xy;p.y+=.08;float R0=.29+.07*p.y;
 vec2 r=vec2((max(length(p.xz)-R0,abs(p.y+.2)-.82)-.02)*.8,4.);
 float rg=min(abs(p.y-.55)-.055,min(abs(p.y+.12)-.035,abs(p.y+.95)-.08));
 r=U(r,vec2(max(length(p.xz)-R0-.055,rg)*.8,2.));
 float a=atan(p.z,p.x);r=U(r,vec2(max(max(length(p.xz)-R0-.045,abs(sin(a*2.))*R0-.03),abs(p.y+.5)-.4)*.7,1.));
 r=G(r,octa((p-vec3(0.,.22,R0+.02))*vec3(1.,.65,1.4),.14));
 for(int i=0;i<5;i++){float f=float(i);vec3 o=vec3(cos(f*1.257)*.16,f*.045,sin(f*1.257)*.16);vec3 q=p-o;
  r=U(r,vec2(cap(q,vec3(0.,.4,0.),vec3(0.,1.12,0.),.016),5.));q.xz=r2(f)*q.xz;
  float w=.085*smoothstep(1.16,.9,q.y);r=U(r,vec2(min(box(q-vec3(0.,1.,0.),vec3(w,.14,.006)),box(q-vec3(0.,1.,0.),vec3(.006,.14,w))),i==2?2.:5.));}
 return r;}`],
    helm: [1.32, [0.45, 0.06], `vec2 map(vec3 p){p.y+=.12;vec3 q=vec3(abs(p.x),p.yz);
 float d=ell(p,vec3(.6,.8,.68));d=min(d,max(ell(p-vec3(0.,-.3,.08),vec3(.55,.62,.66)),p.y));
 d=max(abs(d+.03)-.035,-p.y-.78);
 float eye=box(vec3(q.x-.25,p.y-.06-q.x*.32,p.z-.6),vec3(.17,.05,.4));
 float slit=box(vec3(q.x,p.y+.45,p.z-.6),vec3(.03+.05*smoothstep(-.1,-.8,p.y),.34,.4));
 float br=box(vec3(q.x-.3,mod(p.y+.8,.12)-.06,p.z-.5),vec3(.1,.018,.4));br=max(br,abs(p.y+.5)-.17);
 d=max(d,-min(eye,min(slit,br)));vec2 r=vec2(d*.8,1.);
 float fin=max(abs(p.x)-.03-.02*p.y,max(length(p.yz*vec2(1.,.92)-vec2(.12,-.05))-.86,.25-p.y));r=U(r,vec2(fin*.8,2.));
 float bz=box(vec3(q.x,p.y-.24-q.x*.32,p.z-.58),vec3(.46,.035,.1));r=U(r,vec2(bz*.8,2.));
 vec2 c=vec2(.62,.78);float an=clamp(atan(q.y-c.y,q.x-c.x),-1.75,.35);if(q.x<c.x-.2&&q.y>c.y)an=.35;
 float hh=(an+1.75)/2.1;vec3 hp=vec3(c+.5*vec2(cos(an),sin(an)),-.05-.15*hh);
 r=U(r,vec2((length(q-hp)-mix(.15,.012,hh)-.01*sin(hh*60.))*.75,5.));
 r=G(r,ell(q-vec3(.25,.13,.5),vec3(.14,.045,.06)));r=G(r,octa((p-vec3(0.,.42,.66))*vec3(1.,.6,1.),.09));return r;}`],
    body: [1.32, [0.4, 0.04], `vec2 map(vec3 p){p.y-=.02;vec3 q=vec3(abs(p.x),p.yz);float tp=.86+.2*clamp(p.y,-.7,.7);
 float d=box(vec3(q.x/tp,p.y,p.z),vec3(.34,.66,.12))-.19;d+=.018*smoothstep(.75,1.,abs(sin(p.y*8.5+q.x*2.)))*step(p.y,.12);
 d-=.05*exp(-9.*(pow(q.x-.2,2.)+pow(p.y-.36,2.)))*step(0.,p.z);
 d=max(d,-(length(p-vec3(0.,1.0,.06))-.32));vec2 r=vec2(d*.72,1.);
 r=U(r,vec2(max(d-.03,q.x-.045)*.72,2.));r=U(r,vec2(max(d-.035,abs(p.y+.5)-.07)*.72,4.));
 vec3 n=p-vec3(0.,.77,.03);n.yz=r2(.25)*n.yz;r=U(r,vec2(tor(n,.3,.045),2.));
 for(int i=0;i<3;i++){float f=float(i);vec3 o=q-vec3(.64+.05*f,.62-.19*f,0.);o.xy=r2(.45)*o.xy;
  float s=max(ell(o,vec3(.31-.035*f,.2,.33-.03*f)),-o.y-.05);r=U(r,vec2(s*.75,1.));
  r=U(r,vec2(max(ell(o,vec3(.33-.035*f,.21,.35-.03*f)),abs(o.y+.05)-.022)*.75,2.));}
 r=U(r,vec2((octa((q-vec3(.7,.84,0.))*vec3(1.5,.42,1.5),.15))*.7,1.));
 vec3 b=q-vec3(.23,-.93,.1);b.xy=r2(-.12)*b.xy;r=U(r,vec2((box(b,vec3(.17,.19,.05))-.03)*.8,1.));r=U(r,vec2((box(b+vec3(0.,.19,0.),vec3(.18,.02,.07))-.015)*.8,2.));
 r=U(r,vec2(max(octa((p-vec3(0.,.34,.3))*vec3(1.,.75,1.),.23),-octa((p-vec3(0.,.34,.42))*vec3(1.,.75,1.),.16)),2.));
 r=G(r,octa((p-vec3(0.,.34,.35))*vec3(1.,.75,1.),.15));return r;}`],
    gloves: [1.2, [-0.35, 0.05], `vec2 map(vec3 p){p.xy=r2(.12)*p.xy;p.y+=.02;
 float d=box(p-vec3(0.,.02,0.),vec3(.25,.24,.07))-.08;vec2 r=vec2(d,4.);
 r=U(r,vec2(box(p-vec3(0.,.04,.1),vec3(.24,.2,.05))-.05-.012*sin(p.y*26.),1.));
 for(int i=0;i<4;i++){float f=float(i);float x=-.25+.167*f;float l=.42-.07*abs(f-1.6);
  vec3 a=vec3(x,.3,.02),b=vec3(x*1.18,.34+l*.55,.05),c=vec3(x*1.25,.34+l*1.15,-.02);
  float fg=min(cap(p,a,b,.078),cap(p,b,c,.066));r=U(r,vec2(fg-.006*sin(p.y*42.),1.));
  r=U(r,vec2(octa((p-vec3(x,.3,.16))*vec3(1.,1.,.55),.08)*.8,2.));r=U(r,vec2(octa((p-c-vec3(0.,.07,0.))*vec3(1.6,.6,1.6),.1)*.7,1.));}
 r=U(r,vec2(min(cap(p,vec3(.3,-.08,.03),vec3(.5,.14,.08),.09),cap(p,vec3(.5,.14,.08),vec3(.54,.36,.07),.07)),1.));
 float cr=.25+.24*smoothstep(-.25,-1.05,p.y);float cf=max(length(p.xz*vec2(1.,1.35))-cr,abs(p.y+.62)-.38);r=U(r,vec2(cf*.75,1.));
 r=U(r,vec2(max(length(p.xz*vec2(1.,1.35))-cr-.035,min(abs(p.y+.98)-.045,abs(p.y+.3)-.045))*.75,2.));
 r=U(r,vec2(max(abs(p.x)-.03,max(length(p.xz*vec2(1.,1.35))-cr-.05,abs(p.y+.62)-.35))*.7,2.));
 r=G(r,octa((p-vec3(0.,.02,.2))*vec3(1.,.8,1.),.12));return r;}`],
    boots: [1.18, [-0.45, 0.1], `vec2 map(vec3 p){p.x+=.12;p.y-=.05;float R0=.23+.09*smoothstep(-.3,.95,p.y);
 float sh=max(length((p-vec3(-.12,0.,0.)).xz)-R0,abs(p.y-.2)-.72)-.02;
 float ft=ell(p-vec3(.17,-.67,0.),vec3(.56,.24,.23));ft=max(ft,-p.y-.86);float d=smin(sh,ft,.22);
 vec2 r=vec2(d*.8,4.);r=U(r,vec2(max(d-.045,min(abs(p.y-.88)-.05,min(abs(p.y-.38)-.035,abs(p.y+.12)-.035)))*.75,2.));
 r=U(r,vec2(max(d-.04,max(-p.x-.02,abs(p.y-.33)-.52)+.012*sin(p.y*22.))*.72,1.));
 r=U(r,vec2(max(ft-.045,.36-p.x+.15*p.y)*.75,1.));r=U(r,vec2((box(p-vec3(.17,-.87,0.),vec3(.5,.03,.15))-.03)*.8,1.));
 r=U(r,vec2(octa((p-vec3(.78,-.66,0.))*vec3(.5,1.,1.),.11)*.7,2.));r=U(r,vec2(octa((p-vec3(-.38,-.55,0.))*vec3(.45,1.4,1.4),.1)*.7,2.));
 r=G(r,octa((p-vec3(.2,.62,0.))*vec3(1.,.6,1.),.11));return r;}`],
    belt: [0.66, [0.0, 0.32], `vec2 map(vec3 p){float l=length(vec2(p.x,p.z*1.45))-1.02;
 vec2 r=vec2((length(max(vec2(abs(l)-.03,abs(p.y)-.15),0.))-.015)*.62,4.);
 r=U(r,vec2(length(max(vec2(abs(l)-.045,abs(abs(p.y)-.15)-.012),0.))*.62-.004,2.));
 float a=atan(p.z*1.45,p.x),k=.2618;a=mod(a+k*.5,k)-k*.5;vec3 s=vec3((l+1.02)*cos(a)-1.06,p.y,(l+1.02)*sin(a));r=U(r,vec2(octa(s,.09)*.6,1.));
 vec3 b=p-vec3(0.,0.,.74);float f=max(box(b,vec3(.27,.23,.05))-.035,-box(b,vec3(.17,.14,.3)));r=U(r,vec2(f,2.));
 vec3 c=vec3(abs(b.x)-.36,abs(b.y)-.0,b.z);r=U(r,vec2(octa(c*vec3(.6,1.,1.4),.12)*.8,2.));r=U(r,vec2(octa((vec3(b.x,abs(b.y)-.3,b.z))*vec3(1.,.7,1.4),.1)*.8,2.));
 r=G(r,octa((b-vec3(0.,0.,.05))*vec3(.8,1.,1.),.15));return r;}`],
    amulet: [1.15, [0.35, 0.05], `vec2 map(vec3 p){vec3 q=p-vec3(0.,.38,0.);q.x*=1.08;float a=atan(q.y,q.x),k=.2244,l=length(q.xy);float id=floor((a+k*.5)/k);a=mod(a+k*.5,k)-k*.5;
 vec3 s=vec3(l*cos(a)-.6,l*sin(a),q.z);float al=mod(id,2.);vec2 r=vec2((length(vec2(length(s.yx*vec2(.75,1.))-.045,s.z*mix(1.,.6,al)))-.02)*.75,2.);
 vec3 g=p-vec3(0.,-.5,0.);float dm=abs(g.x)*1.15+abs(g.y)*.8;float fr=max(abs(dm-.37)-.045,abs(g.z)-.06);r=U(r,vec2(fr*.65,2.));
 r=U(r,vec2(max(dm-.35,abs(g.z)-.02)*.65,1.));vec3 m=vec3(abs(g.x)-.36,g.y,g.z);r=U(r,vec2(octa(m*vec3(.55,1.3,1.4),.1)*.7,1.));
 r=U(r,vec2(octa((g+vec3(0.,.56,0.))*vec3(1.4,.55,1.4),.1)*.7,2.));r=U(r,vec2(tor((p-vec3(0.,-.03,0.)).xzy,.07,.025),2.));
 r=G(r,octa(g*vec3(1.15,.8,1.),.24));r=G(r,length(vec3(g.x,g.y+.43,g.z-.05))-.03);return r;}`],
    ring: [1.05, [0.55, 0.22], `vec2 map(vec3 p){vec3 q=p-vec3(0.,-.22,0.);float a=atan(q.y,q.x),l=length(q.xy);
 float th=.1+.05*smoothstep(.2,1.,sin(a));vec2 r=vec2((length(max(abs(vec2(l-.52,q.z))-vec2(th*.45,th*.95),0.))-.035+.012*smoothstep(.5,1.,sin(a*18.))*step(abs(q.z),.06))*.75,2.);
 r=U(r,vec2(max(abs(l-.6)-.012,abs(q.z)-.03)*.8,1.));
 vec3 g=p-vec3(0.,.56,0.);r=U(r,vec2(cyl(g+vec3(0.,.14,0.),.2-.25*(g.y+.14),.05)*.8,2.));
 vec3 c=vec3(abs(g.x),g.y,abs(g.z));r=U(r,vec2(cap(c,vec3(.12,-.16,.12),vec3(.17,.1,.17),.028),2.));r=U(r,vec2(octa((c-vec3(.17,.13,.17))*vec3(1.,.6,1.),.06),2.));
 vec3 w=vec3(abs(p.x)-.33,p.y-.34,p.z);w.xy=r2(.7)*w.xy;r=U(r,vec2(octa(w*vec3(.55,1.3,1.),.11)*.7,1.));
 r=G(r,max(octa(g*vec3(.85,.8,.85),.27),g.y-.17));return r;}`],
    flask: [1.22, [0.4, 0.06], `vec2 map(vec3 p){p.y+=.04;float b=ell(p-vec3(0.,-.42,0.),vec3(.47,.55,.47));float n=max(length(p.xz)-.14,abs(p.y-.28)-.32);float g=smin(b,n,.2);
 gE=min(gE,b+.22);vec2 r=vec2(g*.8,6.);float a=atan(p.z,p.x),k=1.5708;a=mod(a+k*.5,k)-k*.5;
 r=U(r,vec2(max(g-.028,abs(a)*length(p.xz)-.03)*.7,2.));r=U(r,vec2(max(g-.035,min(abs(p.y+.42)-.03,abs(p.y-.1)-.045))*.7,2.));
 r=U(r,vec2(tor(p-vec3(0.,.6,0.),.15,.045),2.));r=U(r,vec2(cyl(p-vec3(0.,.72,0.),.105,.12)-.02,5.));r=U(r,vec2(octa((p-vec3(0.,.94,0.))*vec3(1.,.8,1.),.12)*.8,2.));
 r=U(r,vec2(cyl(p+vec3(0.,.97,0.),.24,.05)-.02,2.));return r;}`],
    charm: [0.95, [0.45, 0.12], `vec2 map(vec3 p){p.y+=.06;float a=atan(p.y,p.x),k=.7854;float s=mod(a+k*.5,k)-k*.5;float o=length(p.xy)*cos(s);
 vec2 r=vec2((max(o-.55,abs(p.z)-.09)-.02+.03*smoothstep(.02,.0,abs(abs(s)-.2)-.02)*step(.3,o)*step(o,.46))*.75,1.);
 r=U(r,vec2(max(abs(o-.55)-.045,abs(p.z)-.13)*.8,2.));r=U(r,vec2(max(abs(length(p.xy)-.27)-.028,abs(p.z)-.14)*.8,2.));
 vec2 v=length(p.xy)*vec2(cos(s),sin(s));r=U(r,vec2(octa(vec3(v.x-.6,v.y,p.z)*vec3(.7,1.,1.),.09)*.7,2.));
 r=U(r,vec2(tor((p-vec3(0.,.74,0.)).xzy,.085,.03),2.));r=G(r,ell(p,vec3(.22,.22,.2)));return r;}`],
    sword: [1.42, [0.4, 0.05], `vec2 map(vec3 p){p.xy=r2(-.22)*p.xy;float w=.13*(1.-.35*smoothstep(-.3,1.,p.y))*smoothstep(1.32,.95,p.y)+.001;
 vec2 r=vec2(max(abs(p.x)/w*.03+abs(p.z)-.03,abs(p.y-.48)-.84)*.6,1.);r=U(r,vec2(max(cap(p,vec3(-.36,-.36,0.),vec3(.36,-.36,0.),.055),-1.),2.));
 vec3 q=vec3(abs(p.x)-.4,p.y+.3,p.z);r=U(r,vec2(octa(q*vec3(1.,.5,1.),.11)*.7,2.));r=U(r,vec2(max(length(p.xz)-.06-.008*sin(p.y*70.),abs(p.y+.7)-.3)*.8,4.));
 r=U(r,vec2(tor((p+vec3(0.,1.1,0.)).xzy,.1,.035),2.));r=G(r,octa(p+vec3(0.,1.1,0.),.1));r=G(r,octa((p-vec3(0.,-.36,.05))*vec3(1.,1.,.8),.1));r=G(r,box(p-vec3(0.,.3,0.),vec3(.008,.5,.034)));return r;}`],
    shield: [1.3, [0.45, 0.05], `vec2 map(vec3 p){float w=.62*sqrt(clamp(1.-pow(max(-p.y-.1,0.)/1.05,2.),0.,1.))+.001;float z=p.z+.28*dot(p.xy,p.xy)*.6;
 float e=max(abs(p.x)-w,max(p.y-.82,-p.y-1.12));vec2 r=vec2(max(e,abs(z)-.05)*.6,1.);r=U(r,vec2(max(abs(e)-.045,abs(z)-.09)*.6,2.));
 r=U(r,vec2(max(e,max(min(abs(p.x),abs(p.y-.12))-.05,abs(z)-.085))*.6,2.));r=U(r,vec2(max(length(p.xy-vec2(0.,.12))-.24,abs(z)-.12)*.6,1.));r=G(r,octa(p-vec3(0.,.12,.1),.2));return r;}`],
  };

  const GLOBE = `precision highp float;uniform vec2 R;uniform float T;uniform vec2 rot;uniform vec3 gem;uniform float V;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+7.;a*=.5;}return s;}
void main(){vec2 u=(2.*gl_FragCoord.xy-R)/R.y*1.02;float r=length(u);if(r>1.){gl_FragColor=vec4(0.);return;}
 float z=sqrt(1.-r*r);vec2 s=u/(1.+z)*1.7;float lv=V*2.12-1.06;
 float y1=lv+(.035*sin(u.x*5.+T*2.1)+.02*sin(u.x*11.-T*3.))*step(.01,V);float y2=lv+.04*sin(u.x*4.-T*1.6+2.);
 float w=fb(s*2.2+vec2(T*.12,-T*.2));w=fb(s*2.4+w*2.4+vec2(-T*.1,T*.16));
 vec3 c=vec3(.018,.016,.02)+gem*.05*(1.-r);
 c=mix(c,gem*.22,smoothstep(.02,-.02,u.y-y2));vec3 q=gem*(.1+1.55*w*w*(.45+z))+vec3(1.,.8,.7)*pow(w,6.)*2.;
 c=mix(c,q,smoothstep(.014,-.014,u.y-y1));c+=gem*1.5*exp(-abs(u.y-y1)*34.)*step(.01,V);
 for(int i=0;i<6;i++){float f=float(i);float k=fract(T*(.09+.03*h(vec2(f,2.)))+h(vec2(f,5.)));vec2 b=vec2((h(vec2(f,9.))-.5)*1.2+.03*sin(T*2.+f),-1.+k*(lv+1.));
  float d=length(u-b)-.018-.014*h(vec2(f,3.));c+=gem*.8*smoothstep(.012,0.,abs(d))*step(.05,V);}
 c*=.45+.75*z;c+=vec3(1.,.93,.85)*.55*smoothstep(.36,0.,length((u-vec2(-.36,.52))*vec2(1.,1.7)));c+=gem*.4*pow(1.-z,3.);
 c+=vec3(.6,.7,.9)*.14*smoothstep(.1,0.,abs(r-.9))*smoothstep(.2,-.9,u.y);
 gl_FragColor=vec4(min(c,1.),1.)*smoothstep(1.,.985,r);}`;

  let gl = null, cv = null;
  const progs = {};
  function init() {
    if (gl) return true;
    cv = document.createElement('canvas');
    gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    par = gl.getExtension('KHR_parallel_shader_compile');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return true;
  }
  let par = null;
  const pending = {};
  function start(name) {
    if (name in progs || pending[name]) return;
    const frag = name === 'globe' ? GLOBE : COMMON + SHAPES[name][2] + MAIN;
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, frag]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    pending[name] = p;
  }
  // Vrai si l'objet peut être dessiné sans figer la page.
  function ready(name) {
    if (!init() || name in progs) return true;
    start(name);
    return !par || gl.getProgramParameter(pending[name], par.COMPLETION_STATUS_KHR);
  }
  function program(name) {
    if (name in progs) return progs[name];
    start(name);
    const p = pending[name];
    delete pending[name];
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('forge', name, gl.getProgramInfoLog(p)); return (progs[name] = null); }
    const u = {};
    for (const k of ['R', 'T', 'rot', 'gem', 'V']) u[k] = gl.getUniformLocation(p, k);
    return (progs[name] = { p, u });
  }
  // Dessine un objet dans un canvas 2D. Renvoie false si la 3D n'est pas disponible.
  function draw(target, name, { time = 0, yaw, pitch, gem, value } = {}) {
    if (!init()) return false;
    const pr = program(name);
    if (!pr || gl.isContextLost()) return false;
    const w = target.width, h = target.height, shape = SHAPES[name];
    if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pr.p);
    gl.uniform2f(pr.u.R, w, h);
    gl.uniform1f(pr.u.T, time);
    gl.uniform2f(pr.u.rot, yaw ?? shape?.[1][0] ?? 0, pitch ?? shape?.[1][1] ?? 0);
    gl.uniform3fv(pr.u.gem, gem);
    gl.uniform1f(pr.u.V, value ?? shape?.[0] ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const c = target.getContext('2d');
    c.clearRect(0, 0, w, h);
    c.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
    return true;
  }

  const BOLT = [0.32, 0.72, 1.25], FIRE = [1.35, 0.46, 0.1];
  function model(slot) {
    const b = slot.base || '';
    const shape = { Helm: 'helm', BodyArmour: 'body', Gloves: 'gloves', Boots: 'boots', Belt: 'belt', Amulet: 'amulet', Ring: 'ring', Flask: 'flask', Trinket: 'charm' }[slot.type]
      || (/quiver/i.test(b) ? 'quiver' : /bow$/i.test(b) ? 'bow' : slot.type === 'Offhand' ? 'shield' : 'sword');
    let gem = slot.unique ? FIRE : BOLT;
    if (shape === 'flask') gem = /mana/i.test(b) ? [0.12, 0.34, 1.3] : [1.25, 0.08, 0.06];
    else if (!slot.unique) {
      if (/sapphire|thawing/i.test(b)) gem = [0.15, 0.4, 1.4];
      if (/amethyst/i.test(b)) gem = [0.85, 0.25, 1.25];
      if (/stone|breach/i.test(b)) gem = [0.75, 0.3, 0.95];
      if (/solar|golden/i.test(b)) gem = [1.3, 0.85, 0.25];
      if (/lunar/i.test(b)) gem = [0.7, 0.85, 1.15];
    }
    return { shape, gem };
  }
  // Icônes fixes, rendues une par une pour ne pas figer la page.
  const cache = new Map(), queue = [];
  let busy = false;
  function pump() {
    if (!queue.length) { busy = false; return; }
    const at = queue.findIndex((j) => ready(j.m.shape));
    if (at < 0) { setTimeout(pump, 40); return; }
    const job = queue.splice(at, 1)[0];
    const { key, m, w, h, targets } = job;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ok = draw(c, m.shape, { gem: m.gem, time: 1.2 });
    cache.set(key, ok ? c : null);
    for (const t of targets) paint(t, cache.get(key));
    setTimeout(pump, 12);
  }
  function paint(t, src) {
    if (src) t.getContext('2d').drawImage(src, 0, 0); 
    t.parentElement?.classList.add(src ? 'forged' : 'noicon');
  }
  function icon(target, slot) {
    const m = model(slot), key = [m.shape, m.gem, target.width, target.height].join();
    if (cache.has(key)) return queueMicrotask(() => paint(target, cache.get(key)));
    const same = queue.find((j) => j.key === key);
    if (same) same.targets.push(target);
    else queue.push({ key, m, w: target.width, h: target.height, targets: [target] });
    if (!busy) { busy = true; setTimeout(pump, 12); }
  }
  window.Forge = { draw, icon, model, ready };
})();
