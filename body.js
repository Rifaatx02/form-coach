// Draws a shaded 3D body from pose points. The body is one smooth surface, computed in a WebGL shader.
// Every bone keeps a fixed length and only its direction comes from the camera, so the body never stretches.

const V = {
  add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a, or = [0, 1, 0]) => { const l = Math.hypot(...a); return l > 1e-5 ? a.map((x) => x / l) : or; },
};
const side = (v, axis) => V.sub(v, axis.map((x) => x * V.dot(v, axis)));

export const MUSCLES = ['chest', 'delts', 'biceps', 'triceps', 'back'];

// pts: 33 MediaPipe points. Returns joint positions with y up and z towards the viewer.
export function rig(pts, { mirror = false, vis = null, grip = 'side' } = {}) {
  const P = (i) => [pts[i].x, -pts[i].y, -pts[i].z];
  const mid = (a, b) => V.add(P(a), P(b)).map((x) => x / 2);
  const seen = (...i) => !vis || i.every((n) => vis[n] > 0.35);

  const U = V.norm(V.sub(mid(11, 12), mid(23, 24)));
  const S = V.norm(side(V.sub(P(11), P(12)), U), [1, 0, 0]);
  const F = V.cross(S, U);
  const at = (x, y, z) => V.add(V.add(S.map((v) => v * x), U, y), F, z);

  const face = V.norm(V.sub(P(0), mid(7, 8)), F);
  const headUp = V.norm(side(V.add(U, V.norm(V.sub(mid(7, 8), mid(11, 12)), U), 0.6), face), U);
  const r = { S, U, F, headF: face, headU: headUp, head: V.add(at(0, 0.6, 0.01), headUp, 0.12) };

  const lying = U[1] < 0.5;
  const legDown = lying ? V.norm(V.add(U.map((x) => -x), [0, -0.3, 0])) : [0, -1, 0];
  for (const [k, sh, s] of [['L', 11, 1], ['R', 12, -1]]) {
    const a = r[k] = {};
    a.sh = at(0.19 * s, 0.465, 0);
    const u = V.norm(V.sub(P(sh + 2), P(sh))), f = V.norm(V.sub(P(sh + 4), P(sh + 2)));
    a.el = V.add(a.sh, u, 0.285);
    a.wr = V.add(a.el, f, 0.25);
    a.hand = V.add(a.wr, f, 0.055);
    // The biceps sits on the side the forearm folds towards. A straight arm uses the front of the body.
    const bend = Math.max(0, 1 - V.dot(u, f)) / 2;
    a.bi = V.norm(V.add(side(f, u), side(F, u), 0.35), F);
    a.flex = Math.min(1, bend * 1.4);
    a.grip = V.norm(side(grip === 'front' ? F : S, f), F);
    a.hip = at(0.092 * s, -0.01, 0);
    const t = seen(sh + 12, sh + 14) ? V.norm(V.sub(P(sh + 14), P(sh + 12))) : legDown;
    const c = seen(sh + 14, sh + 16) ? V.norm(V.sub(P(sh + 16), P(sh + 14))) : lying ? [0, -1, 0] : t;
    a.knee = V.add(a.hip, t, 0.42);
    a.ankle = V.add(a.knee, c, 0.4);
    a.toe = V.add(V.add(a.ankle, V.norm(side(lying ? U.map((x) => -x) : F, c), F), 0.15), c, 0.045);
  }
  if (mirror) {
    const flip = (o) => { for (const v of Object.values(o)) if (Array.isArray(v)) v[0] = -v[0]; else if (typeof v === 'object') flip(v); };
    flip(r);
  }
  return r;
}

const VERT = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv=p; gl_Position=vec4(p,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform vec3 S,U,F,head,headU,headF;
uniform vec3 sh[2],el[2],wr[2],hand[2],grip[2],bi[2],hip[2],knee[2],ankle[2],toe[2];
uniform float flexed[2], redU[2], redF[2], redT, M[5], bench, seat, live, weights;
uniform vec3 tint, glow;
uniform vec4 view; // half width, half height, centre x, centre y
uniform float px, fade;

float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float ell(vec3 p,vec3 r){ float a=length(p/r), b=length(p/(r*r)); return a*(a-1.)/b; }
float limb(vec3 p,vec3 a,vec3 b,float r1,float r2,float bulge){
  vec3 q=p-a, d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.);
  return length(q-d*h)-mix(r1,r2,h)-bulge*sin(3.1416*pow(h,.8));
}
vec3 local(vec3 p){ return vec3(dot(p,S),dot(p,U),dot(p,F)); }

