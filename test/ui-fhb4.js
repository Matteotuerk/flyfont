// Runde 4 Handbuch-Punkte Filter-Strang: F123 SBIX to SVG Pixelgröße
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const py = (f, code) => execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('" + f + "')\n" + code]).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // F123: SBIX to SVG wählt die iColor-Ebene nach Pixelgröße (genau, sonst kleinste darüber, sonst größte)
  const r = await p.evaluate(() => { const L = { assoc: [32, 64, 128].map((s) => ({ attr: { sbixSize: s }, image: { data: 'img' + s } })) }; const k = (px) => (window.__ffSbix.pick(L, px) || {}).data; return [k(128), k(100), k(20), k(300), k(1)]; });
  chk(JSON.stringify(r) === JSON.stringify(['img128', 'img128', 'img32', 'img128', 'img128']), 'SBIX to SVG: 128 → 128, 100 → 128, 20 → 32, 300 → 128, 1 → größte ' + JSON.stringify(r));
  // F65: Show Preview Address… im Instructor-Kontextmenü
  await p.evaluate(() => { const a = window.__ff.app; a.settings.allMasters = false; window.__ff.openEdit(['h'], false); const L = a.font.layer('h', a.master); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); L.paths = [{ closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 700), pt(100, 700)] }]; L.components = []; L.hints = [{ tt: 'stem', h: false, o: [0, 0], t: [0, 1], round: 4 }]; window.__ff.setTool('ttinstr'); window.__ff.changed('layer'); window.__opened = []; window.open = (u) => { window.__opened.push(u); return {}; }; }); await sleep(300);
  const ctx = async () => { const r = await p.evaluate(() => { const c = document.getElementById('editCanvas').getBoundingClientRect(); return [c.left + 80, c.top + 80]; }); await p.mouse.click(r[0], r[1], { button: 'right' }); await sleep(200); };
  await ctx(); chk(await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].some((e) => /Show Preview Address…/.test(e.textContent))), 'Kontextmenü: Show Preview Address…');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Show Preview Address/.test(e.textContent)).click()); for (let i = 0; i < 30 && !(await p.evaluate(() => window.__opened.length)); i++) await sleep(200);
  const pg = await p.evaluate(async () => { const u = window.__opened[0]; if (!u) return null; return (await fetch(u)).text(); });
  chk(pg && /@font-face\{font-family:DuctusHinted\d+;src:url\(data:font\/ttf;base64,/.test(pg) && /40 px/.test(pg), 'Web: Vorschauseite mit gehinteter TTF und Wasserfall 8–40 px im neuen Tab');
  const fpgm = await p.evaluate(async () => { const b = await window.__ffTTWeb.hintedTTF(); const ff = new FontFace('Chk', b); await ff.load(); const v = new DataView(b.buffer, b.byteOffset); const n = v.getUint16(4); const tags = []; for (let i = 0; i < n; i++) tags.push(String.fromCharCode(b[12 + 16 * i], b[13 + 16 * i], b[14 + 16 * i], b[15 + 16 * i])); return tags; });
  chk(fpgm.includes('glyf') && (fpgm.includes('fpgm') || fpgm.includes('prep') || fpgm.includes('cvt ')), 'TTF lädt im Browser und hat TrueType-Programme ' + fpgm.join(','));
  // Windows-App: Server-Adresse im Dialog, Inhalt = Vorschauseite
  await p.evaluate(() => { window.__pushed = []; window.__TAURI__ = { core: { invoke: async (c, a) => { if (c === 'preview_start') return 'http://192.168.0.5:8765/'; if (c === 'preview_push') window.__pushed.push(a.svg); return 0; } } }; });
  await ctx(); await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Show Preview Address/.test(e.textContent)).click()); await sleep(600);
  chk(await p.evaluate(() => !document.getElementById('dialog').hidden && document.getElementById('twpUrl').value === 'http://192.168.0.5:8765/' && /Copy/.test(document.getElementById('dlgBtns').textContent)), 'App: Dialog mit Adresse und Copy');
  for (let i = 0; i < 30 && !(await p.evaluate(() => window.__pushed.length)); i++) await sleep(200);
  chk(await p.evaluate(() => /data:font\/ttf;base64/.test(window.__pushed[window.__pushed.length - 1] || '')), 'App: Server bekommt die Vorschauseite mit gehinteter Schrift');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(200); await p.evaluate(() => { delete window.__TAURI__; });
  // F44: Zone mit Align an eine andere Zone
  { const d = await p.evaluate(async () => { const a = window.__ff.app; window.__ff.setTool('select'); const P = a.font.project; const m = P.masters.find((x) => x.name === a.master); const xh = +(m.xHeight ?? P.xHeight), ch = +(m.capHeight ?? P.capHeight);
      m.ttZones = [{ name: 'cap', position: ch, size: 16 }, { name: 'xh', position: xh, size: 30, align: 'cap' }, { name: 'base', position: 0, size: -16 }];
      const L = a.font.layer('a', a.master); let hi = null; L.paths.forEach((Pp, ci) => Pp.pts.forEach((q, i) => { if (!hi || q.a[1] > hi[2]) hi = [ci, i, q.a[1]]; })); L.hints = [{ tt: 'anchor', h: true, o: [hi[0], hi[1]] }]; window.__ff.changed('layer');
      const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const f = ((await ex.files) || ex.files).find((x) => /\.ttf$/.test(x.name)); return Array.from(window.__ffTTI.instructTTF(new Uint8Array(f.data), a.master).bytes); });
    fs.writeFileSync('/tmp/ffshots/align.ttf', Buffer.from(d)); const A = py('/tmp/ffshots/align.ttf', "print(' '.join(f['prep'].program.getAssembly()), list(f['cvt '].values))").replace(/\/\*.*?\*\//g, ' ').replace(/\s+/g, ' ');
    chk(/RCVT\[ \] PUSHB\[ \] \d+ RCVT\[ \] SUB\[ \] ROUND\[00\] PUSHB\[ \] \d+ RCVT\[ \] ROUND\[00\] ADD\[ \] WCVTP/.test(A), 'Align: prep rundet den Abstand zur Zielzone ' + A.slice(-160)); }
  // F10: Instanz-Parameter Autohint erzwingt Stamm-Hints trotz „Autohint“ aus im Export
  { const d = await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) a.font.layer('h', m).hints = []; window.__ff.changed('layer'); const ms = a.font.project.masters; const r = window.__ff.exportFonts({ otf: true, autohint: false, instances: [{ name: 'X', loc: +ms[0].loc, weightClass: 400, customParams: [{ name: 'Autohint', value: 1 }] }] }); return Array.from(r.files[0].data); });
    fs.writeFileSync('/tmp/ffshots/ah.otf', Buffer.from(d)); const o = py('/tmp/ffshots/ah.otf', "cs=f['CFF '].cff.topDictIndex[0].CharStrings['h']\ncs.decompile()\nprint(cs.program)");
    const d2 = await p.evaluate(() => { const ms = window.__ff.app.font.project.masters; return Array.from(window.__ff.exportFonts({ otf: true, autohint: false, instances: [{ name: 'X', loc: +ms[0].loc, weightClass: 400 }] }).files[0].data); }); fs.writeFileSync('/tmp/ffshots/ah0.otf', Buffer.from(d2));
    const o2 = py('/tmp/ffshots/ah0.otf', "cs=f['CFF '].cff.topDictIndex[0].CharStrings['h']\ncs.decompile()\nprint(cs.program)");
    chk(/stem/.test(o) && !/stem/.test(o2), 'Autohint-Parameter der Instanz: Stämme trotz Export-Häkchen aus'); }
  // F79 + F70: Stamm-Ursprung in einer Zone → MIAP; Anweisung auf fehlenden Knoten → Meldung
  { const r = await p.evaluate(async () => { const a = window.__ff.app; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); for (const m of a.font.masters) { const L = a.font.layer('h', m); L.paths = [{ closed: true, pts: [pt(100, 0), pt(400, 0), pt(400, 80), pt(100, 80)] }]; L.components = []; L.hints = []; }
      const L = a.font.layer('h', a.master); L.hints = [{ tt: 'stem', h: true, o: [0, 0], t: [0, 3], round: 4 }, { tt: 'anchor', h: true, o: [0, 99] }]; window.__ff.changed('layer');
      const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const f = ((await ex.files) || ex.files).find((x) => /\.ttf$/.test(x.name)); const o = window.__ffTTI.instructTTF(new Uint8Array(f.data), a.master); return { b: Array.from(o.bytes), w: o.warnings }; });
    fs.writeFileSync('/tmp/ffshots/f79.ttf', Buffer.from(r.b)); const A = py('/tmp/ffshots/f79.ttf', "print(' '.join(f['glyf']['h'].program.getAssembly()))");
    chk(/MIAP\[1\]/.test(A) && !/MDAP/.test(A.split('MIRP')[0]), 'Stamm an der Grundlinie rastet an der Zone ein (MIAP) ' + A.replace(/\/\*.*?\*\//g, '').replace(/\s+/g, ' ').slice(0, 100));
    chk(r.w.some((x) => /^Problem compiling TrueType instructions in “h”: 1 instruction/.test(x)), 'Meldung „Problem compiling TrueType instructions“ ' + JSON.stringify(r.w.slice(0, 1))); }
  // F66: Ziel einer gewählten Anweisung auf einen anderen Knoten ziehen
  { await p.evaluate(() => { const a = window.__ff.app; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); const L = a.font.layer('h', a.master); L.paths = [{ closed: true, pts: [pt(100, 0), pt(400, 0), pt(400, 80), pt(100, 80), pt(100, 40)] }]; L.hints = [{ tt: 'stem', h: true, o: [0, 0], t: [0, 3], round: 4 }]; window.__ff.setTool('ttinstr'); window.__ff.changed('layer'); window.__ffTT.ttUI.sel = 0; window.__ff.changed('view'); }); await sleep(300);
    const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q); const A = await S([100, 80]), Bp = await S([400, 80]);
    await p.mouse.move(A[0], A[1]); await p.mouse.down(); await p.mouse.move((A[0] + Bp[0]) / 2, A[1], { steps: 4 }); await p.mouse.move(Bp[0], Bp[1], { steps: 4 }); await p.mouse.up(); await sleep(200);
    const h = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('h', a.master).hints[0]; }); chk(JSON.stringify(h.t) === '[0,2]' && JSON.stringify(h.o) === '[0,0]', 'Ziel der Anweisung auf anderen Knoten gezogen ' + JSON.stringify(h));
    await p.evaluate(() => window.__ff.setTool('select')); }
  // F117: sbix behält JPEG/PNG, wenn das Bild genau die Pixelgröße hat
  { const r = await p.evaluate(async () => { const a = window.__ff.app; const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d'); g.fillStyle = '#c03030'; g.fillRect(0, 0, 40, 40); const jpg = c.toDataURL('image/jpeg', 0.9);
      const L = a.font.layer('h', a.master); L.assoc = [{ editable: true, attr: { sbixSize: 40 }, image: { data: jpg, x: 0, y: 0, sx: 25, sy: 25 } }, { editable: true, attr: { sbixSize: 80 }, image: { data: jpg, x: 0, y: 0, sx: 25, sy: 25 } }];
      const ex = window.__ff.exportFonts({ otf: true }); const f = ((await ex.files) || ex.files)[0]; const t = await window.__ffSbix.build(new Uint8Array(f.data), [40, 80], a.master); const s = String.fromCharCode(...t); return [s.split('jpg ').length - 1, s.split('png ').length - 1]; });
    chk(r[0] === 1 && r[1] === 1, 'sbix: 40 px bleibt JPEG, 80 px (skaliert) wird PNG ' + JSON.stringify(r)); }
  // F64: gehintete Liste im Preview Panel
  { await p.evaluate(() => { window.__ff.openEdit(['h'], false); window.__ff.setTool('ttinstr'); window.__ff.runCmd('previewPanel'); }); await sleep(400);
    const r = await p.evaluate(() => { const w = document.getElementById('ttWater'); return { inPv: !!(w && w.closest('#pvWin')), rows: w ? w.querySelectorAll('canvas').length : 0, strip: getComputedStyle(document.getElementById('previewStrip')).display }; });
    chk(r.inPv && r.rows > 5 && r.strip === 'none', 'Preview Panel zeigt im Instructor die gehintete Liste ' + JSON.stringify(r));
    await p.evaluate(() => { window.__ff.runCmd('previewPanel'); window.__ff.setTool('select'); }); await sleep(300);
    chk(await p.evaluate(() => { const w = document.getElementById('ttWater'); return !w || w.hidden || !w.closest('#pvWin'); }), 'Panel zu: Liste wieder in der Edit-Ansicht'); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
