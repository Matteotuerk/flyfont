// File › Import › Features…: .fea-Datei übernehmen (zusammenführen oder ersetzen)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const FEA = `languagesystem DFLT dflt;
languagesystem latn dflt;
# Kommentar mit { Klammer
@UC = [A B C];
lookup L1 { sub a by b; } L1;
feature liga { sub f i by fi; # Kommentar }
} liga;
feature ss01 { featureNames { name "Alt"; }; sub a by b; } ss01;
include(extra.fea);
`;
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const r = await p.evaluate((F) => { const { feaItems, mergeFea, summarizeFea } = window.__ffFea;
    const sm = summarizeFea(F); const ex = 'languagesystem DFLT dflt;\n@LC = [a b];\nfeature liga { sub f f by f_f; } liga;\nfeature kern { pos A V -50; } kern;\n';
    const m = mergeFea(ex, F, 'merge'); const rp = mergeFea(ex, F, 'replace');
    return { sm, m, rp, n: feaItems(F).length }; }, FEA);
  ok(r.sm.features.join() === 'liga,ss01' && r.sm.classes.join() === 'UC' && r.sm.lookups.join() === 'L1' && r.sm.includes.join() === 'extra.fea', 'erkannt: ' + JSON.stringify(r.sm));
  ok(/sub f i by fi/.test(r.m) && !/f_f/.test(r.m) && /pos A V -50/.test(r.m) && /feature ss01/.test(r.m) && /@LC/.test(r.m) && /@UC/.test(r.m) && !/include/.test(r.m), 'zusammengeführt: liga ersetzt, kern bleibt, ss01 + Klassen dazu');
  ok((r.m.match(/languagesystem DFLT dflt/g) || []).length === 1 && /languagesystem latn dflt/.test(r.m), 'languagesystem nicht doppelt');
  ok(r.m.indexOf('@UC') < r.m.indexOf('feature liga') && r.m.indexOf('lookup L1') < r.m.indexOf('feature liga'), 'Klassen/Lookups vor den Features');
  ok(!/kern/.test(r.rp), 'Ersetzen nimmt nur den neuen Code');
  // Dialog über das Menü (Datei direkt übergeben)
  await p.evaluate((F) => { window.__ff.app.font.project.features = 'feature liga { sub f f by f_f; } liga;\n'; window.__ffFea.importFeaDlg(F).then((x) => { window.__res = x; }); }, FEA); await sleep(200);
  const txt = await p.evaluate(() => document.querySelector('#dlgBody').textContent);
  ok(/2 feature\(s\)/.test(txt) && /replaces liga/.test(txt) && /include\(\)/.test(txt), 'Dialog zeigt Inhalt, Ersetzungen und include-Hinweis');
  await p.screenshot({ path: '/tmp/ui-feaimport.png' });
  await p.click('#dlgBtns .primary'); await sleep(200);
  const after = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/feature ss01/.test(after) && !/f_f/.test(after), 'Code übernommen');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(150);
  const undone = await p.evaluate(() => window.__ff.app.font.project.features);
  ok(/f_f/.test(undone), 'Rückgängig stellt alten Code her');
  ok(await p.evaluate(() => window.__ff.commands && !!(window.__ff.commands.get ? window.__ff.commands.get('importFea') : window.__ff.commands.find((c) => c.id === 'importFea'))), 'Befehl File › Import › Features…');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
