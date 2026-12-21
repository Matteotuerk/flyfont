// Ductus – scrollbars in the Edit view (handbook: the text line can be scrolled with the scrollbars,
// besides the hand tool, space bar and trackpad/mouse wheel). Thin, light bars at the right and bottom edge.
// The scroll range is the text line plus half a window of room on every side, like the view in Glyphs.
import { app, curTab } from './app.js';
import { evHooks, layout, draw, isVisible } from './editview.js';

const PAD = 0.5; // half a window of room around the text
let bars = null;

function extent(t, W, H) {
  const p = app.font.project; const v = t.view; const items = layout(t);
  let x0 = 0, x1 = 600, y0 = p.descender, y1 = p.ascender, any = false;
  for (const it of items) {
    if (it.nl) continue;
    if (!any) { x0 = it.x; x1 = it.x + it.w; y0 = it.y + p.descender; y1 = it.y + p.ascender; any = true; continue; }
    x0 = Math.min(x0, it.x); x1 = Math.max(x1, it.x + it.w); y0 = Math.min(y0, it.y + p.descender); y1 = Math.max(y1, it.y + p.ascender);
  }
  // content in screen coordinates (y grows downwards)
  const sx0 = v.ox + x0 * v.s - W * PAD, sx1 = v.ox + x1 * v.s + W * PAD;
  const sy0 = v.oy - y1 * v.s - H * PAD, sy1 = v.oy - y0 * v.s + H * PAD;
  // the range always contains the window itself
  return { h: [Math.min(sx0, 0), Math.max(sx1, W)], v: [Math.min(sy0, 0), Math.max(sy1, H)] };
}

function mk(dir) {
  const track = document.createElement('div'); track.className = 'evScroll ' + dir; track.dataset.dir = dir;
  const thumb = document.createElement('div'); thumb.className = 'evThumb'; track.appendChild(thumb);
  track.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); const t = curTab(); if (!t || !t.view) return;
    const st = track._st; if (!st) return;
    const r = track.getBoundingClientRect(); const along = dir === 'h' ? e.clientX - r.left : e.clientY - r.top;
    const len = dir === 'h' ? r.width : r.height;
    if (e.target !== thumb) { // click into the track: jump so the thumb centers there
      const want = along / len * (st.r[1] - st.r[0]) + st.r[0] - st.win / 2; // new window start in range coordinates
      scrollBy(t, dir, want); draw(); return;
    }
    track.setPointerCapture(e.pointerId);
    const start = along, ox = t.view.ox, oy = t.view.oy, k = (st.r[1] - st.r[0]) / len; // screen px per track px
    const move = (ev) => { const a = dir === 'h' ? ev.clientX - r.left : ev.clientY - r.top; const d = (a - start) * k;
      if (dir === 'h') t.view.ox = ox - d; else t.view.oy = oy - d; draw(); };
    const up = () => { track.removeEventListener('pointermove', move); track.removeEventListener('pointerup', up); track.removeEventListener('pointercancel', up); };
    track.addEventListener('pointermove', move); track.addEventListener('pointerup', up); track.addEventListener('pointercancel', up);
  });
  return track;
}
// move the view so the window starts at range coordinate `at` (the window currently starts at 0)
function scrollBy(t, dir, at) { if (dir === 'h') t.view.ox -= at; else t.view.oy -= at; }

function update(ctx, d) {
  const wrap = document.getElementById('editWrap'); if (!wrap) return;
  if (!bars) { bars = { h: mk('h'), v: mk('v') }; wrap.appendChild(bars.h); wrap.appendChild(bars.v); }
  const show = app.settings.scrollBars !== false && isVisible() && d.t && d.t.view && !d.preview;
  for (const k of ['h', 'v']) bars[k].hidden = !show;
  if (!show) return;
  const { W, H } = d; const e = extent(d.t, W, H);
  for (const k of ['h', 'v']) {
    const r = e[k], win = k === 'h' ? W : H, tot = r[1] - r[0];
    const tr = bars[k]; tr._st = { r, win };
    const a = (0 - r[0]) / tot, b = win / tot;
    const th = tr.firstChild;
    if (k === 'h') { th.style.left = (a * 100) + '%'; th.style.width = Math.max(4, b * 100) + '%'; }
    else { th.style.top = (a * 100) + '%'; th.style.height = Math.max(4, b * 100) + '%'; }
    tr.classList.toggle('full', b > 0.995);
  }
}

export function registerEditScroll() {
  evHooks.top.push(update);
  window.__ffScroll = () => { if (!bars) return null; const g = (k) => { const th = bars[k].firstChild; return { hidden: bars[k].hidden, pos: k === 'h' ? th.style.left : th.style.top, size: k === 'h' ? th.style.width : th.style.height }; }; return { h: g('h'), v: g('v') }; };
}