float torso(vec3 p){
  vec3 q=local(p); q.x=abs(q.x);
  float d=ell(q-vec3(0.,.02,-.005),vec3(.148,.115,.1));
  d=smin(d,ell(q-vec3(0.,.19,.002),vec3(.12,.17,.083)),.08);
  d=smin(d,ell(q-vec3(0.,.355,-.005),vec3(.16,.16,.105)),.07);
  d=smin(d,limb(q,vec3(0.,.44,-.01),vec3(.15,.462,-.005),.07,.052,0.),.05);
  d=smin(d,ell(q-vec3(.103,.325,-.035),vec3(.056,.13,.05)),.05);
  d=smin(d,ell(q-vec3(.07,.395,.058),vec3(.094,.066,.037)),.028);
  d=smin(d,limb(q,vec3(.02,.57,-.02),vec3(.135,.495,-.02),.042,.036,0.),.05);
  d=smin(d,ell(q-vec3(.065,-.015,-.06),vec3(.082,.09,.075)),.04);
  // Stomach muscles and the centre line.
  float front=smoothstep(.03,.08,q.z)*smoothstep(.075,.03,q.x)*smoothstep(.05,.1,q.y)*smoothstep(.34,.3,q.y);
  d+=front*(.0035*smoothstep(.012,.0,q.x)+.0028*pow(abs(cos((q.y-.02)*46.)),10.));
  d+=.004*smoothstep(.012,.0,q.x)*smoothstep(-.03,-.08,q.z)*smoothstep(.08,.15,q.y);
  return d;
}
float upperArm(vec3 p,int i){
  vec3 d=el[i]-sh[i];
  float r=limb(p,sh[i],el[i],.047,.036,.004);
  r=smin(r,length(p-sh[i]-d*.1)-.064,.04);
  float f=flexed[i];
  r=smin(r,limb(p,sh[i]+d*.34+bi[i]*.016,sh[i]+d*(.86-.1*f)+bi[i]*.014,.026,.022,.011+.012*f),.018);
  r=smin(r,limb(p,sh[i]+d*.2-bi[i]*.018,sh[i]+d*.72-bi[i]*.014,.028,.02,.012),.02);
  return r;
}
float foreArm(vec3 p,int i){
  float r=limb(p,el[i],wr[i],.036,.025,.009);
  vec3 q=p-hand[i]; vec3 f=normalize(wr[i]-el[i]), g=grip[i], n=cross(f,g);
  r=smin(r,ell(vec3(dot(q,g),dot(q,f),dot(q,n)),vec3(.044,.045,.034)),.02);
  return r;
}
float leg(vec3 p,int i){
  float r=limb(p,hip[i],knee[i],.084,.05,.008);
  vec3 c=ankle[i]-knee[i];
  r=smin(r,limb(p,knee[i],ankle[i],.048,.03,.006),.03);
  vec3 back=normalize(ankle[i]-toe[i]-c*dot(ankle[i]-toe[i],c)/dot(c,c));
  r=smin(r,limb(p,knee[i]+c*.12+back*.014,knee[i]+c*.5+back*.008,.038,.03,.012),.025);
  return smin(r,limb(p,ankle[i],toe[i],.036,.03,0.),.03);
}
vec3 headLocal(vec3 p){ vec3 q=p-head; return vec3(abs(dot(q,cross(headU,headF))),dot(q,headU),dot(q,headF)); }
float headD(vec3 p){
  vec3 q=headLocal(p);
  float d=ell(q-vec3(0.,.02,-.012),vec3(.073,.092,.09));
  d=smin(d,ell(q-vec3(0.,-.055,.022),vec3(.05,.055,.058)),.05);
  d=smin(d,limb(q,vec3(0.,.012,.078),vec3(0.,-.022,.093),.007,.012,0.),.02);
  d=smin(d,-(-ell(q-vec3(.074,-.008,-.008),vec3(.011,.028,.018))),.008);
  d+=.007*exp(-dot(q-vec3(.03,.012,.075),q-vec3(.03,.012,.075))*3000.);
  d+=.003*exp(-pow((q.y+.055)*160.,2.))*smoothstep(.028,.018,q.x)*smoothstep(.04,.07,q.z);
  return d;
}
float neck(vec3 p){ return limb(p,U*.47-F*.012,head-headU*.03-headF*.012,.058,.05,0.); }

