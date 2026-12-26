// The 404 page, and the way back to the home page.
//
// "404" is written in the points of the home page's opening (intro.js), which
// here never quite settle: they drift in place, a few of them astray. Taking
// the link home, the words blur out, the page changes behind the points, and
// the same points leave the figure to write the name where the real title
// stands, token by token; the portrait and the frame follow, as in the opening.
//
// Without WebGL, or for a reader who prefers reduced motion, "404" is plain
// text and the link an ordinary one.

import { navigate } from "astro:transitions/client";
import { PINK, clamp, gauss, sampleTitle, cover, holdTop, compile, parts, takeOver, portrait, frame, FRAMED } from "./intro.js";

const SETTLE = 800; // the points gathering into "404"
const FLY = 950; // a point's flight to the title
const STEP = 48; // from one token to the next
const SPREAD = 130; // among the points of one token

// aScatter: where the point comes from. aHere: its place in "404". aThere: its
// place in the title. aInfo: size here, size there, a random number that sets
// its ways, start of its flight. All places in clip space.
const VS = `
attribute vec2 aScatter;attribute vec2 aHere;attribute vec2 aThere;attribute vec4 aInfo;
uniform float uIn,uT,uDpr,uFly;uniform vec2 uPx;
varying float vA;varying float vPink;
void main(){
  float r=aInfo.z,r2=fract(r*13.7),r3=fract(r*29.3),r4=fract(r*57.1);
  float i=clamp((uIn-r2*${(SETTLE * 0.3).toFixed(1)})/${(SETTLE * 0.7).toFixed(1)},0.,1.);i=1.-pow(1.-i,3.);
  float k=clamp((uT-aInfo.w)/uFly,0.,1.);
  k=k<.5?4.*k*k*k:1.-pow(-2.*k+2.,3.)/2.;
  float mid=sin(3.14159*k),s=uIn*.001;
  // Most points stir by a pixel; the odd one wanders.
  float astray=step(.94,r3);
  float amp=mix(.9,5.+22.*r4,astray);
  vec2 stir=vec2(sin(s*(.35+.7*r2)+r*40.),cos(s*(.3+.7*r4)+r*71.))*amp*uPx;
  float an=r4*6.2832;
  vec2 q=mix(mix(aScatter,aHere,i)+stir*i,aThere,k)+vec2(cos(an),sin(an))*mid*(6.+70.*r2*r2)*uPx;
  gl_Position=vec4(q,0.,1.);
  // Out of focus on the way, each by its own depth.
  float grow=1.+(mid*2.2+(1.-i)*2.5)*r3*r3;
  gl_PointSize=clamp(mix(aInfo.x,aInfo.y,k)*grow*uDpr,1.,140.);
  vA=smoothstep(0.,.5,i)*mix(1.,.55,astray*(1.-k))/(grow*grow)*(1.-smoothstep(aInfo.w+uFly*.97,aInfo.w+uFly+190.,uT));
  vPink=mid*step(.6,r2);
}`;

let scene = null; // the points on screen, on this page or on their way home

