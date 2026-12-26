// The opening: a language model writing the name.
//
// A cloud of points unfolds from its centre: an embedding space, each point a
// token, tokens of related meaning gathered in clusters. Then the model
// generates, one token at a time, at the uneven pace of a model streaming its
// answer: the chosen cluster flares with two runners-up, and its points fly
// out to write that token ("Max", "ence", " Deb", "es", …) exactly where the
// real title stands; the cluster empties as they leave. Each token, once
// formed, gives way to the page's own title, uncovered token by token where it
// already is, so nothing is swapped at the end. Then the focus moves off the
// cloud and onto the title, and the cloud melts away into blur; only once it
// is gone do the portrait and then the frame (navbar and scroll hint, side
// nav) come in, softly, each from the edge it lives on.
//
// Rendered in WebGL: ink points with a soft halo on the page's background,
// depth of field, pink for what is active.
//
// Played once per tab, on 'intro-ready' (Layout), in the same task in which
// Layout lifts `is-loading`. Not played for a visit that has already seen it,
// a page reloaded part-way down, or a reader who prefers reduced motion: the
// hero's CSS reveals then take over as usual.

export const PINK = [236, 72, 153];
const K = 36; // clusters

export const clamp = (x) => Math.min(1, Math.max(0, x));
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
export const gauss = () => {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

function pageBg() {
  for (const n of [document.body, document.documentElement]) {
    const m = getComputedStyle(n).backgroundColor.match(/[\d.]+/g);
    if (m && (m.length < 4 || +m[3] > 0)) return m.slice(0, 3).map(Number);
  }
  return document.documentElement.classList.contains("dark") ? [18, 18, 18] : [247, 246, 243];
}

// ---------------------------------------------------------------------------
// The title as points, cut into tokens.
//
// Each character is drawn where the page has laid it out (its Range rect), so
// the points land exactly on the real glyphs. Returns the points in clip
// space, centred on the block ([x, y, size, role]), the token of each, each
// token's box on screen, and the block's centre.

export function sampleTitle(block, small) {
  const W = window.innerWidth, H = window.innerHeight, aspect = W / H;
  const br = block.getBoundingClientRect();
  const pad = 12, k = 2;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil((br.width + 2 * pad) * k);
  cv.height = Math.ceil((br.height + 2 * pad) * k);
  const cx = cv.getContext("2d", { willReadFrequently: true });
  cx.scale(k, k);
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  // Rough sub-word tokens, as a language model would cut the text: short words
  // whole, longer ones in two or three pieces ("Max|ence", "Deb|es"). The
  // token and whether it is the role are written into the pixel's colour, to
  // be read back with the shape.
  let tok = -1;
  const tokBox = [];
  for (let node; (node = walker.nextNode()); ) {
    const parent = node.parentElement, cs = getComputedStyle(parent);
    cx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const role = !!parent.closest("p");
    const text = node.textContent;
    // Where the page sets the baseline of this text's first line: an empty
    // inline block stands on it.
    const mark = document.createElement("span");
    mark.style.cssText = "display:inline-block;width:0;height:0";
    parent.insertBefore(mark, node);
    const base0 = mark.getBoundingClientRect().bottom;
    mark.remove();
    let top0 = null;
    const cuts = new Set();
    for (const m of text.matchAll(/\S+/g)) {
      const L = m[0].length;
      cuts.add(m.index);
      if (L > 8) { cuts.add(m.index + Math.round(L / 3)); cuts.add(m.index + Math.round((2 * L) / 3)); }
      else if (L > 4) cuts.add(m.index + (L <= 5 ? 3 : L - 4));
    }
    for (let i = 0; i < text.length; i++) {
      if (cuts.has(i)) tok++;
      if (!text[i].trim()) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r) continue;
      const t = Math.max(0, tok);
      cx.fillStyle = `rgb(${role ? 0 : 255},${role ? 255 : 0},${Math.min(255, t * 16 + 8)})`;
      const b = tokBox[t] || (tokBox[t] = { left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      b.left = Math.min(b.left, r.left); b.right = Math.max(b.right, r.right);
      b.top = Math.min(b.top, r.top); b.bottom = Math.max(b.bottom, r.bottom);
      // On the page's own baseline, brought to a whole pixel of the screen as
      // the page does when it paints: any less and the title visibly shifts
      // when it takes over from its points.
      if (top0 === null) top0 = r.top;
      const px = window.devicePixelRatio || 1;
      const base = Math.round((base0 + r.top - top0) * px) / px;
      cx.fillText(text[i], r.left - br.left + pad, base - br.top + pad);
    }
  }
  const d = cx.getImageData(0, 0, cv.width, cv.height).data;
  const filled = [];
  for (let i = 0; i < cv.width * cv.height; i++) if (d[i * 4 + 3] > 140) filled.push(i);
  const ccx = ((br.left + br.width / 2) / W) * 2 - 1, ccy = 1 - ((br.top + br.height / 2) / H) * 2;
  const N = Math.min(filled.length, small ? 7000 : 15000);
  const pts = [], toks = [];
  for (let n = 0; n < N; n++) {
    const i = filled[Math.floor(Math.random() * filled.length)];
    const sx = (i % cv.width + Math.random()) / k - pad + br.left;
    const sy = (Math.floor(i / cv.width) + Math.random()) / k - pad + br.top;
    const role = d[i * 4 + 1] > d[i * 4] ? 1 : 0;
    pts.push([((sx / W) * 2 - 1 - ccx) * aspect, 1 - (sy / H) * 2 - ccy, 2.8 + Math.random() * 1.6, role]);
    toks.push(Math.floor(d[i * 4 + 2] / 16));
  }
  return { pts, toks, tokBox, center: [ccx, ccy] };
}

// ---------------------------------------------------------------------------
// Shaders. Every vertex is aFrom(3) aTo(3) aInfo(4).

// The cloud. aInfo: start time, size, cluster (-1 for none), unused. A start
// time of -1e6 marks the dust, which is there from the first frame and takes
// no part in the unfolding.
const CLOUD_VS = `
attribute vec3 aFrom;attribute vec3 aTo;attribute vec4 aInfo;
uniform float uT,uRot,uTilt,uCam,uAspect,uFocus,uScale,uDof,uDpr,uDur;
uniform float uHot[${K}];uniform float uGone[${K}];
varying float vA;varying float vPink;
void main(){
  float k=clamp((uT-aInfo.x)/uDur,0.,1.);
  k=k<.5?4.*k*k*k:1.-pow(-2.*k+2.,3.)/2.;
  float own=step(-1e5,aInfo.x);
  vec3 p=mix(aFrom,aTo,k);
  float c=cos(uRot),s=sin(uRot);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  float ct=cos(uTilt),st=sin(uTilt);p=vec3(p.x,ct*p.y-st*p.z,st*p.y+ct*p.z);
  float z=uCam-p.z;
  if(z<.08){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vA=0.;vPink=0.;return;}
  float f=1.7/z;
  vec2 xy=vec2(p.x*f*uScale/uAspect,p.y*f*uScale);
  gl_Position=vec4(xy,0.,1.);
  float hot=0.,gone=0.;
  for(int i=0;i<${K};i++){if(float(i)==aInfo.z){hot=uHot[i];gone=uGone[i];}}
  float blur=abs(z-uFocus)*uDof;
  float grow=1.+blur*2.2;
  gl_PointSize=clamp(aInfo.y*(1.+.8*hot)*uDpr*f*grow,1.,140.);
  vA=(1./(grow*grow))*smoothstep(.08,.5,z)*(1.+.6*hot)*(1.-.85*gone)*mix(1.,smoothstep(0.,.35,k),own);
  vPink=hot;
}`;

// The text's points: they leave the cloud (projected with the cloud's camera)
// and land on the title (given in clip space), so the two motions blend; once
// landed they fade, the real title taking over. aInfo: start time, size on
// landing, unused, size in the cloud.
const TEXT_VS = `
attribute vec3 aFrom;attribute vec3 aTo;attribute vec4 aInfo;
uniform float uT,uRot,uTilt,uCam,uAspect,uFocus,uScale,uDof,uDpr,uFly;
varying float vA;varying float vPink;
void main(){
  float k=clamp((uT-aInfo.x)/uFly,0.,1.);
  k=k<.5?4.*k*k*k:1.-pow(-2.*k+2.,3.)/2.;
  vec3 p=aFrom;
  float c=cos(uRot),s=sin(uRot);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);
  float ct=cos(uTilt),st=sin(uTilt);p=vec3(p.x,ct*p.y-st*p.z,st*p.y+ct*p.z);
  float z=max(uCam-p.z,.3);
  float f=1.7/z;
  vec2 a=vec2(p.x*f*uScale/uAspect,p.y*f*uScale);
  vec2 q=mix(a,aTo.xy,k)+vec2(0.,.05*sin(3.14159*k));
  gl_Position=vec4(q,0.,1.);
  float grow=1.+abs(z-uFocus)*uDof*2.2*(1.-k);
  gl_PointSize=clamp(mix(aInfo.w*f*grow,aInfo.y,k)*uDpr,1.,140.);
  float pre=smoothstep(aInfo.x-240.,aInfo.x-40.,uT);
  vA=pre*mix(1./(grow*grow),1.,k)*(1.-smoothstep(aInfo.x+uFly*.97,aInfo.x+uFly+190.,uT));
  vPink=1.-smoothstep(.35,1.,k);
}`;

export const FS = `
precision mediump float;
varying float vA;varying float vPink;
uniform vec3 uInk;uniform vec3 uPink;uniform float uFade;uniform float uHalo;uniform float uCore;uniform float uGain;
void main(){
  float r=length(gl_PointCoord-.5)*2.;
  float a=exp(-r*r*7.)*uHalo+smoothstep(uCore,uCore*.35,r);
  a*=min(vA*uGain,1.)*uFade*smoothstep(1.,.85,r);
  vec3 col=mix(uInk,uPink,clamp(vPink,0.,1.));
  gl_FragColor=vec4(col*a,a);
}`;

// ---------------------------------------------------------------------------
// Shared with the way back from the 404 page (src/scripts/lost.js).

// The title is written where it stands: the page holds still meanwhile, at the
// top, whatever would move it. A reload puts the page back where it was a
// moment after this starts, and the title would leave its points behind.
// Returns what lets go of it.
//
// Caught on the way down and kept from everyone else: Lenis starts before this
// lets go, and would otherwise store up the wheel and jump at the release.
export function holdTop() {
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const key = (e) => {
    // The space bar still presses a button that has the focus.
    if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key) || (e.key === " " && e.target === document.body)) e.preventDefault();
  };
  const caught = { passive: false, capture: true };
  const pin = () => { if (window.scrollY) window.scrollTo(0, 0); };
  window.__introPlays = true;
  pin();
  window.addEventListener("scroll", pin);
  window.addEventListener("wheel", stop, caught);
  window.addEventListener("touchmove", stop, caught);
  window.addEventListener("keydown", key);
  return () => {
    window.removeEventListener("scroll", pin);
    window.removeEventListener("wheel", stop, caught);
    window.removeEventListener("touchmove", stop, caught);
    window.removeEventListener("keydown", key);
  };
}

