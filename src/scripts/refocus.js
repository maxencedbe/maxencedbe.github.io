// The change of language, on the text alone: what is about to read differently
// goes out of focus and comes back in the other language. Pictures, logos,
// icons, rules and words that are the same in both stay sharp; the ones the new
// text pushes aside glide to their place. With reduced motion asked for, the
// text only fades.

const MARKED = '[data-i18n], [data-locale-fade]';
const ROOTS = ['content-wrapper', 'navbar-wrapper-el'];
const EASE = 'cubic-bezier(0.25, 0.1, 0.25, 1)';

// Marked pieces that are text and nothing else, in document order.
const pieces = () => ROOTS.flatMap((id) => [...document.getElementById(id).querySelectorAll(MARKED)])
  .filter((n) => n.localName !== 'svg' && !n.querySelector(`svg, img, ${MARKED}`));

const onScreen = (r) => r.width > 0 && r.height > 0 && r.bottom > -100 && r.top < innerHeight + 100;

// Everything but the changing text, in the largest blocks that hold none of it.
function others(changing) {
  const at = new Map();
  const visit = (n) => {
    if (changing.has(n)) return;
    const mixed = n.localName !== 'svg' && [...changing].some((c) => n.contains(c));
    if (mixed) { for (const c of n.children) visit(c); return; }
    const r = n.getBoundingClientRect();
    if (onScreen(r)) at.set(n, r);
  };
  ROOTS.forEach((id) => visit(document.getElementById(id)));
  return at;
}

let run = 0;
let leaving = []; // text on its way out, if a change is under way

// `probe(read)` puts the page in the new language, calls `read`, and puts it
// back, all before the screen is drawn. `change(swapped)` changes it for good,
// calling `swapped` before the first drawing in the new language.
export async function refocus(probe, change) {
  const mine = ++run;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Changed again before the first text was gone: that text comes back.
  leaving.forEach((a) => a.reverse());
  leaving = [];

  const read = () => pieces().map((n) => n.textContent.trim());
  const old = read();
  let next = old;
  probe(() => { next = read(); });
  const differs = (i) => old.length !== next.length || old[i] !== next[i];
  const changing = () => new Set(pieces().filter((_, i) => differs(i)));

  const before = changing();
  leaving = [...before].filter((n) => onScreen(n.getBoundingClientRect()))
    .map((n) => n.animate([{}, reduced ? { opacity: 0 } : { opacity: 0, filter: 'blur(6px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }));
  const out = leaving;
  await new Promise((r) => setTimeout(r, 260));
  if (mine !== run) return;
  leaving = [];

  const stood = others(before);
  await change(() => {
    const after = changing();
    for (const n of after) {
      if (!onScreen(n.getBoundingClientRect())) continue;
      n.animate([{ opacity: 0 }, {}], { duration: 550, delay: 80, easing: EASE, fill: 'backwards' });
      if (reduced) continue;
      n.animate([{ filter: 'blur(6px)' }, { filter: 'blur(0px)' }], { duration: 650, delay: 80, easing: EASE, fill: 'backwards' });
    }
    out.forEach((a) => a.cancel());
    if (reduced) return;
    for (const [n, r] of others(after)) {
      const was = stood.get(n);
      if (!was) continue;
      const dx = was.left - r.left, dy = was.top - r.top;
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;
      // Nearly there before the text shows, so that no rule crosses it.
      n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }],
        { duration: 450, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', composite: 'add' });
    }
  });
}
