// Font Info › Features wie Glyphs 4: + je Gruppe, − mit Mehrfachauswahl, Fehlerzeichen in der Liste, Korrektur-Knopf, Alt-Klick-Vorschau, Suchen, Tastatur in der Tag-Liste
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), txt); await sleep(300);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { window.__ff.app.font.project.features = '@Vow = [a n];\n@Two = [h m];\nfeature liga {\n    sub a by adieresis;\n} liga;\nfeature salt {\n    sub n by hh;\n} salt;\n'; window.__ff.runCmd('fontInfo'); }); await sleep(150);
  await p.click('[data-page="features"]'); await sleep(150);
  const code = () => F(() => window.__ff.app.font.project.features);

  ok(await F(() => ['Prefix', 'Classes', 'Features'].every((k) => [...document.querySelectorAll('.fiGrpT')].some((x) => x.textContent.startsWith(k) && x.querySelector('.feaGPlus')))), '+ bei Prefix, Classes und Features');
  await p.click('[data-fea-prefix-new]'); await sleep(150);
  ok(/^# Prefix: Prefix\n/.test(await code()) && await F(() => [...document.querySelectorAll('[data-fea-line] b')].some((x) => x.textContent === 'Prefix')), 'Präfix hinzugefügt und in der Liste');
  ok(await F(() => document.querySelector('.fiSideBar [data-fea-del]') && document.querySelector('.fiSideBar').firstElementChild.dataset.feaDel !== undefined), '− unten links');
  // Mehrfachauswahl mit Strg und Löschen
  const btnOf = (name) => F((n) => { const x = [...document.querySelectorAll('[data-fea-line]')].find((q) => q.querySelector('b') && q.querySelector('b').textContent.trim().startsWith(n)); return x ? x.dataset.feaLine : null; }, name);
  const l1 = await btnOf('@Two'), l2 = await btnOf('salt');
  await p.click('[data-fea-line="' + l1 + '"]'); await sleep(80); await p.keyboard.down('Control'); await p.click('[data-fea-line="' + l2 + '"]'); await p.keyboard.up('Control'); await sleep(80);
  ok(await F(() => document.querySelectorAll('[data-fea-line].on').length === 2), 'Strg-Klick wählt zwei Einträge');
  await p.click('[data-fea-del]'); await sleep(150);
  const c2 = await code(); ok(!/@Two/.test(c2) && !/feature salt/.test(c2) && /@Vow/.test(c2) && /feature liga/.test(c2), '− löscht genau die gewählten Einträge');
  // Fehler: unbekannte Glyphe → Zeichen in der Liste + Korrektur
  await F(() => { const p0 = window.__ff.app.font.project; p0.features = p0.features.replace('adieresis', 'adiersis'); const ta = document.getElementById('feaCode'); ta.value = p0.features; }); await p.click('#feaCheck'); await sleep(300);
  ok(await F(() => !!document.querySelector('[data-fea-line] .feaErrMk')), 'Fehlerzeichen am Eintrag in der Liste');
  ok(await F(() => !!document.querySelector('#feaErr .feaFix')), 'Korrektur-Knopf in der Fehlerliste (' + (await F(() => document.getElementById('feaErr').textContent.slice(0, 120))) + ')');
  await p.click('#feaErr .feaFix'); await sleep(300);
  ok(/sub a by adieresis;/.test(await code()) && await F(() => !document.querySelector('[data-fea-line] .feaErrMk')), 'Korrektur angewendet, Fehler weg');
  // Alt-Klick auf Klassennamen: Vorschau
  await F(() => { const ta = document.getElementById('feaCode'); ta.focus(); const i = ta.value.indexOf('@Vow') + 2; ta.setSelectionRange(i, i); ta.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true, clientX: 300, clientY: 300 })); }); await sleep(300);
  ok(await F(() => { const m = document.getElementById('feaTokPop'); return m && /2 glyphs/.test(m.textContent) && !!m.querySelector('canvas'); }), 'Alt-Klick auf @Klasse zeigt die Glyphen');
  await F(() => { const m = document.getElementById('feaTokPop'); if (m) m.remove(); });
  // Strg+F
  await p.click('#feaCode'); await p.keyboard.down('Control'); await p.keyboard.press('f'); await p.keyboard.up('Control'); await sleep(100);
  ok(await F(() => !!document.querySelector('.feaFind .feaFindQ') && document.activeElement.classList.contains('feaFindQ')), 'Strg+F öffnet die Suche');
  await p.keyboard.type('liga'); await p.keyboard.press('Enter'); await sleep(80);
  ok(await F(() => { const ta = document.getElementById('feaCode'); return ta.value.slice(ta.selectionStart, ta.selectionEnd) === 'liga'; }), 'Enter springt zum Treffer');
  await p.keyboard.press('Escape'); await sleep(80); ok(await F(() => !document.querySelector('.feaFind') && !document.getElementById('fiSheet').hidden), 'Esc schließt nur die Suche');
  // + Feature: Pfeiltasten + Return
  await F(() => [...document.querySelectorAll('.fiGrpT')].find((x) => x.textContent.startsWith('Features')).querySelector('.feaGPlus').click()); await sleep(150);
  await p.click('#feaTagQ'); await p.keyboard.type('small cap'); await sleep(80); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await sleep(150);
  ok(/feature (smcp|c2sc|pcap|c2pc)/.test(await code()), 'Tag-Liste: Pfeil + Return fügt das Feature ein');

  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