float skin(vec3 p){
  float d=smin(smin(torso(p),neck(p),.04),headD(p),.022);
  for(int i=0;i<2;i++){
    float b=limb(p,sh[i],el[i],0.,0.,0.), c=limb(p,el[i],hand[i],0.,0.,0.);
    if(min(b,c)<.2){ float a=smin(upperArm(p,i),foreArm(p,i),.022); d=smin(d,a,.032); }
    else d=min(d,min(b,c)-.09);
    float l=min(limb(p,hip[i],knee[i],0.,0.,0.),limb(p,knee[i],ankle[i],0.,0.,0.));
    if(l<.24) d=smin(d,leg(p,i),.035); else d=min(d,l-.13);
  }
  return d;
}
float bell(vec3 p,int i){
  vec3 q=p-hand[i]; float y=dot(q,grip[i]), r=length(q-grip[i]*y); y=abs(y);
  float bar=max(r-.013,y-.1);
  vec2 w=abs(vec2(r,y-.093))-vec2(.047,.032);
  return min(bar,length(max(w+.008,0.))+min(max(w.x,w.y)+.008,0.)-.008);
}
float gear(vec3 p){
  float d=1e3;
  if(weights>.5&&weights<1.5) d=min(bell(p,0),bell(p,1));
  if(weights>1.5){
    vec3 g=hand[0]-hand[1]; g/=max(length(g),1e-4); vec3 q=p-(hand[0]+hand[1])*.5;
    float y=abs(dot(q,g)), r=length(q-g*dot(q,g)), span=length(hand[0]-hand[1])*.5;
    float plate=max(span+.16,.42), end=weights>2.5?plate+.13:span+.12;
    d=max(r-.013,y-end);
    if(weights>2.5){ vec2 w=abs(vec2(r,y-plate-.045))-vec2(.13,.03); d=min(d,length(max(w+.01,0.))+min(max(w.x,w.y)+.01,0.)-.01); }
  }
  if(bench>.5){ vec3 q=abs(local(p)-vec3(0.,.3,-.17))-vec3(.13,.5,.03); d=min(d,length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.02); }
  if(seat>.5){ vec3 fw=normalize(cross(S,vec3(0.,1.,0.))); vec3 q=abs(vec3(dot(p,normalize(cross(vec3(0.,1.,0.),fw))),p.y+.135,dot(p,fw)-.1))-vec3(.15,.025,.2); d=min(d,length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.02); }
  return d;
}
float map(vec3 p){ return min(skin(p),gear(p)); }

