// Ductus – Glyph › Transform Metrics: LSB, RSB und Breite für mehrere Glyphen auf einmal setzen oder verändern
import { app, editFont, toast, cmdById, cmd, curTab } from './app.js';
import { applyMetricValue, shiftAll } from './editview.js';
import { calc } from './metrics.js';
import { dialog } from './main.js';

const isFontTab = () => { const t = curTab(); return t && t.type === 'font'; };
const targets = () => (isFontTab() ? [...app.fontSel] : (() => { const t = curTab(); const n = t && t.text ? t.text[t.active] : null; return n && n !== '\n' ? [n] : []; })());
const num = (v) => { const s = String(v || '').trim().replace(',', '.'); if (!s) return null; const x = calc(s); return isNaN(x) ? NaN : x; };

// o: { lsb, rsb, width (Zahlen oder null), relative, center, all }
export function transformMetrics(names, o) {
  const ms = o.all ? app.font.masters : [app.master]; let n = 0;
  editFont('Transform Metrics', (f) => {
    for (const nm of names) for (const m of ms) {
      const L = f.layer(nm, m); if (!L) continue; const b = f.bounds(nm, m); const curL = b ? b.xMin : 0, curR = b ? L.width - b.xMax : 0, curW = L.width;
      if (o.lsb != null) applyMetricValue(f, nm, m, 'lsb', o.relative ? curL + o.lsb : o.lsb);
      if (o.rsb != null) { const b2 = f.bounds(nm, m); const L2 = f.layer(nm, m); applyMetricValue(f, nm, m, 'rsb', o.relative ? (b2 ? L2.width - b2.xMax : 0) + o.rsb : o.rsb); }
      if (o.width != null && o.lsb == null && o.rsb == null) {
        const w = Math.max(0, Math.round(o.relative ? curW + o.width : o.width));
        if (o.center && b) { const ink = b.xMax - b.xMin; const nl = Math.round((w - ink) / 2); shiftAll(L, nl - b.xMin); }
        L.width = w;
      }
      void curR; n++;
    }
  });
  return n;
}

/* Handbuch: Width (+ on both sides) ODER LSB/RSB mit je einem Häkchen; Relative gilt für LSB/RSB. All masters ist Ductus-Zusatz. */
async function transformMetricsDlg() {
  const names = targets(); if (!names.length) { toast('Select glyphs first.', 'info'); return; }
  const st = Object.assign({ useW: false, both: true, useL: true, useR: true, relative: true, all: false }, app.settings.transformMetrics || {});
  const ck = (id, on) => '<input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '>';
  const body = '<p class="dlgHint">' + (names.length === 1 ? '“' + names[0] + '”' : names.length + ' glyphs') + '. Arithmetic like 10*2 is allowed.</p>' +
    '<div class="tmGrid"><label class="chk">' + ck('tmUseW', st.useW) + ' Width</label><input id="tmW" spellcheck="false"><label class="chk">' + ck('tmCen', st.both) + ' on both sides</label>' +
    '<label class="chk">' + ck('tmUseL', st.useL) + ' LSB</label><input id="tmL" spellcheck="false"><span></span>' +
    '<label class="chk">' + ck('tmUseR', st.useR) + ' RSB</label><input id="tmR" spellcheck="false"><span></span></div>' +
    '<label class="chk">' + ck('tmRel', st.relative) + ' Relative (add to the current sidebearings, e.g. -10)</label>' +
    '<label class="chk">' + ck('tmAll', st.all) + ' All masters</label>';
  const $ = (id) => document.getElementById(id);
  const sync = () => { const w = $('tmUseW'); if (!w) return; const on = w.checked; $('tmW').disabled = !on; $('tmCen').disabled = !on; for (const k of ['L', 'R']) { $('tmUse' + k).disabled = on; $('tm' + k).disabled = on || !$('tmUse' + k).checked; } $('tmRel').disabled = on; };
  setTimeout(() => { sync(); for (const k of ['tmUseW', 'tmUseL', 'tmUseR']) $(k).addEventListener('change', sync); for (const [f, c] of [['tmW', 'tmUseW'], ['tmL', 'tmUseL'], ['tmR', 'tmUseR']]) $(f).addEventListener('input', () => { if (!$(c).checked && !$(c).disabled) { $(c).checked = true; sync(); } }); }, 0);
  const r = await dialog('Transform Metrics', body, [{ label: 'Cancel' }, { label: 'Apply', primary: true, value: 'ok' }]); if (r !== 'ok') return;
  const useW = $('tmUseW').checked;
  const o = { lsb: !useW && $('tmUseL').checked ? num($('tmL').value) : null, rsb: !useW && $('tmUseR').checked ? num($('tmR').value) : null, width: useW ? num($('tmW').value) : null, relative: !useW && $('tmRel').checked, center: $('tmCen').checked, all: $('tmAll').checked };
  app.settings.transformMetrics = { useW, both: o.center, useL: $('tmUseL').checked, useR: $('tmUseR').checked, relative: $('tmRel').checked, all: o.all };
  if ([o.lsb, o.rsb, o.width].some((x) => Number.isNaN(x))) { toast('Please enter numbers (e.g. 40, -10 or 10*2).', 'warn'); return; }
  if (o.lsb == null && o.rsb == null && o.width == null) { toast('Nothing to change: the checked fields are empty.', 'info'); return; }
  const n = transformMetrics(names, o);
  toast('Metrics changed in ' + n + ' layer(s).', 'ok');
}

export function initTransformMetrics() {
  const en = () => targets().length > 0; const c = cmdById.get('transformMetrics');
  if (c) { c.run = transformMetricsDlg; c.enabled = en; delete c.todo; delete c.disabledMsg; } else cmd('transformMetrics', 'Glyph', 'Transform Metrics', '', transformMetricsDlg, { enabled: en });
}
