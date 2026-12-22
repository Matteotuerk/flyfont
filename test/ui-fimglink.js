// F120: Bilder in der Windows-App wie Glyphs nur verlinkt: Windows-Dialog → Pfad relativ zur .glyphs-Datei, keine Bilddaten
// in der gespeicherten Datei; beim Öffnen werden verlinkte Bilder von der Platte geladen. (Tauri nachgebildet)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAl0lEQVR4nO3QMREAIAzAwMpBDv7NFBk/kOH3XGbv2Z+NDtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QGuADtAaoAO0BugArQE6QHuieWJKqBAuKgAAAABJRU5ErkJggg==';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const sans = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
  await p.evaluateOnNewDocument((sans, png) => {
    window.__calls = []; window.__open = sans; const bin = Array.from(atob(png), (c) => c.charCodeAt(0));
    window.__TAURI__ = { app: { getVersion: async () => '0.1.0' }, core: { invoke: async (c, a) => { window.__calls.push([c, a]);
      if (c === 'launch_args') return [['C:\\Fonts\\Probe.glyphs'], false];
      if (c === 'read_text_file') return window.__open;
      if (c === 'pick_image_files') return ['C:\\Fonts\\images\\h 512.png'];
      if (c === 'read_image_file') { if (/^C:\\Fonts\\images\\h 512\.png$/.test(a.path)) return bin; throw new Error('not found ' + a.path); }
      if (c === 'user_files_list') return []; return null; } } };
  }, sans, PNG);
  await p.goto('file:///tmp/ff/index.html'); await sleep(1500);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  chk(await p.evaluate(() => window.__ff.app.docPath) === 'C:\\Fonts\\Probe.glyphs', 'Datei mit Pfad geöffnet');
  await p.evaluate(() => { window.__ff.openEdit(['h'], false); }); await sleep(300);
  await p.evaluate(() => window.__ff.runCmd('addImage')); await sleep(1200);
  const im = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); return L.image && { path: L.image.path, linked: L.image.linked, data: !!L.image.data }; });
  chk(im && im.path === 'images/h 512.png' && im.linked && im.data, 'Windows-Dialog: Bild verlinkt, Pfad relativ zur Datei ' + JSON.stringify(im));
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  chk(/imagePath = "images\/h 512.png";/.test(txt) && !/com\.flyfont\.data/.test(txt), 'gespeichert nur imagePath, keine Bilddaten in der Datei');
  // wieder öffnen: Bild wird von der Platte geladen
  await p.evaluate((t) => { window.__open = t; }, txt);
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.openText(window.__open, 'Probe.glyphs'); a.docPath = 'C:\\Fonts\\Probe.glyphs'; a.docPathName = a.fileName; }); await sleep(1500);
  const re = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); return L.image && { path: L.image.path, data: !!L.image.data, linked: L.image.linked }; });
  chk(re && re.data && re.linked, 'beim Öffnen verlinktes Bild geladen ' + JSON.stringify(re));
  chk(await p.evaluate(() => window.__calls.some((c) => c[0] === 'read_image_file' && c[1].path === 'C:\\Fonts\\images\\h 512.png')), 'Pfad relativ zur .glyphs-Datei aufgelöst');
  chk(!/com\.flyfont\.data/.test(await p.evaluate(() => window.__ff.glyphsText())), 'auch nach dem Laden nicht eingebettet');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
