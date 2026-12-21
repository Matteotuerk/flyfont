// Menü-Feinheiten aus dem Screenshot-Abgleich: Kürzel, keine doppelten Einträge, Rerun-Name, Path direction all masters
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const keys = await p.evaluate(() => { const o = {}; for (const c of window.__ff.commands) if (c.keys) for (const k of c.keys.split(',')) (o[k] = o[k] || []).push(c.id); return o; });
  const dup = Object.entries(keys).filter(([, v]) => new Set(v).size > 1 && !v.every((id) => /^tool_|^(kern|master)/.test(id)));
  chk(!keys['Ctrl+Alt+M'] || keys['Ctrl+Alt+M'].length === 1, 'Strg+Alt+M nur Update Metrics: ' + (keys['Ctrl+Alt+M'] || []).join(','));
  console.log('Kürzel mehrfach: ' + dup.map(([k, v]) => k + '=' + v.join('/')).join('  '));
  chk((keys['Ctrl+Shift+B'] || []).includes('showBackground') && (keys['Ctrl+Shift+X'] || []).includes('showSpeedPunk'), 'Show Background Strg+Umschalt+B, Show Curvature Strg+Umschalt+X');
  const edit = await p.evaluate(() => { document.querySelector('[data-menu="Edit"]') && document.querySelector('[data-menu="Edit"]').click(); return [...document.querySelectorAll('#menuPop .mi')].map((e) => e.textContent).join('|'); });
  chk((edit.match(/Next Sample Text/g) || []).length <= 1, 'Next Sample Text nicht doppelt im Edit-Menü');
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) { const L = a.font.layer('A', m); for (const P of L.paths) { P.pts.reverse(); } } window.__ff.changed(); window.__ff.runCmd('correctDirectionAll'); });
  chk(!errs.length, 'Correct Path Direction for all Masters läuft');
  chk(await p.evaluate(() => { const c = window.__ff.commands.find((x) => x.id === 'rerunFilter'); return (typeof c.label === 'function' ? c.label() : c.label) === 'Rerun Last Filter'; }), 'Rerun-Eintrag ohne Filter: Rerun Last Filter');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
