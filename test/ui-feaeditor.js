// Feature-Editor: Farben, Fehlerzeilen, Vorschläge (Tab übernimmt), Bausteine
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { window.__ff.app.font.project.features = '@Vowels = [a e i o u];\nfeature liga {\n    sub a by a.nix\n} liga;\n'; window.__ff.runCmd('fontInfo'); }); await sleep(150);
  await p.click('[data-page="features"]'); await sleep(150);
  ok(await F(() => !!document.querySelector('.feaEd .feaHl .fk') && !!document.querySelector('.feaHl .fl') && !!document.querySelector('.feaHl .fg')), 'Farben: Schlüsselwörter, Klassen, Tags');
  await p.click('#feaCheck'); await sleep(200);
  ok(await F(() => document.querySelectorAll('.feaHl .feErrLine').length >= 1 && !!document.querySelector('#feaNums .feErrNum')), 'Fehlerzeile im Code und in der Zeilennummer markiert');
  await p.focus('#feaCode'); await F(() => { const t = document.getElementById('feaCode'); t.setSelectionRange(t.value.length, t.value.length); }); await p.keyboard.type('sub @Vo'); await sleep(120);
  ok(await F(() => !document.querySelector('.feaAc').hidden && document.querySelector('.feaAcI.on').textContent.startsWith('@Vowels')), 'Vorschlag für Klasse');
  await p.keyboard.press('Tab'); await sleep(80);
  ok(await F(() => document.getElementById('feaCode').value.endsWith('sub @Vowels') && window.__ff.app.font.project.features.endsWith('sub @Vowels')), 'Tab übernimmt den Vorschlag (auch ins Projekt)');
  await p.keyboard.type(' by langu'); await sleep(100); ok(await F(() => !document.querySelector('.feaAc').hidden && [...document.querySelectorAll('.feaAcI')].some((d) => d.textContent.startsWith('language'))), 'Vorschlag für Schlüsselwort');
  await p.keyboard.press('Escape'); await sleep(50); ok(await F(() => document.querySelector('.feaAc').hidden), 'Esc schließt Vorschläge');
  await p.click('#feaSnip'); await sleep(80); ok(await F(() => document.querySelectorAll('#feaSnipMenu [data-snip]').length >= 10), 'Bausteine-Menü');
  await F(() => { const d = [...document.querySelectorAll('#feaSnipMenu [data-snip]')].find((x) => x.textContent === 'Only in the variable font'); d.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }); await sleep(80);
  ok(await F(() => /#ifdef VARIABLE\ncondition 600 < wght;/.test(window.__ff.app.font.project.features)), 'Baustein eingefügt');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
