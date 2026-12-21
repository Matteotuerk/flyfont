// Window › Kerning: schwebendes Fenster, Baum nach linker Seite, Cursor-Paar markiert und läuft mit, Zähler, Zahnrad-Menü
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { const f = window.__ff.app.font; for (const n of ['V', 'W']) { f.glyph(n).leftGroup = 'V'; f.glyph(n).rightGroup = 'V'; } for (const n of ['O', 'Q']) { f.glyph(n).leftGroup = 'O'; f.glyph(n).rightGroup = 'O'; }
    f.project.kerning = [{ left: '@V', right: 'A', value: -80, mv: {} }, { left: 'T', right: '@O', value: -80, mv: {} }, { left: 'T', right: 'a', value: -60, mv: {} }];
    window.__ff.openEdit(['T', 'O', 'V', 'A'], false); window.__ff.setTool('text'); const a = window.__ff.app; const t = a.tabs[a.tab]; t.cursor = 1; t.active = 0; window.__ff.changed('font'); }); await sleep(200);
  await F(() => { window.__ff.runCmd('kerning'); }); await sleep(200);
  ok(await F(() => !document.getElementById('kernFloat').hidden && document.getElementById('sheet').hidden !== false), 'schwebendes Fenster, kein Blatt davor');
  ok(await F(() => [...document.querySelectorAll('.kfL')].map((x) => x.textContent.replace(/[▼▶]/g, '').replace(/\d+$/, '')).join(',') === 'T,@V'), 'Baum nach linker Seite (Glyphen vor Gruppen)');
  ok(await F(() => !!document.querySelector('.kfL .kfG') && !!document.querySelector('.kfL .kfN')), 'Gruppen und Glyphen unterschiedlich gefärbt');
  ok(await F(() => { const r = document.querySelector('.kfR.on'); return r && r.textContent.startsWith('@O'); }), 'Cursor-Paar T|O → T @O markiert');
  ok(await F(() => /3 Pairs/.test(document.querySelector('.kfFoot').textContent)), 'Zähler „3 Pairs“');
  // weiterkernen im Text: Cursor auf V|A, Wert ändern
  await F(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.cursor = 3; window.__ff.changed('active'); }); await sleep(120);
  ok(await F(() => { const r = document.querySelector('.kfR.on'); return r && r.textContent.startsWith('A') && r.closest('.kfList') && true; }), 'Markierung läuft mit (V|A → @V A)');
  await F(() => { window.__ff.runCmd('kernMinus') || null; }); await sleep(50);
  await F(() => { const a = window.__ff.app; const k = a.font.project.kerning.find((x) => x.left === '@V'); k.value = -90; k.mv = { [a.master]: -90 }; window.__ff.changed('font'); }); await sleep(150);
  ok(await F(() => document.querySelector('.kfR.on input').value === '-90'), 'Wert läuft live mit');
  await F(() => { const i = document.querySelector('.kfR.on input'); i.value = '-100'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  ok(await F(() => window.__ff.app.font.project.kerning.find((x) => x.left === '@V').mv[window.__ff.app.master] === -100), 'Wert im Fenster ändern');
  // Suche
  await F(() => { const s = document.getElementById('kfQ'); s.value = 'a'; s.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  ok(await F(() => /2 Pairs/.test(document.querySelector('.kfFoot').textContent)), 'Suche „a“ → 2 Paare');
  // Text bleibt bedienbar: Fenster blockiert nicht
  ok(await F(() => { const r = document.getElementById('kernFloat').getBoundingClientRect(); return r.width < 400; }), 'kleines Fenster');
  await F(() => document.querySelector('.kfGear').click()); await sleep(80);
  ok(await F(() => !!document.querySelector('#kfMenu [data-g="table"]')), 'Zahnrad-Menü mit Table View');
  await F(() => document.querySelector('#kfMenu [data-g="table"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))); await sleep(120);
  ok(await F(() => !!document.querySelector('.kwTable')), 'Tabellen-Ansicht bleibt erreichbar');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
