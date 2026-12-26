// Décor : fumée et braises (WebGL), éclairs et étincelles (canvas), cercles de runes (SVG).
(function () {
  const $ = (id) => document.getElementById(id);
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  let on = true;
  try { const v = localStorage.getItem('poe2-anim'); on = v === null ? !mq.matches : v === '1'; } catch { on = !mq.matches; }

  const BG = `precision highp float;uniform vec2 R;uniform float T;uniform vec2 M;uniform vec3 S;uniform float F;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){s+=a*n(p);p=m*p;a*=.5;}return s;}
void main(){vec2 u=(gl_FragCoord.xy-.5*R)/R.y;vec2 m=(M-.5*R)/R.y;
 vec2 sd=u-S.xy;float sr=length(sd);float wv=S.z<3.?exp(-pow((sr-S.z*1.5)*9.,2.))*exp(-S.z*1.7):0.;u+=normalize(sd+1e-4)*wv*.07;
 vec2 p=u*1.7;float w=fb(p+vec2(T*.03,-T*.05));float s=fb(p+w*1.9+vec2(-T*.02,-T*.07));
 vec3 c=mix(vec3(.022,.019,.021),vec3(.115,.10,.105),smoothstep(.25,.95,s));
 float low=smoothstep(.35,-.6,u.y);c+=vec3(.34,.10,.022)*pow(s,2.2)*low*1.25;
 c+=vec3(.05,.13,.24)*pow(w,3.)*smoothstep(-.1,.6,u.y)*1.1;
 c+=vec3(.30,.17,.075)*exp(-dot(u-m,u-m)*13.)*(.25+s)*.55;
 c+=vec3(.35,.62,1.)*F*(.10+.9*pow(s,2.)*smoothstep(-.5,.6,u.y));c+=vec3(.5,.75,1.2)*wv*.8;
 for(int L=0;L<4;L++){float f=float(L);float z=5.+f*3.5;vec2 q=u*z;q.y-=T*(.55+.16*f);q.x+=sin(q.y*.7+T*.35+f*3.)*.45;vec2 id=floor(q);vec2 g=fract(q)-.5;
  float k=h(id+f*17.3);if(k>.80){vec2 o=(vec2(h(id+3.1),h(id+8.7))-.5)*.6;float d=length((g-o)*vec2(1.,.62));float tw=.45+.55*sin(T*(3.+5.*k)+k*40.);
   c+=vec3(1.4,.48,.11)*(.0016/(d*d+.0011))*tw*smoothstep(.55,-.45,u.y)*(.34-.05*f);}}
 float v=smoothstep(1.25,.25,length(u*vec2(.8,1.)));c*=.35+.65*v;c+=(h(gl_FragCoord.xy+fract(T))-.5)*.012;
 gl_FragColor=vec4(c,1.);}`;

  let gl, u = {}, bg, mx = 0.5, my = 0.35, shock = [0, 0, 9], flash = 0, last = 0, clock = 0, raf = 0;
  function initBg() {
    bg = $('bg');
    gl = bg.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, BG]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error('décor', gl.getProgramInfoLog(p)); gl = null; return; }
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const k of ['R', 'T', 'M', 'S', 'F']) u[k] = gl.getUniformLocation(p, k);
  }
  function size() {
    // La fumée est floue par nature : demi-résolution suffit.
    const k = Math.min(0.6, 900 / Math.max(innerWidth, 1));
    bg.width = Math.max(2, innerWidth * k | 0); bg.height = Math.max(2, innerHeight * k | 0);
    const f = $('fx'), d = Math.min(devicePixelRatio || 1, 1.5);
    f.width = innerWidth * d | 0; f.height = innerHeight * d | 0; f.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
    drawBg();
  }
  function drawBg() {
    if (!gl) return;
    gl.viewport(0, 0, bg.width, bg.height);
    gl.uniform2f(u.R, bg.width, bg.height); gl.uniform1f(u.T, clock + 20);
    gl.uniform2f(u.M, mx * bg.width, (1 - my) * bg.height);
    gl.uniform3f(u.S, shock[0], shock[1], shock[2]); gl.uniform1f(u.F, flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Éclairs et étincelles
  let bolts = [], sparks = [];
  function path(x0, y0, x1, y1, amp) {
    let pts = [[x0, y0], [x1, y1]];
    for (let k = 0; k < 6; k++) {
      const out = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], j = (Math.random() - 0.5) * amp, l = Math.hypot(bx - ax, by - ay) || 1;
        out.push([(ax + bx) / 2 - (by - ay) / l * j, (ay + by) / 2 + (bx - ax) / l * j], pts[i]);
      }
      pts = out; amp *= 0.52;
    }
    return pts;
  }
  const center = (n) => { const r = n.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  function burst(x, y, count, rgb = '140,205,255', force = 1) {
    if (!on) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, v = (60 + Math.random() * 330) * force;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, life: 1, k: 1.1 + Math.random() * 1.6, rgb });
    }
    if (sparks.length > 700) sparks.splice(0, sparks.length - 700);
  }
  function strike(node) {
    if (!on || !node) return;
    const [x, y] = center(node), sx = x + (Math.random() - 0.5) * 340;
    const main = path(sx, -20, x, y, Math.min(260, y * 0.5 + 60));
    bolts.push({ pts: main, life: 1, w: 2.6 });
    for (let i = 0; i < 3; i++) {
      const [bx, by] = main[8 + (Math.random() * (main.length - 20) | 0)];
      bolts.push({ pts: path(bx, by, bx + (Math.random() - 0.5) * 260, by + 50 + Math.random() * 150, 60), life: 0.75, w: 1.1 });
    }
    flash = Math.min(1, flash + 0.5);
    burst(x, y, 26);
  }
  function wave(node) {
    if (!on) return;
    const [x, y] = node ? center(node) : [innerWidth / 2, innerHeight / 2];
    shock = [(x - innerWidth / 2) / innerHeight, (innerHeight / 2 - y) / innerHeight, 0];
    flash = 1;
  }
  let dirty = false;
  function drawFx(dt) {
    if (!bolts.length && !sparks.length && !dirty) return;
    const c = $('fx').getContext('2d');
    c.clearRect(0, 0, innerWidth, innerHeight);
    c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round';
    for (const b of bolts) {
      b.life -= dt * 2.6;
      const a = Math.max(0, b.life) * (0.55 + Math.random() * 0.45);
      c.beginPath(); b.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      for (const [w, col, o] of [[b.w * 9, '50,120,255', 0.1], [b.w * 3.4, '90,170,255', 0.35], [b.w, '235,247,255', 1]]) {
        c.lineWidth = w; c.strokeStyle = `rgba(${col},${a * o})`; c.stroke();
      }
    }
    for (const s of sparks) {
      s.life -= dt * s.k; s.vy += 420 * dt; s.vx *= 1 - 1.4 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      c.lineWidth = 1.7; c.strokeStyle = `rgba(${s.rgb},${Math.max(0, s.life)})`;
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - s.vx * 0.028, s.y - s.vy * 0.028); c.stroke();
    }
    bolts = bolts.filter((b) => b.life > 0); sparks = sparks.filter((s) => s.life > 0);
    dirty = bolts.length + sparks.length > 0;
    if (!dirty) c.clearRect(0, 0, innerWidth, innerHeight);
    c.globalCompositeOperation = 'source-over';
  }

  const ticks = new Set();
  let skip = false;
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    clock += dt; shock[2] += dt; flash *= Math.exp(-dt * 5.5);
    skip = !skip;
    if (!skip || shock[2] < 1.6 || flash > 0.03) drawBg();
    drawFx(dt);
    for (const f of ticks) f(clock, dt);
  }
  function play() {
    cancelAnimationFrame(raf); raf = 0;
    document.documentElement.classList.toggle('still', !on);
    if (on && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); return; }
    bolts = []; sparks = []; dirty = true; drawFx(0); shock[2] = 9; flash = 0; drawBg();
    for (const f of ticks) f(clock, 0);
  }
  function setOn(v) { on = v; try { localStorage.setItem('poe2-anim', v ? '1' : '0'); } catch { /* sans mémoire */ } play(); }

  // Runes inventées, tirées au hasard mais toujours les mêmes.
  function runes(svg) {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const P = [[-1, -1.5], [0, -1.5], [1, -1.5], [-1, 0], [0, 0], [1, 0], [-1, 1.5], [0, 1.5], [1, 1.5]];
    const glyph = () => { let d = 'M0-1.5V1.5'; for (let i = 0; i < 3; i++) { const a = P[rnd() * 9 | 0], b = P[rnd() * 9 | 0]; d += `M${a}L${b}`; } return d; };
    const ring = (r, n, s) => Array.from({ length: n }, (_, i) => `<path d="${glyph()}" transform="rotate(${i * 360 / n}) translate(0 ${-r}) scale(${s})"/>`).join('');
    const marks = (r, n, l) => Array.from({ length: n }, (_, i) => `<path d="M0 ${-r}V${-r - (i % 5 ? l : l * 2)}" transform="rotate(${i * 360 / n})"/>`).join('');
    const star = (r, k, n) => 'M' + Array.from({ length: n }, (_, i) => { const a = i * k * 6.28318 / n - 1.5708; return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }).join('L') + 'Z';
    svg.innerHTML = `<g class="r1"><circle r="190"/><circle r="164"/>${ring(177, 32, 5.2)}</g>
      <g class="r2"><circle r="156"/><path d="${star(156, 3, 8)}"/>${marks(144, 80, -4)}</g>
      <g class="r3"><circle r="112"/><circle r="96"/>${ring(104, 20, 3.6)}</g>`;
  }

  window.FX = { strike, burst, wave, center, setOn, get on() { return on; }, tick: (f) => ticks.add(f) };
  initBg(); size();
  document.querySelectorAll('svg.runes').forEach(runes);
  addEventListener('resize', size);
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; }, { passive: true });
  document.addEventListener('visibilitychange', play);
  addEventListener('load', play);
})();