void main(){
  vec3 ro=vec3(view.z,view.w,5.);
  vec3 rd=normalize(vec3(uv*view.xy,-5.));
  vec3 mc=vec3(0.,.15,0.)-ro; float b=dot(mc,rd), h2=dot(mc,mc)-b*b;
  if(h2>1.7){ o=vec4(0.); return; }
  float t=b-sqrt(1.7-h2)+.0, tEnd=b+sqrt(1.7-h2), near=1., tn=t; bool hit=false;
  for(int i=0;i<64;i++){
    float d=map(ro+rd*t);
    if(d<near){ near=d; tn=t; }
    if(d<.0009){ hit=true; break; }
    t+=d*.88; if(t>tEnd) break;
  }
  float cover=hit?1.:1.-smoothstep(0.,px*1.3,near);
  if(cover<=.01){ o=vec4(0.); return; }
  vec3 p=ro+rd*(hit?t:tn);
  vec2 e=vec2(1.,-1.)*.0012;
  vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
  float ao=1.; for(int i=1;i<4;i++){ float s=float(i)*.03; ao-=max(0.,s-map(p+n*s))*(5.5-float(i)); }
  ao=clamp(ao,.25,1.);

  bool isGear=gear(p)<skin(p);
  vec3 c; float spec=.22, shine=22., emit=0.;
  if(isGear){ c=vec3(.075,.07,.07); spec=.7; shine=48.; }
  else {
    float dt=torso(p), du0=upperArm(p,0), du1=upperArm(p,1), df0=foreArm(p,0), df1=foreArm(p,1), dl=min(leg(p,0),leg(p,1)), dh=min(headD(p),neck(p));
    vec4 a=exp(-90.*max(vec4(du0,du1,df0,df1),0.)); vec3 z=exp(-90.*max(vec3(dt,dl,dh),0.));
    float sum=dot(a,vec4(1.))+dot(z,vec3(1.));
    float red=(dot(a,vec4(redU[0],redU[1],redF[0],redF[1]))+z.x*redT)/sum;
    c=mix(vec3(.40,.262,.19),tint,live);
    vec3 q=local(p); q.x=abs(q.x);
    // Worked muscles
    float m=M[0]*smoothstep(.016,-.012,ell(q-vec3(.074,.395,.07),vec3(.092,.066,.05)))*step(dt,.02);
    m=max(m,M[4]*smoothstep(.02,-.015,ell(q-vec3(.085,.33,-.08),vec3(.09,.15,.075)))*step(dt,.02));
    for(int i=0;i<2;i++){ vec3 d=el[i]-sh[i]; float s=dot(p-sh[i],bi[i]); float hh=dot(p-sh[i],d)/dot(d,d);
      float on=smoothstep(.02,.0,i==0?du0:du1);
      m=max(m,M[1]*smoothstep(.026,.0,length(p-sh[i]-d*.1)-.058));
      m=max(m,on*M[2]*smoothstep(-.012,.008,s)*smoothstep(.24,.36,hh)*smoothstep(.98,.86,hh));
      m=max(m,on*M[3]*smoothstep(.016,-.006,s)*smoothstep(.16,.3,hh)*smoothstep(.97,.84,hh)); }
    c=mix(c,glow,clamp(m,0.,1.)*.92); emit=m*.12;
    // Shorts and hair
    float th=2.; for(int i=0;i<2;i++){ vec3 d=knee[i]-hip[i]; if(leg(p,i)<=dl+.0001) th=dot(p-hip[i],d)/dot(d,d); }
    float cloth=0.;
    if(min(min(du0,du1),min(df0,df1))>.006){ if(dl<dt) cloth=smoothstep(.62,.61,th); else cloth=smoothstep(.066,.06,q.y)*step(dh,9.); if(q.y>.075&&dt<=dl) cloth=0.; }
    if(dh>.03||cloth>0.) { c=mix(c,vec3(.045,.045,.055),cloth); spec=mix(spec,.05,cloth); }
    if(headD(p)<.006){ vec3 h=headLocal(p); float hair=smoothstep(-.004,.004,h.y-(.022+.62*max(h.z,-.05)+.1*h.x)); c=mix(c,vec3(.05,.035,.03),hair); spec=mix(spec,.12,hair); }
    c=mix(c,vec3(.95,.07,.04),smoothstep(.15,.75,red)*(1.-cloth)); emit=max(emit,red*.22);
  }
  vec3 v=-rd, key=normalize(vec3(-.55,.75,.75)), fill=normalize(vec3(.8,.15,.5));
  float k=max(dot(n,key),0.), f=max(dot(n,fill),0.), w=k*.8+.2*max(dot(n,key)*.5+.5,0.);
  float rim=pow(1.-max(dot(n,v),0.),3.)*smoothstep(-.3,.6,n.x+n.y*.4);
  vec3 col=c*(w*vec3(1.7,1.52,1.32)+f*vec3(.16,.2,.28)+vec3(.07,.07,.085))*ao;
  col+=spec*pow(max(dot(n,normalize(key+v)),0.),shine)*vec3(1.,.95,.88)*ao;
  col+=rim*mix(vec3(.75,.6,.45),c*1.6+.12,.6)*.75+c*emit;
  col=pow(col/(1.+col*.32),vec3(.4545));
  float alpha=cover*mix(1.,smoothstep(-1.,-.62,uv.y),fade);
  o=vec4(col*alpha,alpha);
}`;

let gl, loc, box, failed = false;
function setup() {
  if (gl || failed) return !!gl;
  box = document.createElement('canvas');
  const g = box.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!g) { failed = true; return false; }
  const prog = g.createProgram();
  for (const [type, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, FRAG]]) {
    const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); g.attachShader(prog, s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(s));
  }
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) { failed = true; console.error(g.getProgramInfoLog(prog)); return false; }
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const a = g.getAttribLocation(prog, 'p'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  const cache = {};
  loc = (n) => (cache[n] ??= g.getUniformLocation(prog, n));
  box.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; });
  gl = g;
  return true;
}

// Detail drops by itself if the phone cannot keep up.
let detail = 1.6, slow = 0, last = 0;
export function pace(now) {
  const d = now - last; last = now;
  if (d > 300) return;
  slow += ((d > 40 ? 1 : 0) - slow) * 0.04;
  if (slow > 0.6 && detail > 0.7) { detail *= 0.75; slow = 0; }
}

/* opts: red: ['L.upper', 'torso', ...], live: 0..1, muscles: ['chest'], bench, weights,
   bottom / top: visible height range in metres, fade: soften the bottom edge */
export function drawBody(canvas, r, { red = [], live = 0, muscles = [], bench = false, seat = false, gear = 'bells', pin = null, wide = 0.8, bottom = -0.55, top = 1.22, x = 0, fade = 1 } = {}) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (!cw || !ch || !setup()) return !failed;
  const q = Math.min(detail, devicePixelRatio || 1);
  const w = Math.max(1, Math.round(cw * q)), h = Math.max(1, Math.round(ch * q));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  if (box.width < w || box.height < h) { box.width = Math.max(box.width, w); box.height = Math.max(box.height, h); }
  const g = gl;
  g.viewport(0, 0, w, h);
  const u3 = (n, v) => g.uniform3fv(loc(n), v), u1 = (n, v) => g.uniform1fv(loc(n), v);
  for (const n of ['S', 'U', 'F', 'head', 'headU', 'headF']) u3(n, r[n]);
  for (const n of ['sh', 'el', 'wr', 'hand', 'grip', 'bi', 'hip', 'knee', 'ankle', 'toe']) u3(n, [...r.L[n], ...r.R[n]]);
  u1('flexed', [r.L.flex, r.R.flex]);
  const on = (p) => (red.includes(p) ? 1 : 0);
  u1('redU', [on('L.upper'), on('R.upper')]); u1('redF', [on('L.fore'), on('R.fore')]);
  u1('redT', [on('torso')]); u1('M', MUSCLES.map((m) => (muscles.includes(m) ? 1 : 0)));
  u1('bench', [bench ? 1 : 0]); u1('live', [live]); u1('seat', [seat ? 1 : 0]); u1('weights', [{ none: 0, bells: 1, bar: 2, barbell: 3 }[gear]]); u1('fade', [fade]);
  u3('tint', [0.05, 0.52, 0.2]); u3('glow', [1, 0.42, 0.03]);
  const hh = Math.max((top - bottom) / 2, (wide * h) / w), hw = (hh * w) / h;
  // With pinned hands (pull-ups, dips, push-ups) the body moves and the hands stay in place.
  const lift = pin === null ? 0 : (r.L.hand[1] + r.R.hand[1]) / 2 - pin;
  g.uniform4f(loc('view'), hw, hh, x, bottom + hh + lift);
  u1('px', [(2 * hh) / h]);
  g.drawArrays(g.TRIANGLES, 0, 3);
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, w, h);
  c.drawImage(box, 0, box.height - h, w, h, 0, 0, w, h);
  return true;
}
