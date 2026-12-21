// Ductus – pinned Sample Strings window (Edit › Select Sample Text… › Pin): stays open, one click puts a sample into the Edit view.
import { app, saveSettings, onChange } from './app.js';

let el = null;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function isSamplePinned() { return !!el && !el.hidden; }
export function openPinnedSamples(all, use) {
  if (!el) {
    el = document.createElement('div'); el.id = 'samplePinWin'; el.className = 'kfWin smpWin'; document.body.appendChild(el);
    el.addEventListener('keydown', (e) => e.stopPropagation());
    el.addEventListener('mousedown', (e) => { const h = e.target.closest('.kfHead'); if (!h || e.target.closest('button')) return; e.preventDefault(); const r = el.getBoundingClientRect(); const x0 = e.clientX, y0 = e.clientY;
      const mv = (ev) => { el.style.left = Math.max(0, Math.min(innerWidth - 80, r.left + ev.clientX - x0)) + 'px'; el.style.top = Math.max(0, Math.min(innerHeight - 40, r.top + ev.clientY - y0)) + 'px'; el.style.right = 'auto'; };
      const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); const rr = el.getBoundingClientRect(); app.settings.smpPinPos = { x: Math.round(rr.left), y: Math.round(rr.top) }; saveSettings(); };
      addEventListener('mousemove', mv); addEventListener('mouseup', up); });
    const P = app.settings.smpPinPos; if (P) { el.style.left = Math.min(P.x, innerWidth - 160) + 'px'; el.style.top = Math.min(P.y, innerHeight - 80) + 'px'; el.style.right = 'auto'; }
  }
  const render = () => { let si = -1; const cur = app.settings.sampleIdx || 0;
    el.innerHTML = '<div class="kfHead"><b>Sample Strings</b><span class="spacer"></span><button class="tpIcon on" data-unpin title="Unpin (close)">' +
      '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M4 1h4l-.6 3.2L9.5 6.5h-7L4.6 4.2z M6 6.5V11" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></button><button class="kfX" title="Close">×</button></div>' +
      '<div class="smpList">' + all().map((t) => /^#\s/.test(t) ? '<div class="smpGroup">' + esc(t.replace(/^#\s*/, '')) + '</div>' : (si++, '<div class="smpRow' + (si === cur ? ' on' : '') + '" data-i="' + si + '">' + esc(t) + '</div>')).join('') + '</div>'; };
  el.onclick = (e) => { if (e.target.closest('.kfX,[data-unpin]')) { el.hidden = true; return; } const r = e.target.closest('.smpRow'); if (!r) return; app.settings.sampleIdx = +r.dataset.i; saveSettings(); use(r.textContent); render(); };
  render(); el.hidden = false;
  if (!el._oc) { el._oc = true; onChange((w) => { if (w === 'settings' && el && !el.hidden) render(); }); }
}
