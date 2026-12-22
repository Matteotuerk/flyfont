// Settings wie Glyphs 4: Reiter Updates, Appearance (Display Mark Cloud), User Settings (Import-Namen, Versions), Sharing, Addons (Repositories → Plugin Manager „Not Installed“)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.setRequestInterception(true);
  p.on('request', (r) => { const u = r.url(); if (u === 'https://repo.example/packages.json') r.respond({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ packages: { scripts: [{ name: 'Hello', url: 'https://repo.example/Hello.py', description: 'Says hello' }] } }) }); else if (u === 'https://repo.example/Hello.py') r.respond({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: '#MenuTitle: Hello\nprint("hi")\n' }); else r.continue(); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), txt); await sleep(300);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => window.__ff.runCmd('preferences')); await sleep(200);
  const tabs = await F(() => [...document.querySelectorAll('.pfWin .shTabs button')].map((x) => x.textContent).join(','));
  ok(tabs.startsWith('Updates,Appearance,User Settings,Sample Strings,Sharing,Addons,Shortcuts'), 'Reiter in Glyphs-Reihenfolge (' + tabs + ')');
  await p.click('[data-pp="updates"]'); await sleep(100);
  ok(await F(() => !!document.getElementById('pfCheckNow') && !!document.querySelector('[data-set="updateAuto"]') && !!document.querySelector('[data-set="updateBeta"]')), 'Updates: Check Now, automatisch, Vorabversionen');
  await p.click('[data-pp="appearance"]'); await sleep(100);
  await p.click('[data-set="markCloud"]'); await sleep(80); ok(await F(() => window.__ff.app.settings.markCloud === true), 'Display Mark Cloud schaltet die Mark Cloud');
  await p.click('[data-pp="user"]'); await sleep(100);
  ok(await F(() => ['keepImportNames', 'importNoAutoAlign', 'useVersions', 'crashReports'].every((k) => !!document.querySelector('[data-set="' + k + '"]'))), 'User Settings: alle Optionen');
  await p.click('[data-set="useVersions"]'); await p.click('[data-set="importNoAutoAlign"]'); await sleep(80);
  await p.click('[data-pp="sharing"]'); await sleep(100); ok(await F(() => !!document.querySelector('[data-set="externalPreview"]')), 'Sharing: Enable External Preview');
  ok(await F(() => /<path d="M/.test(window.__ffShare.previewSVG())), 'Vorschau-SVG enthält Umrisse');
  await p.click('[data-pp="addons"]'); await sleep(100);
  ok(await F(() => !!document.getElementById('pfPy') && !!document.querySelector('[data-set="scriptConsole"]') && !!document.getElementById('pfRepos')), 'Addons: Python, Konsole, Repositories');
  await F(() => { const t = document.getElementById('pfRepos'); t.value = 'https://repo.example/packages.json'; t.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  await p.keyboard.press('Escape'); await sleep(150);

  // Versions: nach Speichern liegt ein Stand vor
  await F(() => window.__ff.changed('saved')); await sleep(400);
  ok(await F(async () => (await window.__ffVersions.listVersions(window.__ff.app.fileName)).length >= 1), 'Use Versions: Speicherstand abgelegt');
  // Import: uni00E4 → adieresis, Komponenten-Ausrichtung aus
  const ttf = fs.readFileSync('/tmp/fx/uni.ttf').toString('base64');
  await F(async (b64) => { const u8 = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const f = new File([u8], 'uni.ttf'); await window.__ffOpenFile(f); }, ttf); await sleep(800);
  ok(await F(() => !!window.__ff.app.font.glyph('adieresis') && !!window.__ff.app.font.glyph('A.alt') && !window.__ff.app.font.glyph('uni00E4')), 'Import: lesbare Namen statt uni00E4 (' + (await F(() => window.__ff.app.font.glyphs.map((g) => g.name).join(' '))) + ')');
  ok(await F(() => window.__ff.app.font.project.autoAlign === false), 'Import: automatische Ausrichtung aus');
  // Plugin Manager: Not Installed aus dem Repository
  F(() => window.__ff.runCmd('pluginManager')); await sleep(1200);
  await F(() => { const b0 = document.querySelector('[data-pm-tab="scripts"]'); if (b0) b0.click(); }); await sleep(800);
  ok(await F(() => !!document.querySelector('.pmRow.avail [data-pm-get]')), 'Plugin Manager zeigt Skripte des Repositorys (Not Installed)');
  ok(await F(() => !!document.querySelector('#pmState option[value="avail"]')), 'Filter All/Installed/Not Installed');
  await F(() => document.querySelector('.pmRow.avail [data-pm-get]').click()); await sleep(1200);
  ok(await F(() => !!window.__ff.commands.find((c) => /Hello/.test(typeof c.label === 'function' ? c.label() : c.label))), 'Install legt das Skript an');

  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