// How far into the frame's entrance the scroll is handed back: everything is
// all but in place by then, and only the end of its easing is left.
export const FRAMED = 800;

// The real title, above the points and masked, to be uncovered token by token
// as they land: mask([alpha of each]), then unmask().
export function cover(block, tokBox) {
  // One mask layer per token. A box runs to the next token on its
  // line, and past the ends of a line, so no sliver of a glyph is left out.
  const br = block.getBoundingClientRect();
  const sizes = [], positions = [];
  tokBox.forEach((b, j) => {
    const prev = tokBox[j - 1], next = tokBox[j + 1];
    const left = prev && Math.abs(prev.top - b.top) < 4 ? b.left : b.left - 30;
    const right = next && Math.abs(next.top - b.top) < 4 ? next.left : b.right + 30;
    const top = b.top - 6, bottom = b.bottom + 6;
    sizes.push(`${right - left}px ${bottom - top}px`);
    positions.push(`${left - br.left}px ${top - br.top}px`);
  });
  Object.assign(block.style, { position: "relative", zIndex: "9999" });
  // An ancestor with a z-index of its own (the page's <main>) would keep the
  // title under the cloud whatever its z-index: lift those too.
  const lifted = [];
  for (let n = block.parentElement; n && n !== document.body; n = n.parentElement)
    if (getComputedStyle(n).zIndex !== "auto") { lifted.push([n, n.style.zIndex]); n.style.zIndex = "9999"; }
  for (const pre of ["", "-webkit-"]) {
    block.style.setProperty(pre + "mask-size", sizes.join(","));
    block.style.setProperty(pre + "mask-position", positions.join(","));
    block.style.setProperty(pre + "mask-repeat", "no-repeat");
  }
  let lastMask = "";
  const mask = (alphas) => {
    const v = alphas.map((a) => `linear-gradient(rgba(0,0,0,${a.toFixed(3)}),rgba(0,0,0,${a.toFixed(3)}))`).join(",");
    if (v === lastMask) return;
    lastMask = v;
    block.style.setProperty("mask-image", v);
    block.style.setProperty("-webkit-mask-image", v);
  };
  mask(tokBox.map(() => 0));
  const unmask = () => {
    for (const p of ["mask-image", "-webkit-mask-image", "mask-size", "-webkit-mask-size", "mask-position",
      "-webkit-mask-position", "mask-repeat", "-webkit-mask-repeat", "position", "z-index"]) block.style.removeProperty(p);
    for (const [n, z] of lifted) n.style.zIndex = z;
  };
  return { mask, unmask };
}

