// Feature-Code: Tokens wie im Handbuch (Klammern, class(), mehrere Sprachen, Mehrfach-Ersetzung mit Klassen, } ;) und Alt-Klick zeigt den Wert
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const fea = 'languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nlanguagesystem latn TRK;\nlanguagesystem latn AZE;\n@N = [a b c x];\n@S=[a b];\n@L=[c d];\n@R=[e f];\nfeature locl {\nscript latn;\nlanguage AZE TRK;\n sub i by j;\n} locl;\nfeature ccmp {\n lookup MULTI {\n  sub @S by @L @R;\n } ;\n} ccmp;\nfeature smcp {\n sub [$[name in class(N) AND (case == lower OR name == B)]] by z;\n} smcp;\nfeature calt {\n delete b;\n del c\' d;\n} calt;';
  const r = await p.evaluate((fea) => { const a = window.__ff.app; const sq = (x) => [[x, 0], [x + 50, 0], [x + 50, 500], [x, 500]].map((q) => ({ a: q, l: q, r: q })); for (const g of a.font.glyphs) a.font.layer(g.name, a.master).paths = [{ closed: true, pts: sq(50) }];
    const P = a.font.project; P.features = fea; window.__ff.changed('font'); const r = window.__ff.exportFonts({ otf: true }); return { w: r.warnings, d: Array.from(r.files[0].data) }; }, fea);
  ok(!r.w.some((x) => /Feature/i.test(x)), 'keine Feature-Warnungen: ' + r.w.join(' | '));
  fs.writeFileSync('/tmp/fk.otf', Buffer.from(r.d));
  const g = JSON.parse(execFileSync('python3', ['-c', `import json
from fontTools.ttLib import TTFont
f=TTFont('/tmp/fk.otf'); g=f['GSUB'].table; out={'langs':{},'maps':{}}
for sr in g.ScriptList.ScriptRecord:
  for l in sr.Script.LangSysRecord: out['langs'][l.LangSysTag.strip()]=[g.FeatureList.FeatureRecord[i].FeatureTag for i in l.LangSys.FeatureIndex]
for fr in g.FeatureList.FeatureRecord:
  m={}
  for li in fr.Feature.LookupListIndex:
    for st in g.LookupList.Lookup[li].SubTable: m.update(getattr(getattr(st,'ExtSubTable',st),'mapping',{}) or {})
  out['maps'][fr.FeatureTag]=m
print(json.dumps(out))`]).toString());
  ok(g.langs.AZE.includes('locl') && g.langs.TRK.includes('locl'), 'language AZE TRK; gilt für beide: ' + JSON.stringify(g.langs));
  ok(JSON.stringify(g.maps.ccmp.b) === '["d","f"]' && JSON.stringify(g.maps.ccmp.a) === '["c","e"]', 'Mehrfach-Ersetzung mit Klassen paarweise: ' + JSON.stringify(g.maps.ccmp));
  ok(JSON.stringify(g.maps.calt.b) === '[]', 'delete b → Glyphe entfernt: ' + JSON.stringify(g.maps.calt));
  ok(Object.keys(g.maps.smcp).sort().join() === 'a,b,c,x', 'Prädikat mit class() und Klammern: ' + Object.keys(g.maps.smcp));
  // Alt-Klick im Editor
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.numbers = ['pad']; P.masters[0].numberValues = { pad: 12 }; window.__ff.runCmd('fontInfo'); }); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('.shTabs button')].find((x) => x.textContent.trim() === 'Features').click()); await sleep(200);
  const has = await p.evaluate(() => !!document.querySelector('#feaCode'));
  if (!has) await p.evaluate(() => { const b = [...document.querySelectorAll('[data-fea-sel]')].find((x) => x.dataset.feaSel !== '__ls'); if (b) b.click(); });
  await sleep(150);
  const click = (txt, off) => p.evaluate((txt, off) => { const ta = document.querySelector('#feaCode'); ta.value = txt; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.setSelectionRange(off, off); ta.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true, clientX: 500, clientY: 300 })); const m = document.querySelector('#feaTokPop'); return m ? m.textContent : null; }, txt, off);
  const t1 = await click('pos a <$pad 0 ${pad*2} 0>;', 18); ok(t1 && /= 24/.test(t1), 'Alt-Klick ${pad*2} → 24: ' + t1);
  const t2 = await click('sub [$[case == upper]] by x;', 10); ok(t2 && /26 glyphs/.test(t2) && /A B C D/.test(t2), 'Alt-Klick Prädikat → Glyphenliste: ' + (t2 || '').slice(0, 80));
  const t3 = await click('pos a <${a:width} 0 0 0>;', 10); ok(t3 && /= \d+/.test(t3), 'Alt-Klick ${a:width}: ' + t3);
  await click('sub [$[case == upper]] by x;', 10); await p.screenshot({ path: '/tmp/featok.png' });
  /* + Feature › cpsp: Capital Spacing mit Großbuchstaben */
  await p.evaluate(() => { const b = document.querySelector('[data-fea-pick="addFea"]'); if (b) b.click(); }); await sleep(150);
  await p.evaluate(() => { const b = document.querySelector('[data-fea-new="cpsp"]'); if (b) b.click(); }); await sleep(200);
  const cp = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/feature cpsp \{[\s\S]*pos @CPSP_Uppercase <5 0 10 0>;/.test(cp) && /@CPSP_Uppercase = \[A B C/.test(cp), 'cpsp aus dem Plus-Menü');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' '));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
