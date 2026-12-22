// F11 Autohint: Zonen + Ghost Hints (Glyphe per Kontextmenü-Befehl und beim OTF-Export, geprüft mit fontTools)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const cap = await p.evaluate(() => { const a = window.__ff.app; const pj = a.font.project; const m = pj.masters.find((x) => x.name === a.master) || {}; return +(m.capHeight ?? pj.capHeight); });
  /* senkrechter Balken 0..cap: kein waagrechter Stamm, beide Kanten liegen in Zonen */
  await p.evaluate((cap) => { const a = window.__ff.app; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); for (const m of a.font.masters) { const L = a.font.layer('h', m); L.paths = [{ closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, cap), pt(100, cap)] }]; L.components = []; L.width = 300; L.hints = []; } a.settings.allMasters = false; window.__ff.openEdit(['h'], false); window.__ff.setTool('select'); window.__ff.runCmd('psAutohint'); }, cap); await sleep(200);
  const H = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('h', a.master).hints; });
  chk(H.some((h) => h.h === false && !h.ghost), 'senkrechter Stamm gefunden');
  chk(H.some((h) => h.ghost === 'bottom') && H.some((h) => h.ghost === 'top'), 'Ghost Hints an Grundlinie (unten) und Versalhöhe (oben) ' + JSON.stringify(H));
  /* Export ohne manuelle Hints: Autohinter setzt Ghost Hints (−20/−21) */
  const bytes = await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) a.font.layer('h', m).hints = []; window.__ff.changed('layer'); const ex = window.__ff.exportFonts({ otf: true }); return Array.from(ex.files.find((f) => /\.otf$/.test(f.name)).data); });
  fs.writeFileSync('/tmp/ffshots/ghost.otf', Buffer.from(bytes));
  const py = "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ghost.otf')\ncs=f['CFF '].cff.topDictIndex[0].CharStrings['h']\ncs.decompile()\nprint(cs.program)";
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString().trim(); console.log(out.slice(0, 200));
  chk(/-21/.test(out) && /-20/.test(out) && /hstem/.test(out), 'OTF: hstem mit Ghost-Breiten −21 und −20');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