function points(block) {
  const c = document.createElement("canvas");
  const gl = c.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) return null;
  document.body.appendChild(c);
  const prog = compile(gl, VS), buf = gl.createBuffer();
  const u = (n) => gl.getUniformLocation(prog, n);
  let W, H, dpr, n = 0, data, here;

  const upload = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  };
  // A sampled block's points in clip space, ordered across the screen, so that
  // the left of the figure writes the left of the title.
  const across = (t) => t.pts
    .map((p, i) => [p[0] / (W / H) + t.center[0], p[1] + t.center[1], p[2], t.toks[i]])
    .map((p) => [p[0] + gauss() * 0.03, p]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

  // The figure, and the canvas with it: again whenever the window changes.
  const lay = () => {
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    c.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px;z-index:9998;pointer-events:none`;
    here = across(sampleTitle(block, W < 768));
    n = here.length;
    data = new Float32Array(n * 10);
    here.forEach((p, i) => {
      const a = Math.random() * 6.2832, d = 60 + Math.abs(gauss()) * 170;
      data.set([p[0] + (Math.cos(a) * d * 2) / W, p[1] + (Math.sin(a) * d * 2) / H, p[0], p[1], p[0], p[1],
        2 + Math.random() * 1.9, 0, Math.random(), 1e9], i * 10);
    });
    upload();
  };
  lay();

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const born = performance.now();
  let flight = null, raf = 0;
  const tick = (now) => {
    const t = flight ? now - flight.t0 : -1;
    const ink = (getComputedStyle(document.body).color.match(/[\d.]+/g) || [20, 20, 22]).slice(0, 3).map((v) => v / 255);
    gl.viewport(0, 0, c.width, c.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.uniform3f(u("uInk"), ...ink);
    gl.uniform3f(u("uPink"), ...PINK.map((v) => v / 255));
    gl.uniform1f(u("uHalo"), 0.12);
    gl.uniform1f(u("uCore"), 0.55);
    gl.uniform1f(u("uGain"), 1);
    gl.uniform1f(u("uFade"), 1);
    gl.uniform1f(u("uIn"), now - born);
    gl.uniform1f(u("uT"), t);
    gl.uniform1f(u("uDpr"), dpr);
    gl.uniform1f(u("uFly"), FLY);
    gl.uniform2f(u("uPx"), 2 / W, 2 / H);
    [["aScatter", 2, 0], ["aHere", 2, 2], ["aThere", 2, 4], ["aInfo", 4, 6]].forEach(([name, size, off]) => {
      const loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off * 4);
    });
    gl.drawArrays(gl.POINTS, 0, n);
    if (flight && flight.step(t)) return;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  let late = 0;
  const resized = () => { clearTimeout(late); late = setTimeout(() => { if (!scene?.leaving) lay(); }, 120); };
  window.addEventListener("resize", resized);

  return {
    canvas: c,
    leaving: false,
    release: null, // lets go of the page held still, once on the home page
    end() {
      this.release?.();
      cancelAnimationFrame(raf);
      clearTimeout(late);
      window.removeEventListener("resize", resized);
      c.remove();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
    // To the title. Returns when the last point lands, in ms from now.
    fly(title, done) {
      const text = sampleTitle(title, W < 768), there = across(text);
      const { mask, unmask } = cover(title, text.tokBox);
      const start = (j) => j * STEP;
      for (let i = 0; i < n; i++) {
        const p = there[Math.floor((i * there.length) / n)];
        data.set([p[0], p[1]], i * 10 + 4);
        data[i * 10 + 7] = p[2];
        data[i * 10 + 9] = start(p[3]) + Math.random() * SPREAD;
      }
      upload();
      const last = start(text.tokBox.length - 1) + SPREAD + FLY;
      flight = {
        t0: performance.now(),
        step(t) {
          mask(text.tokBox.map((_, j) => clamp((t - (start(j) + SPREAD + FLY)) / 220)));
          if (t < last + 260) return false;
          unmask();
          done();
          return true;
        },
      };
      return last;
    },
  };
}

const hydrated = () => new Promise((resolve) => {
  const t0 = performance.now();
  const look = () => {
    if (!document.querySelector("astro-island[ssr]") || performance.now() - t0 > 1500) resolve();
    else requestAnimationFrame(look);
  };
  look();
});

// On the home page, just swapped in and not yet drawn.
async function arrive() {
  const el = parts(), mine = scene;
  document.body.appendChild(scene.canvas);
  takeOver(el);
  scene.release = holdTop();
  const waiting = [el.text, el.photo, el.scroll, el.nav, el.side].filter(Boolean);
  waiting.forEach((n) => { n.style.opacity = "0"; });
  // The points hold while the page comes to life, then fly undisturbed.
  await Promise.all([hydrated(), document.fonts.ready]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (scene !== mine) return; // gone back already

  const landed = scene.fly(el.text, () => {
    // The page stays held until the frame is in, as after the opening.
    setTimeout(scene.release, FRAMED - 260);
    scene.release = null;
    scene.end();
    scene = null;
    // Lenis starts (see Layout).
    document.dispatchEvent(new CustomEvent("stagger-complete"));
  });
  portrait(el, landed - 350, 1100);
  frame(el, landed, 1800);
  waiting.forEach((n) => { n.style.opacity = ""; });
  // The opening has been seen, in its way: a reload doesn't play it.
  try { sessionStorage.setItem("intro-played", "1"); } catch (e) {}
}

document.addEventListener("astro:before-swap", (e) => {
  if (!scene) return;
  if (!scene.leaving) { scene.end(); scene = null; return; }
  // The points carry the change: no cross-fade over them.
  // (Skipped, its `ready` is rejected, which is expected here.)
  e.viewTransition?.ready?.catch(() => {});
  e.viewTransition?.skipTransition?.();
});
document.addEventListener("astro:after-swap", () => {
  if (!scene?.leaving) return;
  if (parts()) arrive();
  else { scene.end(); scene = null; }
});

document.addEventListener("astro:page-load", async () => {
  const block = document.querySelector("[data-lost]");
  if (!block || scene) return;
  const words = document.querySelectorAll("[data-lost-words] > *");
  await document.fonts.ready;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) scene = points(block);
  if (!scene) { block.style.opacity = "1"; return; }

  const BLUR = { opacity: 0, filter: "blur(6px)" };
  words.forEach((n, i) => n.animate([BLUR, { opacity: 1, filter: "blur(0px)" }],
    { delay: SETTLE * 0.35 + i * 80, duration: 500, easing: "cubic-bezier(0.25, 0.1, 0.25, 1)", fill: "backwards" }));

  const link = document.querySelector("[data-lost-home]");
  link.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    e.stopPropagation();
    if (scene.leaving) return;
    scene.leaving = true;
    words.forEach((n) => n.animate([{}, BLUR], { duration: 300, easing: "ease-in", fill: "forwards" }));
    setTimeout(() => navigate("/"), 300);
  });
});
