// Mehrere Unicodes je Glyphe: im Glyph-Info-Feld „0061 E001“, Export-cmap, .glyphs hin und zurück, Doppelte werden abgelehnt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { window.__ff.app.fontSel = new Set(['a']); window.__ff.changed('sel'); }); await sleep(150);
  const setU = (v) => F((v) => { const i = document.querySelector('[data-gi="unicode"]'); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  ok(await F(() => !!document.querySelector('[data-gi="unicode"]')), 'Unicode-Feld in Glyph-Info');
  await setU('0061 E001'); await sleep(150);
  ok(await F(() => { const g = window.__ff.app.font.glyph('a'); return g.unicode === 0x61 && JSON.stringify(g.moreUnicodes) === JSON.stringify([0xe001]); }), 'zwei Werte gespeichert');
  ok(await F(() => document.querySelector('[data-gi="unicode"]').value === '0061 E001'), 'Feld zeigt beide Werte');
  await setU('0062'); await sleep(150);
  ok(await F(() => window.__ff.app.font.glyph('a').unicode === 0x61 && /already used by “b”/.test(document.body.textContent)), 'Wert einer anderen Glyphe abgelehnt');
  const d = await F(() => Array.from(window.__ff.exportFonts({ otf: true }).files[0].data)); fs.writeFileSync('/tmp/mu.otf', Buffer.from(d));
  const cm = JSON.parse(execFileSync('python3', ['-c', 'import json,sys\nfrom fontTools.ttLib import TTFont\nc=TTFont(sys.argv[1]).getBestCmap()\nprint(json.dumps([c.get(0x61),c.get(0xe001)]))', '/tmp/mu.otf']).toString());
  ok(cm[0] === 'a' && cm[1] === 'a', 'cmap: U+0061 und U+E001 → a ' + JSON.stringify(cm));
  const rt = await F(async () => { const t = window.__ff.glyphsText(); const s = typeof t === 'string' ? t : t.text; await window.__ff.openText(s, 'mu.glyphs'); await new Promise((r) => setTimeout(r, 300)); const g = window.__ff.app.font.glyph('a'); return [g.unicode, g.moreUnicodes]; });
  ok(rt[0] === 0x61 && rt[1] && rt[1][0] === 0xe001, '.glyphs hin und zurück ' + JSON.stringify(rt));
  const im = await F(async (d) => { await window.__ffOpenFile(new File([new Uint8Array(d)], 'mu.otf')); await new Promise((r) => setTimeout(r, 300)); const g = window.__ff.app.font.glyph('a'); return [g.unicode, g.moreUnicodes]; }, d);
  ok(im[0] != null && [im[0], ...(im[1] || [])].sort().join() === [0x61, 0xe001].sort().join(), 'OTF-Import behält beide ' + JSON.stringify(im));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