export function compile(gl, vs) {
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(p);
  return p;
}

// ---------------------------------------------------------------------------
// The cloud and the writing. Returns when the portrait may come in (ms from
// now), or null without WebGL.

function writeName(block) {
  const W = window.innerWidth, H = window.innerHeight, aspect = W / H;
  const small = W < 768;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = document.createElement("canvas");
  c.width = Math.round(W * dpr);
  c.height = Math.round(H * dpr);
  c.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px;z-index:9998;pointer-events:none`;
  document.body.appendChild(c);
  const gl = c.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) { c.remove(); return null; }

  // --- The embedding space: clusters in an ellipsoid, a diffuse background,
  // and dust around. Each point starts near the centre and leaves later the
  // further out it settles, so the cloud unfolds.
  const R = [1.75, 1.0, 1.3];
  const centres = [], sds = [];
  while (centres.length < K) {
    const q = [gauss() * 0.5, gauss() * 0.5, gauss() * 0.5];
    if (q[0] ** 2 + q[1] ** 2 + q[2] ** 2 > 1) continue;
    const cc = q.map((v, i) => v * R[i]);
    if (centres.some((o) => Math.hypot(o[0] - cc[0], o[1] - cc[1], o[2] - cc[2]) < 0.36)) continue;
    centres.push(cc);
    sds.push(0.06 + Math.random() * 0.05);
  }
  const far = () => {
    const u = Math.random() * 2 - 1, t = Math.random() * 2 * Math.PI, rr = 2.4 + Math.random() * 3.5, s = Math.sqrt(1 - u * u);
    return [Math.cos(t) * s * rr, u * rr, Math.sin(t) * s * rr];
  };
  const origin = (q) => q.map((v) => v * 0.03 + (Math.random() - 0.5) * 0.02);
  const delay = (q) => 60 + Math.hypot(...q) * 260 + Math.random() * 100;
  const scale = small ? 0.5 : 1;
  const cloud = [];
  centres.forEach((cc, k) => {
    const n = Math.round(scale * (80 + Math.random() * 110));
    for (let i = 0; i < n; i++) {
      const q = [cc[0] + gauss() * sds[k], cc[1] + gauss() * sds[k], cc[2] + gauss() * sds[k]];
      cloud.push(...origin(q), ...q, delay(q), 7 + Math.random() * 2, k, Math.random());
    }
  });
  for (let i = 0; i < 2200 * scale; i++) {
    const q = [gauss() * 0.42 * R[0], gauss() * 0.42 * R[1], gauss() * 0.42 * R[2]];
    cloud.push(...origin(q), ...q, delay(q), 5 + Math.random() * 1.5, -1, Math.random());
  }
  for (let i = 0; i < (small ? 400 : 900); i++) {
    const q = far().map((v) => v * (0.55 + Math.random() * 0.6));
    cloud.push(...q, ...q, -1e6, 3 + Math.random() * 3, -1, Math.random());
  }

  // --- The text, token by token, in uneven bursts with a pause before the
  // role, as a model streams.
  const text = sampleTitle(block, small);
  // Nothing to write on, in a window of no size.
  if (!text.toks.length) { c.remove(); return null; }
  const nTok = Math.max(...text.toks) + 1;
  const G0 = 1650, TOK = 95, FLY = 660;
  const firstRole = Math.min(...text.toks.filter((_, i) => text.pts[i][3]));
  const T = [];
  for (let j = 0, at = G0; j < nTok; j++) {
    T.push(at);
    at += TOK * (0.55 + Math.random() * 0.9) + (j + 1 === firstRole ? 220 : 0);
  }
  // A distinct cluster per token, and two runners-up that flash with it.
  const order = Array.from({ length: K }, (_, i) => i).sort(() => Math.random() - 0.5);
  const chosen = Array.from({ length: nTok }, (_, j) => order[j % K]);
  const rivals = chosen.map((ck) => {
    const others = order.filter((o) => o !== ck);
    return [others[Math.floor(Math.random() * others.length)], others[Math.floor(Math.random() * others.length)]];
  });
  const [ccx, ccy] = text.center;
  const words = [];
  text.pts.forEach((q, i) => {
    const j = text.toks[i], ck = chosen[j], cc = centres[ck], sd = sds[ck] * 1.1;
    words.push(cc[0] + gauss() * sd, cc[1] + gauss() * sd, cc[2] + gauss() * sd,
      q[0] / aspect + ccx, q[1] + ccy, 0,
      T[j] + Math.random() * 60, q[2] * (1.7 / 3), 0, 3.2);
  });
  // The cloud waits for the last token to land, then leaves.
  const OUT = T[nTok - 1] + 60 + FLY;
  // How long the cloud takes to leave.
  const D = 850;
  const END = OUT + D + 50;

  const { mask, unmask } = cover(block, text.tokBox);

  // --- GL plumbing.
  const progs = [compile(gl, CLOUD_VS), compile(gl, TEXT_VS)];
  const bufs = [cloud, words].map((d) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    return b;
  });
  const counts = [cloud.length / 10, words.length / 10];
  const ink = (getComputedStyle(document.body).color.match(/[\d.]+/g) || [20, 20, 22]).slice(0, 3).map((v) => v / 255);
  const bg = pageBg().map((v) => v / 255);
  const U = progs.map((p) => (n) => gl.getUniformLocation(p, n));
  progs.forEach((p, i) => {
    gl.useProgram(p);
    const u = U[i];
    gl.uniform3f(u("uInk"), ...ink);
    gl.uniform3f(u("uPink"), ...PINK.map((v) => v / 255));
    gl.uniform1f(u("uAspect"), aspect);
    gl.uniform1f(u("uDpr"), dpr);
    gl.uniform1f(u("uDof"), 1.1);
    gl.uniform1f(u("uHalo"), i ? 0.12 : 0.55);
    // Light points on the dark page carry more than ink ones on the light page
    // (they glow where ink melts into the paper): there the cloud is drawn
    // fainter and its points a little smaller at heart, to read as it does by
    // day. The title's tokens are left as they are.
    const soft = document.documentElement.classList.contains("dark");
    gl.uniform1f(u("uCore"), i ? 0.55 : soft ? 0.26 : 0.3);
    gl.uniform1f(u("uGain"), !i && soft ? 0.6 : 1);
    gl.uniform1f(u(i ? "uFly" : "uDur"), i ? FLY : 1150);
  });
  const draw = (i) => {
    gl.useProgram(progs[i]);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufs[i]);
    [["aFrom", 3, 0], ["aTo", 3, 3], ["aInfo", 4, 6]].forEach(([n, size, off]) => {
      const loc = gl.getAttribLocation(progs[i], n);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off * 4);
    });
    gl.drawArrays(gl.POINTS, 0, counts[i]);
  };
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // How lit a cluster is around the moment its token is picked.
  const bump = (t, at, peak) => {
    const x = t - at;
    return x < -280 || x > 320 ? 0 : peak * (x < 0 ? easeOut(1 + x / 280) : 1 - x / 320);
  };
  const hot = new Float32Array(K), gone = new Float32Array(K);

  const t0 = performance.now();
  const tick = (now) => {
    const t = now - t0;
    const cam = 7.6 - 4.1 * easeOut(clamp(t / 1650));
    const rot = 0.5 + t * 0.00026, tilt = 0.26;
    const sc = W < H ? 0.85 : 1;
    const e = clamp((t - OUT) / D); // exit progress
    const cloudFade = Math.min(clamp(t / 300), 1 - e * e);
    // The page's background, covering the page until the title is written.
    const textFade = 1 - clamp((t - OUT) / 400);

    hot.fill(0);
    gone.fill(0);
    for (let j = 0; j < nTok; j++) {
      gone[chosen[j]] = Math.max(gone[chosen[j]], clamp((t - T[j] + 30) / 280));
      if (t < T[j] - 300 || t > T[j] + 340) continue;
      hot[chosen[j]] = Math.max(hot[chosen[j]], bump(t, T[j], 1));
      for (const r of rivals[j]) hot[r] = Math.max(hot[r], bump(t, T[j] - 40, 0.4));
    }

    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(bg[0] * textFade, bg[1] * textFade, bg[2] * textFade, textFade);
    gl.clear(gl.COLOR_BUFFER_BIT);
    [0, 1].forEach((i) => {
      gl.useProgram(progs[i]);
      const u = U[i];
      gl.uniform1f(u("uT"), t);
      gl.uniform1f(u("uRot"), rot);
      gl.uniform1f(u("uTilt"), tilt);
      gl.uniform1f(u("uCam"), cam);
      // The exit: the focus moves off the cloud, onto the title, and the cloud
      // melts into blur.
      const ef = e * e * (3 - 2 * e);
      gl.uniform1f(u("uFocus"), cam - 2.2 * ef);
      gl.uniform1f(u("uDof"), 1.1 + 1.6 * ef);
      gl.uniform1f(u("uScale"), sc);
      gl.uniform1f(u("uFade"), i ? textFade : cloudFade);
      if (!i) {
        gl.uniform1fv(u("uHot"), hot);
        gl.uniform1fv(u("uGone"), gone);
      }
      draw(i);
    });

    // Each token's text shows only once its points have all but landed.
    mask(text.tokBox.map((_, j) => clamp((t - (T[j] + 60 + FLY)) / 220)));

    if (t < END) requestAnimationFrame(tick);
    else {
      c.remove();
      unmask();
    }
  };
  requestAnimationFrame(tick);
  // The portrait waits for the cloud to be gone.
  return OUT + D;
}

// ---------------------------------------------------------------------------
// The page around it.

export function parts() {
  const home = document.getElementById("home");
  return home && {
    home,
    text: home.querySelector("[data-hero-text]"),
    photo: home.querySelector("[data-hero-photo]"),
    scroll: home.querySelector("[data-hero-scroll]"),
    nav: document.getElementById("navbar-wrapper-el"),
    side: document.getElementById("sidenav-wrapper-el"),
  };
}

// The hero's CSS reveals would fight the animations (their !important beats
// any animation), so its elements leave them. The wrappers hidden while
// loading show at once, their animations' start frames taking over.
export function takeOver(el) {
  el.home.querySelectorAll('[class*="reveal-"]').forEach((n) => {
    [...n.classList].filter((c) => c.startsWith("reveal-")).forEach((c) => n.classList.remove(c));
    n.style.transitionDelay = "";
  });
  document.documentElement.classList.add("intro-llm");
}

const el = parts();

const plays =
  el && el.text &&
  document.body.classList.contains("is-loading") &&
  !window.__introSkipped &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function portrait(el, delay, duration) {
  if (el.photo) el.photo.animate([
    { opacity: 0, filter: "blur(4px)", transform: "scale(0.985)" },
    { opacity: 1, filter: "blur(0px)", transform: "none" },
  ], { delay, duration, easing: "cubic-bezier(0.25, 0.1, 0.25, 1)", fill: "backwards" });
}

// The frame: each piece slides in a few pixels from the edge it lives on, the
// navbar from the top and the scroll hint from the bottom together, framing
// the page in one gesture, the side nav from the right just after. (The side
// nav then hides over the hero until the navbar's wordmark has closed: see
// SideNav.)
//
// The wrappers fade; the bars inside them slide by their offsets, not with a
// transform: a transform puts a bar on a layer of its own while it runs, and
// its text, drawn back into the page at the end, visibly settled by a
// fraction of a pixel. (On a wrapper, it would also become the fixed bar's
// containing block.)
export function frame(el, start, F = 2200) {
  const E = "cubic-bezier(0.16, 1, 0.3, 1)";
  const raw = (node, keyframes, delay) =>
    node && node.animate(keyframes, { delay, duration: F, easing: E, fill: "backwards" });
  const bar = (w) => w && w.querySelector("nav, .fixed");
  raw(el.nav, [{ opacity: 0 }, { opacity: 1 }], start);
  raw(bar(el.nav), [{ top: "-14px" }, { top: "0px" }], start);
  // The scroll hint's box is anchored by its bottom: it rises by its margin.
  raw(el.scroll, [{ opacity: 0, marginBottom: "-14px" }, { opacity: 1, marginBottom: "0px" }], start);
  raw(el.side, [{ opacity: 0 }, { opacity: 1 }], start + 120);
  raw(bar(el.side), [{ right: "calc(1.5rem - 14px)" }, { right: "1.5rem" }], start + 120);
}

if (plays) {
  takeOver(el);
  // Held from here, while the page is still blank, until the frame is in. A
  // link straight to a section (/#contact) goes there instead.
  let release = location.hash ? null : holdTop();

  document.addEventListener("intro-ready", async () => {
    // A page opened part-way down is shown as it is (see Layout).
    if (window.scrollY > 200) return;
    release ??= holdTop();
    // The page's background, while the title is measured in its own face.
    const hold = document.createElement("div");
    hold.style.cssText = `position:fixed;inset:0;z-index:9998;background:rgb(${pageBg().join(",")})`;
    document.body.appendChild(hold);
    await document.fonts.ready;

    const photo = writeName(el.text) ?? 0;
    // The portrait settles in, then the frame comes.
    portrait(el, photo, 1350);
    frame(el, photo + 550);
    setTimeout(release, photo + 550 + FRAMED);
    hold.remove();
  }, { once: true });
}
