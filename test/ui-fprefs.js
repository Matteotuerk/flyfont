// Bedien-Abgleich Runde 2 (Filter-Strang): PR11 Sample-Gruppen mit +/−, PM05 zentrales Paketverzeichnis (Install/Remove, Netz gespielt), MP01 Strg+Alt+M öffnet außerhalb der Edit-Ansicht das Macro Panel
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.evaluateOnNewDocument(() => { const real = window.fetch; window.__fetched = [];
    const plist = '{ packages = { plugins = ( { titles = { en = "Some Palette"; }; url = "https://github.com/x/pal"; path = "P.glyphsPalette"; } ); scripts = ( { titles = { en = "Demo Scripts"; }; url = "https://github.com/demo/Demo-Scripts"; descriptions = { en = "Two handy scripts."; }; } ); }; }';
    window.fetch = async (u, o) => { u = String(u); window.__fetched.push(u);
      if (u.includes('glyphs-packages')) return new Response(plist);
      if (u.includes('api.github.com/repos/demo/Demo-Scripts/git/trees')) return new Response(JSON.stringify({ tree: [{ type: 'blob', path: 'Metrics/Show Widths.py' }, { type: 'blob', path: 'Hello.py' }, { type: 'blob', path: 'README.md' }, { type: 'blob', path: '.github/x.py' }] }));
      if (u.includes('raw.githubusercontent.com/demo/Demo-Scripts/HEAD/')) return new Response('#MenuTitle: ' + decodeURIComponent(u.split('/').pop()).replace('.py', '') + '\nprint(1)\n');
      return real(u, o); }; });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // PR11
  await p.evaluate(() => { delete window.__ff.app.settings.sampleStrings; window.__ffx.PR.openPrefs('samples'); }); await sleep(150);
  chk(await p.evaluate(() => document.querySelectorAll('#pfSmpList [data-smpg]').length === 1 && !!document.getElementById('pfSmpAdd') && !!document.getElementById('pfSmpDel')), 'Gruppenliste mit + und −');
  await p.click('#pfSmpAdd'); await sleep(100);
  chk(await p.evaluate(() => document.querySelectorAll('#pfSmpList [data-smpg]').length === 2 && document.querySelector('#pfSmpList .smpG.on').textContent.startsWith('Group 2') && document.getElementById('pfSamples').value === ''), '+ legt eine Gruppe an und wählt sie (leeres Textfeld)');
  await p.evaluate(() => { const t = document.getElementById('pfSamples'); t.value = 'Hamburg\n/a/b/c'; t.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(50);
  const sv = await p.evaluate(() => window.__ff.app.settings.sampleStrings);
  chk(sv.includes('# Group 2') && sv.slice(sv.indexOf('# Group 2') + 1).join() === 'Hamburg,/a/b/c' && sv.indexOf('# Group 2') > 3, 'Texte der Gruppe gespeichert, andere Gruppe bleibt ' + sv.slice(-4).join(' | '));
  const g0 = await p.evaluate(() => { const r = document.querySelector('[data-smpg="1"]').getBoundingClientRect(); return [r.x + 20, r.y + 8]; });
  await p.mouse.click(g0[0], g0[1], { count: 2 }); await sleep(80); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.type('Words'); await p.keyboard.press('Enter'); await sleep(80);
  chk(await p.evaluate(() => window.__ff.app.settings.sampleStrings.includes('# Words')), 'Doppelklick benennt die Gruppe um');
  await p.click('[data-smpg="0"]'); await sleep(60);
  chk(await p.evaluate(() => /Hamburgefonstiv/.test(document.getElementById('pfSamples').value) && !/Hamburg\n/.test(document.getElementById('pfSamples').value)), 'erste Gruppe zeigt nur ihre Texte');
  await p.click('[data-smpg="1"]'); await sleep(60); await p.click('#pfSmpDel'); await sleep(80);
  chk(await p.evaluate(() => !window.__ff.app.settings.sampleStrings.some((x) => /^# /.test(x)) && document.querySelectorAll('#pfSmpList [data-smpg]').length === 1), '− löscht die gewählte Gruppe');
  // PM05
  await p.evaluate(() => { window.__ffx.PR.openPrefs('addons'); }); await sleep(100);
  chk(await p.evaluate(() => { const c = document.querySelector('[data-set="pmDirectory"]'); return c && c.checked; }), 'Addons: zentrales Verzeichnis standardmäßig an');
  await p.keyboard.press('Escape'); await sleep(80);
  p.evaluate(() => { window.__ff.runCmd('pluginManager'); }).catch(() => {}); await sleep(400);
  await p.evaluate(() => document.querySelector('[data-pm-tab="scripts"]').click()); await sleep(400);
  chk(await p.evaluate(() => !!document.querySelector('[data-pm-pkg="Demo-Scripts"]')), 'Scripts › Not Installed zeigt das Paket aus dem Verzeichnis');
  chk(await p.evaluate(() => !document.body.textContent.includes('Some Palette')), 'Mac-Plug-in-Bündel werden nicht angeboten');
  await p.evaluate(() => document.querySelector('[data-pm-pkg="Demo-Scripts"]').click()); await sleep(800);
  const inst = await p.evaluate(() => [Object.keys(window.__ff.app.settings.pmPackages || {}), window.__ff.commands.filter((c) => c.id.startsWith('us:Demo-Scripts/')).map((c) => c.label)]);
  chk(inst[0].includes('Demo-Scripts') && inst[1].length === 2 && inst[1].includes('Show Widths'), 'Install legt die .py-Skripte im Script-Menü an ' + JSON.stringify(inst));
  chk(await p.evaluate(() => !!document.querySelector('[data-pm-pkg-del="Demo-Scripts"]')), 'installiertes Paket mit Remove');
  await p.evaluate(() => document.querySelector('[data-pm-pkg-del="Demo-Scripts"]').click()); await sleep(500);
  chk(await p.evaluate(() => !window.__ff.commands.some((c) => c.id.startsWith('us:Demo-Scripts/')) && !(window.__ff.app.settings.pmPackages || {})['Demo-Scripts']), 'Remove entfernt alle Skripte des Pakets');
  await p.evaluate(() => document.querySelector('#dlgBtns .primary').click()); await sleep(100);
  // MP01
  await p.evaluate(() => { const t = window.__ff.app.tabs.findIndex((x) => x.type === 'font'); if (t >= 0) window.__ff.app.tab = t; window.__ff.changed('tabs'); }); await sleep(150);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('m'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(200);
  chk(await p.evaluate(() => { const m = document.getElementById('macroPanel'); return !!m && !m.hidden; }), 'Strg+Alt+M öffnet in der Übersicht das Macro Panel');
  chk(!errs.filter((e) => !/pyodide|Python|fetch/i.test(e)).length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
