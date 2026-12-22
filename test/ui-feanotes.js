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
  const bar = await F(() => { const b2 = document.getElementById('feaNoteBar'); const a = document.querySelector('#feaHead a'); return { h: b2.hidden, t: b2.dataset.tag, u: a && a.href }; });
  ok(!bar.h && bar.t === 'liga' && /features_ko#tag-liga$/.test(bar.u), 'Klick auf liga: Notiz unter dem Code, Spec oben rechts ' + JSON.stringify(bar));
  await p.click('[data-fea-note="liga"]'); await p.keyboard.type('Nur f-Ligaturen'); await sleep(100);
  ok(await F(() => window.__ff.app.font.project.featureNotes && window.__ff.app.font.project.featureNotes.liga === 'Nur f-Ligaturen'), 'Notiz gespeichert');
  /* Cursor im Code wechselt die Leiste */
  ok(await F(() => document.getElementById('feaCode').value.startsWith('feature liga {') && !document.getElementById('feaCode').value.includes('ss01')), 'Editor zeigt nur den Code von liga');
  await F(() => { const b2 = [...document.querySelectorAll('[data-fea-line]')].find((x) => /ss01/.test(x.textContent)); b2.click(); }); await sleep(150);
  const bar2 = await F(() => { const b2 = document.getElementById('feaNoteBar'); return { t: b2.dataset.tag, u: document.querySelector('#feaHead a').href }; });
  ok(bar2.t === 'ss01' && /features_pt#tag-ss01---ss20$/.test(bar2.u), 'ss01 gewählt: Notiz und Spec folgen ' + JSON.stringify(bar2));
  /* eigene Snippets: Auswahl sichern, wieder einfügen, löschen; .plist lesen */
  await F(() => { const b2 = [...document.querySelectorAll('[data-fea-line]')].find((x) => /liga/.test(x.textContent)); b2.click(); }); await sleep(150);
  await F(() => { const ta = document.getElementById('feaCode'); const i = ta.value.indexOf('sub f i by f_i;'); ta.focus(); ta.setSelectionRange(i, i + 'sub f i by f_i;'.length); }); await sleep(50);
  await p.click('#feaSnip'); await sleep(120);
  await p.click('#snipTitle'); await p.keyboard.type('f-i'); await p.keyboard.press('Enter'); await sleep(120);
  ok(await F(() => (window.__ff.app.settings.feaSnippets || []).some((x) => x.title === 'f-i' && x.code === 'sub f i by f_i;')), 'Auswahl als eigenes Snippet gesichert');
  await F(() => { const ta = document.getElementById('feaCode'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }); await p.click('#feaSnip'); await sleep(120);
  ok(await F(() => /My Snippets/.test(document.getElementById('feaSnipMenu').textContent)), 'Menü zeigt „My Snippets“');
  await F(() => document.querySelector('[data-snip-own="0"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))); await sleep(100);
  ok(await F(() => (document.getElementById('feaCode').value.match(/sub f i by f_i;/g) || []).length === 2), 'eigenes Snippet eingefügt');
  await p.click('#feaSnip'); await sleep(120); await F(() => document.querySelector('[data-snip-del="0"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))); await sleep(100);
  ok(await F(() => !(window.__ff.app.settings.feaSnippets || []).length), 'Snippet gelöscht');
  await p.keyboard.press('Escape').catch(() => {});
  ok(await F(() => { const l = window.__ffSnip.parseSnippetPlist('<?xml version="1.0"?><plist version="1.0"><array><dict><key>title</key><string>Kern</string><key>code</key><string>pos A V -50;</string></dict></array></plist>'); const d = window.__ffSnip.parseSnippetPlist('<plist><dict><key>Zwei</key><string>sub a by b;</string></dict></plist>'); return l[0].title === 'Kern' && l[0].code === 'pos A V -50;' && d[0].title === 'Zwei'; }), 'Snippet-.plist (Liste und Wörterbuch) gelesen');
  await F(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  /* .glyphs hin und zurück */
  const back = await F(async () => { const t = window.__ff.glyphsText(); const s = typeof t === 'string' ? t : t.text; window.__ff.app.font.project.featureNotes = null; await window.__ff.openText(s, 'n.glyphs'); await new Promise((r) => setTimeout(r, 300)); return { has: /notes = "?Nur f-Ligaturen/.test(s), n: window.__ff.app.font.project.featureNotes }; });
  ok(back.has && back.n && back.n.liga === 'Nur f-Ligaturen', '.glyphs: Notiz im Feature gespeichert und wieder gelesen ' + JSON.stringify(back.n));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
