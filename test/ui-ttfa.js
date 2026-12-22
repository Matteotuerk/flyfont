// TrueType-Autohint: Window › TrueType Autohint… (Optionen ↔ Text, speichern/laden) und Export mit externem ttfautohint.
// Die Windows-App ruft ttfautohint über Tauri auf; hier ersetzt ein Node-Aufruf von „python -m ttfautohint“ diesen Weg
// (ttfautohint-py in /tmp/ttfa/v, pip install ttfautohint-py). Ohne das Programm wird der Export-Teil übersprungen.
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process'); const os = require('os'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PY = '/tmp/ttfa/v/bin/python'; const HAVE = fs.existsSync(PY);
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); let calls = 0, ctlSeen = null;
  await p.exposeFunction('__ttfaNode', (cmd, a) => {
    if (cmd === 'ttfautohint_version') return execFileSync(PY, ['-m', 'ttfautohint', '--version']).toString().split('\n')[0];
    calls++; const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ttfa-')); fs.writeFileSync(d + '/in.ttf', Buffer.from(a.font));
    const ctl = a.control ? (fs.writeFileSync(d + '/ctl.txt', a.control), ['-m', d + '/ctl.txt']) : []; if (a.control) ctlSeen = a.control;
    execFileSync(PY, ['-m', 'ttfautohint', ...a.args, ...ctl, d + '/in.ttf', d + '/out.ttf']); return Array.from(fs.readFileSync(d + '/out.ttf'));
  });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // Browser ohne Windows-App: Hinweis, Test-Knopf aus
  await p.evaluate(() => { window.__ff.runCmd('ttfAutohint'); }); await sleep(200);
  chk(await p.$eval('#taTest', (e) => e.disabled) && /Windows app/.test(await p.$eval('#dlgBody', (e) => e.textContent)), 'im Browser: Hinweis, Test-Knopf aus');
  await p.click('#taOn'); await p.$eval('#ta_r', (e) => { e.value = '40'; }); await p.click('#ta_W'); await p.$eval('#taRest', (e) => { e.value = '--stem-width-mode=nnn'; });
  await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const pr = await p.evaluate(() => { const P = window.__ff.app.font.project; return [P.ttfAutohint, P.ttfAutohintOptions]; });
  chk(pr[0] === true && pr[1] === '--hinting-range-max=40 --windows-compatibility --stem-width-mode=nnn', 'Optionen als Text ' + JSON.stringify(pr));
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/name = "TTFAutohint options";\s*value = "--hinting-range-max=40 --windows-compatibility --stem-width-mode=nnn";/.test(txt), 'als Parameter in der .glyphs-Datei');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  await p.evaluate(() => { window.__ff.runCmd('ttfAutohint'); }); await sleep(200);
  chk(await p.evaluate(() => document.querySelector('#taOn').checked && document.querySelector('#ta_r').value === '40' && document.querySelector('#ta_W').checked && document.querySelector('#taRest').value === '--stem-width-mode=nnn'), 'wieder geladen: Fenster zeigt dieselben Werte');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
  // Export ohne Windows-App: Hinweis statt Fehler
  const tables = (u8) => { const n = (u8[4] << 8) | u8[5]; const t = []; for (let i = 0; i < n; i++) t.push(String.fromCharCode(...u8.slice(12 + 16 * i, 16 + 16 * i))); return t; };
  const doExport = async (flavor) => {
    await p.evaluate(() => { window.__dl = []; if (!window.__oc) { window.__oc = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return window.__oc(bl); }; } window.__ff.runCmd('export'); }); await sleep(400);
    await p.evaluate((fl) => { if (fl === 'web') { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="ttf"]').checked = true; const pl = document.querySelector('#exPlain'); if (pl.checked) pl.click(); for (const id of ['#exWoff', '#exWoff2']) { const w = document.querySelector(id); if (!w.checked) w.click(); } } else { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="ttf"]').checked = true; const pl = document.querySelector('#exPlain'); if (!pl.checked) pl.click(); for (const id of ['#exWoff', '#exWoff2']) { const x = document.querySelector(id); if (x.checked) x.click(); } } const c = document.querySelector('#exC'); if (c.checked) c.click(); const d = document.querySelector('#exD'); if (d && d.checked) d.click(); }, flavor);
    await p.click('#dlgBtns [data-i="1"]'); for (let i = 0; i < 60; i++) { await sleep(250); if (await p.evaluate(() => window.__dl.length)) break; } await sleep(300);
    return p.evaluate(async () => Promise.all(window.__dl.map(async (bl) => Array.from(new Uint8Array(await bl.arrayBuffer())))));
  };
  let f0 = await doExport('ttf'); chk(f0.length >= 1 && !tables(f0[0]).includes('fpgm'), 'Browser: TTF ohne TrueType-Hints exportiert');
  if (!HAVE) { console.log('übersprungen: ttfautohint-py fehlt'); }
  else {
    await p.evaluate(() => { window.__TAURI__ = { core: { invoke: (c, a) => window.__ttfaNode(c, a) } }; window.__ff.app.settings.exportAsk = false; });
    await p.evaluate(() => { window.__ff.runCmd('ttfAutohint'); }); await sleep(200); await p.click('#taTest'); await sleep(1500);
    chk(/Found: ttfautohint 1\./.test(await p.$eval('#taMsg', (e) => e.textContent)), 'Test-Knopf findet ttfautohint');
    await p.click('#dlgBtns [data-i="0"]'); await sleep(100);
    const f1 = await doExport('ttf'); const t1 = f1.length ? tables(f1[0]) : [];
    chk(calls >= 1 && ['fpgm', 'prep', 'cvt '].every((x) => t1.includes(x)), 'TTF mit ttfautohint gehintet ' + t1.join(','));
    // TTFAutohint control instructions → Steuerdatei
    await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).concat([{ name: 'TTFAutohint control instructions', value: 'a touch 2 yshift 0.5 @ 12' }]); });
    const fc = await doExport('ttf'); chk(ctlSeen === 'a touch 2 yshift 0.5 @ 12' && fc.length && tables(fc[0]).includes('fpgm'), 'TTFAutohint control instructions als Steuerdatei übergeben');
    await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.customParams = pj.customParams.filter((c) => c.name !== 'TTFAutohint control instructions'); });
    const c0 = calls; const f2 = await doExport('web'); const w = f2.find((u) => String.fromCharCode(...u.slice(0, 4)) === 'wOFF');
    const wt = []; if (w) { const n = (w[12] << 8) | w[13]; for (let i = 0; i < n; i++) wt.push(String.fromCharCode(...w.slice(44 + 20 * i, 48 + 20 * i))); }
    chk(calls > c0 && wt.includes('fpgm'), 'WOFF ebenfalls gehintet ' + wt.join(','));
    const c1 = calls; await p.evaluate(() => { window.__ff.openEdit(['a', 'n'], false); window.__ff.runCmd('hintingPreview'); }); await sleep(2500);
    chk(calls > c1 && (await p.$$eval('#hpA .hpLine', (x) => x.length)) === 13, 'Hinting Preview nutzt ttfautohint'); await p.screenshot({ path: '/tmp/ffshots/ttfa-preview.png' }); await p.click('#dlgBtns [data-i="0"]');
    await p.evaluate(() => { window.__ff.app.settings.ttView = { on: false, ppem: 16, mode: 'gray' }; window.__ff.openEdit(['n'], false); window.__ff.runCmd('ttView'); }); await sleep(3000); await p.evaluate(() => window.__ff.changed('view')); await sleep(400);
    chk(/ttfautohint/.test(await p.$eval('#ttWater .ttwH', (e) => e.textContent)), 'TrueType-Pixel aus der gehinteten Schrift');
  }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
