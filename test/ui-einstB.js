// Runde 3 (Zuteilung Bauteile): Preferences „Open the font view as a list“ in beide Richtungen, Plugin Manager mit Bild, Website, Spenden
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack || String(e)));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(300);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  const listShown = () => ev(() => { const l = document.querySelector('#fontList'); return !!(l && !l.hidden && l.offsetParent); });
  const setChk = async (v) => { await ev(() => window.__ff.runCmd('preferences')); await sleep(250); const has = await ev(() => !!document.querySelector('#pfList')); if (!has) { await ev(() => { const t = document.querySelector('#sheet [data-pp="appearance"]'); if (t) t.click(); }); await sleep(200); }
    await ev((v) => { const c = document.querySelector('#pfList'); if (c && c.checked !== v) c.click(); }, v); await sleep(250); await p.keyboard.press('Escape'); await sleep(200); };
  ok(!(await listShown()), 'Start: Raster');
  await setChk(true); ok(await listShown(), 'Häkchen an: Liste');
  await setChk(false); ok(!(await listShown()), 'Häkchen aus: wieder Raster');
  // Plugin Manager: Eintrag mit Vorschaubild, Website, Spenden
  const cat = JSON.stringify({ packages: { plugins: [{ titles: { en: 'Demo Tool' }, url: 'https://example.org/Demo.py', descriptions: { en: 'Does demo things' }, screenshot: 'data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2220%22><rect width=%2240%22 height=%2220%22 fill=%22%232f6fdf%22/></svg>', website: 'https://example.org/demo', donationURL: 'https://example.org/donate' }] } });
  await ev((cat) => { const a = window.__ff.app; a.settings.pmDirectory = false; a.settings.pluginRepos = ['data:application/json,' + encodeURIComponent(cat)]; window.__ffus.openPluginManager('plugins'); }, cat); await sleep(800);
  const r = await ev(() => { const row = [...document.querySelectorAll('.pmRow')].find((x) => /Demo Tool/.test(x.textContent)); if (!row) return null; return { img: !!row.querySelector('img.pmShot'), web: (row.querySelector('.pmLinks a') || {}).href || '', don: !!row.querySelector('.pmDonate') }; });
  ok(r && r.img, 'Vorschaubild im Eintrag'); ok(r && /example\.org\/demo/.test(r.web), 'Link zur Website'); ok(r && r.don, 'Spendensymbol');
  await ev(() => document.querySelector('img.pmShot').click()); await sleep(150);
  ok(await ev(() => !!document.querySelector('.pmShotBig img')), 'Klick vergrößert das Bild');
  await ev(() => document.querySelector('.pmShotBig').click()); await sleep(100); ok(await ev(() => !document.querySelector('.pmShotBig')), 'Klick schließt es wieder');
  // FE3-236: Modules mit Suche und Filter; FE3-241: automatische Updates
  await ev(() => { document.querySelector('#dlgBtns .primary').click(); }); await sleep(150);
  await ev(() => { window.__ff.app.settings.pyModules = ['numpy', 'fonttools']; window.__ffus.openPluginManager('modules'); }); await sleep(400);
  ok(await ev(() => !!document.querySelector('.pm #pmSearch') && !!document.querySelector('.pm #pmState')), 'Modules: Suche und Filter');
  await ev(() => { const q = document.querySelector('#pmSearch'); q.value = 'font'; q.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  ok(await ev(() => [...document.querySelectorAll('.pmRow[data-pm-text]')].filter((r) => !r.hidden).length === 1), 'Suche „font“ zeigt nur fonttools');
  await ev(() => { document.querySelector('#dlgBtns .primary').click(); }); await sleep(150);
  const nUp = await ev(async () => { const S = window.__ffus; await S.store.write('Scripts', 'Auto.py', '#MenuTitle: Auto\nprint(1)\n'); window.__ff.app.settings.pmSources = { 'Scripts|Auto.py': 'data:text/plain,' + encodeURIComponent('#MenuTitle: Auto\nprint(2)\n') }; return S.autoUpdateExtensions(true); });
  ok(nUp === 1 && (await ev(async () => ((await window.__ffus.store.list('Scripts')).find((f) => f.name === 'Auto.py') || {}).code)).includes('print(2)'), 'automatische Aktualisierung holt die neue Fassung (' + nUp + ')');
  await ev(() => { window.__ffus.openPluginManager('scripts'); }); await sleep(400);
  ok(await ev(() => !!document.querySelector('#pmAuto')), 'Schalter „Update automatically“');
  await ev(() => { document.querySelector('#dlgBtns .primary').click(); }); await sleep(150);
  // FE3-220: kompilierte Schrift nur zum Ansehen
  await ev(() => { const a = window.__ff.app; a.font.viewOnly = true; window.__ff.openEdit(['A']); }); await sleep(250);
  const w0 = await ev(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('A', a.master)); });
  await ev(() => { window.__ff.runCmd('selectAll'); window.__ff.runCmd('reversePaths'); window.__ff.addGlyphsFrom('zqx'); }); await sleep(300);
  ok(await ev(() => !window.__ff.app.font.glyph('zqx')), 'Ansicht: Add Glyphs legt nichts an');
  ok(await ev((w0) => { const a = window.__ff.app; return JSON.stringify(a.font.layer('A', a.master)) === w0; }, w0), 'Ansicht: Pfadbefehl ändert nichts');
  ok(await ev(() => [...document.querySelectorAll('.toast')].some((t) => /view-only/.test(t.textContent))), 'Hinweis auf File › Save As');
  await ev(() => { delete window.__ff.app.font.viewOnly; });
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
