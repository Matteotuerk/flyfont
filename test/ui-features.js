// Strang Features: automatische Features sichtbar, „Generate automatically“ je Feature, locl, Stilset-Namen, Tokens, Kontext-Kerning
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  // Glyphen mit Endungen anlegen und mit Umrissen füllen (Kopie von a/i/f …)
  await p.evaluate(() => { window.__ff.addGlyphsFrom('a.ss01 f_i i.loclTRK fraction one.numr two.numr one.dnom two.dnom zero.zero a.sc periodcentered periodcentered.loclCAT idotaccent');
    const f = window.__ff.app.font; const m = f.masters[0]; const sq = (x) => ({ closed: true, pts: [[x, 0], [x + 80, 0], [x + 80, 500], [x, 500]].map((a) => ({ a, l: a.slice(), r: a.slice(), smooth: false })) });
    for (const g of f.glyphs) { const L = g.layers[m]; if (!L.paths.length && g.name !== 'space') L.paths.push(sq(50)); } f.touch(); });
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(150); await p.click('[data-page="features"]'); await sleep(150);
  const autos = await p.evaluate(() => [...document.querySelectorAll('[data-fea-sel]')].map((x) => x.dataset.feaSel));
  ok(['liga', 'ss01', 'locl', 'frac', 'smcp', 'zero'].every((t) => autos.includes(t)), 'Automatische Features in der Liste: ' + autos.join(' '));
  await p.click('[data-fea-sel="locl"]'); await sleep(100);
  const lc = await p.evaluate(() => document.querySelector('.feaGenCode').textContent);
  ok(/language TRK;\s*sub i by i\.loclTRK;/.test(lc) && /language AZE;/.test(lc) && /sub l periodcentered' l by periodcentered\.loclCAT/.test(lc), 'locl: Türkisch (+AZE …) und Katalanisch l·l');
  await p.screenshot({ path: '/tmp/ffshots/fea-auto.png' });
  // Automatik für liga ausschalten -> eigener Code
  await p.click('[data-fea-sel="liga"]'); await sleep(80); await p.click('#feaGenOn'); await sleep(120);
  let code = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/feature liga \{\n\s+sub f i by f_i;\n\} liga;/.test(code), 'liga als eigener Code übernommen');
  ok(await p.evaluate(() => !document.querySelector('[data-fea-sel="liga"]') && !!document.querySelector('[data-fea-auto="liga"]')), 'liga steht jetzt unter Features mit Schalter „auto“');
  await p.click('[data-fea-auto="liga"]'); await sleep(120); code = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/feature liga \{\s*# Automatic Code\s*\} liga;/.test(code), 'Schalter an: Inhalt wird „# Automatic Code“');
  await p.click('[data-fea-auto="liga"]'); await sleep(120); code = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/sub f i by f_i;/.test(code), 'Schalter aus: Code wieder sichtbar und bearbeitbar');
  // Stylistic Set Name
  await p.click('[data-fea-sel="ss01"]'); await sleep(120);
  await p.evaluate(() => { const el = document.querySelector('[data-ssname="ss01"]'); el.value = 'Single-storey a'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(40);
  ok(await p.evaluate(() => window.__ff.app.font.project.ssNames.ss01 === 'Single-storey a'), 'Name für ss01');
  await p.click('[data-sslang-add]'); await sleep(120);
  await p.evaluate(() => { const el = document.querySelector('[data-sslang-v="0"]'); el.value = 'Einstöckiges a'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(40);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.project.ssNameLangs.ss01; return L.length === 1 && L[0].language === 'DEU' && L[0].value === 'Einstöckiges a' && /language = DEU;\s*value = "Einstöckiges a"/.test(window.__ff.glyphsText()); }), 'Name in weiterer Sprache (+), in der Datei als Label');
  await p.click('[data-fea-back]'); await sleep(100);
  // Tokens
  await p.click('[data-fea-pick="tokens"]'); await sleep(80); ok(await p.evaluate(() => document.querySelectorAll('[data-fea-token]').length >= 6), 'Token-Liste');
  await p.evaluate(() => { const ta = document.querySelector('#feaCode'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); });
  await p.click('[data-fea-token="0"]'); await sleep(60); ok(/\$\[category == "Letter"\]/.test(await p.evaluate(() => window.__ff.app.font.project.features)), 'Token eingefügt');
  await p.evaluate(() => { const pr = window.__ff.app.font.project; pr.features = pr.features.replace('$[category == "Letter"]', ''); }); await p.click('[data-fea-pick-close]'); await sleep(60);
  // Kontext-Kerning
  await p.click('[data-fea-pick="ckern"]'); await sleep(80);
  const typeIn = async (sel, v) => { await p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); await sleep(30); };
  await typeIn('#ckBefore', 'f'); await typeIn('#ckLeft', 'T'); await typeIn('#ckRight', 'o'); await typeIn('#ckVal', '-40');
  ok(await p.evaluate(() => document.querySelector('#ckPrev').textContent) === "pos f T' -40 o;", 'Vorschau der Regel');
  await typeIn('#ckLeft', 'Tx'); ok(/not a glyph/.test(await p.evaluate(() => document.querySelector('#ckMsg').textContent)), 'Fehlende Glyphe wird gemeldet');
  await typeIn('#ckLeft', 'T'); await p.screenshot({ path: '/tmp/ffshots/fea-ckern.png' }); await p.click('[data-ck-insert]'); await sleep(100);
  code = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/feature kern \{\s*# Automatic Code\s*pos f T' -40 o;\s*\} kern;/.test(code), 'kern-Feature mit Kontext-Regel angelegt');
  await p.click('#feaCheck'); await sleep(150); ok(await p.evaluate(() => !document.querySelector('#feaErr li.err')), 'Compile ohne Fehler (' + await p.evaluate(() => document.querySelector('#feaOut').textContent) + ')');
  await p.screenshot({ path: '/tmp/ffshots/fea-list.png' });
  await p.keyboard.press('Escape'); await sleep(80);
  // Export und Datei für fontTools
  const files = await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.map((f) => [f.name, Array.from(f.data)]));
  fs.writeFileSync('/tmp/fea-test.otf', Buffer.from(files[0][1]));
  // Speichern und wieder öffnen: Stilset-Name und Code bleiben
  const txt = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'B.glyphs'), txt); await sleep(200);
  ok(await p.evaluate(() => (window.__ff.app.font.project.ssNames || {}).ss01 === 'Single-storey a' && /pos f T' -40 o;/.test(window.__ff.app.font.project.features)), 'Nach Speichern/Öffnen: ss01-Name und Kontext-Kerning erhalten');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
