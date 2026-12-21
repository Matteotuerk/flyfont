// Plugin Manager: Suche, Filter Aktiv/Inaktiv, Updates für aus dem Netz installierte Skripte
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const v2 = '#MenuTitle: Widen\n__doc__ = """Wider, version 2"""\nprint(2)\n';
  await F(async (v2) => { const S = window.__ffus.store; await S.write('Scripts', 'Widen.py', '#MenuTitle: Widen\n__doc__ = """Makes glyphs wider"""\nprint(1)\n'); await S.write('Scripts', 'Clean.py', '#MenuTitle: Clean Up Names\nprint(0)\n');
    window.__ff.app.settings.pmSources = { 'Scripts|Widen.py': 'data:text/plain;charset=utf-8,' + encodeURIComponent(v2) }; await window.__ffus.reloadScripts(true); window.__ffus.openPluginManager('scripts'); }, v2); await sleep(300);
  ok(await F(() => document.querySelectorAll('.pmRow[data-pm-text]').length === 2 && !!document.getElementById('pmSearch')), 'Skripte-Liste mit Suchfeld');
  ok(await F(() => /Makes glyphs wider/.test(document.querySelector('.pm').textContent) && /from URL/.test(document.querySelector('.pm').textContent)), 'Beschreibung und Herkunft sichtbar');
  await p.type('#pmSearch', 'wider'); await sleep(100);
  ok(await F(() => [...document.querySelectorAll('.pmRow[data-pm-text]')].filter((r) => !r.hidden).map((r) => r.querySelector('b').textContent).join() === 'Widen'), 'Suche nach Beschreibung findet nur Widen');
  await F(() => { const i = document.getElementById('pmSearch'); i.value = 'xyz'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  ok(await F(() => !document.querySelector('.pmNone').hidden), '„Nothing matches.“ bei keinem Treffer');
  await F(() => { const i = document.getElementById('pmSearch'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  await p.click('[data-pm-check]'); await sleep(800);
  ok(await F(() => !!document.querySelector('[data-pm-update="Scripts|Widen.py"]')), 'Check for Updates zeigt „Update“ bei Widen');
  await p.click('[data-pm-update="Scripts|Widen.py"]'); await sleep(500);
  ok(await F(async () => { const l = await window.__ffus.store.list('Scripts'); const f = l.find((x) => x.name === 'Widen.py'); return f && /version 2/.test(f.code); }), 'Update ersetzt den Code');
  ok(await F(() => !document.querySelector('[data-pm-update]')), 'danach kein Update-Knopf mehr');
  /* Plugins-Filter */
  await F(async () => { await window.__ffus.store.write('Plugins', 'A.py', 'from GlyphsApp.plugins import *\nclass A(GeneralPlugin):\n    def settings(self):\n        self.name = "Alpha"\n'); await window.__ffus.store.write('Plugins', 'B.py', 'from GlyphsApp.plugins import *\nclass B(GeneralPlugin):\n    def settings(self):\n        self.name = "Beta"\n'); window.__ff.app.settings.disabledPlugins = ['B.py']; document.querySelector('#dlgBtns .primary').click(); setTimeout(() => window.__ffus.openPluginManager('plugins'), 30); }); await sleep(400);
  await F(() => { const s = document.getElementById('pmState'); s.value = 'off'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(80);
  ok(await F(() => [...document.querySelectorAll('.pmRow[data-pm-text]')].filter((r) => !r.hidden).map((r) => r.querySelector('em').textContent.split(' ')[0]).join() === 'B.py'), 'Filter „Inactive“ zeigt nur B.py');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
