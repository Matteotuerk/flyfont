// Ductus – Pfeil hoch/runter in Zahlenfeldern wie in Glyphs (±1, Umschalt ±10, Umschalt+Strg ±100):
// Glyph-Info der Übersicht, Listenansicht, Font Info und übrige Dialoge. Das Info-Feld der Edit-Ansicht hat eine eigene Regel.
const NUM = /^\s*-?\d+(\.\d+)?\s*$/;
export function initNumFields() {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; const t = e.target;
    if (!t || t.tagName !== 'INPUT' || t.disabled || t.readOnly || (t.type && !/^(text|number|search)$/.test(t.type)) || t.closest('#infoBox') || t.dataset.k === 'version' || t.dataset.ver != null || t.dataset.nostep != null) return;
    if (!NUM.test(t.value) || e.altKey) return;
    e.preventDefault(); e.stopPropagation();
    const step = (e.ctrlKey || e.metaKey) ? 100 : e.shiftKey ? 10 : 1; /* Handbuch Keyboard Increments: Umschalt 10, Strg (⌘) 100 */ const v = +t.value + (e.key === 'ArrowUp' ? step : -step);
    const dec = (String(t.value).split('.')[1] || '').length; t.value = dec ? v.toFixed(dec) : String(Math.round(v));
    t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
    /* das Feld kann beim Anwenden neu gezeichnet werden: Fokus auf das neue Feld gleicher Art legen */
    const sel = t.dataset.gi ? '[data-gi="' + t.dataset.gi + '"]' : t.id ? '#' + CSS.escape(t.id) : null;
    if (sel && !t.isConnected) setTimeout(() => { const n = document.querySelector(sel); if (n) { n.focus(); n.select && n.select(); } }, 0);
  }, true);
}
