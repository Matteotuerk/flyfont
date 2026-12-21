// Features: Notiz und Spec-Link je Feature (Klick in der Liste oder Cursor im Code), Notiz bleibt in .glyphs erhalten
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { const P = window.__ff.app.font.project; P.features = '@X = [a b];\n\nfeature liga {\n  sub f i by f_i;\n} liga;\n\nfeature ss01 {\n  sub a by b;\n} ss01;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(200);
  await p.click('[data-page="features"]'); await sleep(200);
  ok(await F(() => document.getElementById('feaNoteBar').hidden), 'ohne Auswahl keine Notizleiste');
  await F(() => { const b2 = [...document.querySelectorAll('[data-fea-line]')].find((x) => /liga/.test(x.textContent)); b2.click(); }); await sleep(150);
  const bar = await F(() => { const b2 = document.getElementById('feaNoteBar'); const a = b2.querySelector('a'); return { h: b2.hidden, t: b2.dataset.tag, u: a && a.href }; });
  ok(!bar.h && bar.t === 'liga' && /features_ko#tag-liga$/.test(bar.u), 'Klick auf liga: Notizleiste mit Spec-Link ' + JSON.stringify(bar));
  await p.click('[data-fea-note="liga"]'); await p.keyboard.type('Nur f-Ligaturen'); await sleep(100);
  ok(await F(() => window.__ff.app.font.project.featureNotes && window.__ff.app.font.project.featureNotes.liga === 'Nur f-Ligaturen'), 'Notiz gespeichert');
  /* Cursor im Code wechselt die Leiste */
  await F(() => { const ta = document.getElementById('feaCode'); const i = ta.value.indexOf('sub a by b'); ta.focus(); ta.setSelectionRange(i, i); ta.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); await sleep(120);
  const bar2 = await F(() => { const b2 = document.getElementById('feaNoteBar'); return { t: b2.dataset.tag, u: b2.querySelector('a').href }; });
  ok(bar2.t === 'ss01' && /features_pt#tag-ss01---ss20$/.test(bar2.u), 'Cursor in ss01: Leiste folgt ' + JSON.stringify(bar2));
  await F(() => document.getElementById('sheet').click()); await sleep(150);
  /* .glyphs hin und zurück */
  const back = await F(async () => { const t = window.__ff.glyphsText(); const s = typeof t === 'string' ? t : t.text; window.__ff.app.font.project.featureNotes = null; await window.__ff.openText(s, 'n.glyphs'); await new Promise((r) => setTimeout(r, 300)); return { has: /notes = "?Nur f-Ligaturen/.test(s), n: window.__ff.app.font.project.featureNotes }; });
  ok(back.has && back.n && back.n.liga === 'Nur f-Ligaturen', '.glyphs: Notiz im Feature gespeichert und wieder gelesen ' + JSON.stringify(back.n));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
