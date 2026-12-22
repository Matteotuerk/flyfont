// Schriftinfo › Font: weitere Eigenschaften + Übersetzungen, Weight Class frei; Export schreibt sie in die name-Tabelle
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  await p.evaluate(() => { window.__ff.app.font.project.copyright = 'Copyright Test'; window.__ff.runCmd('fontInfo'); }); await sleep(300);
  ok(await p.evaluate(() => { const h = [...document.querySelectorAll('.fiSec')].find((x) => /General/.test(x.textContent)); return h && !!h.querySelector('[data-fpp="menu"]'); }), '+ bei General (Glyphs 4) für Eigenschaften und Übersetzungen');
  const addKey = async (k) => { await p.click('[data-fpp="menu"]'); await sleep(80); await p.click('[data-fpp="add:' + k + '"]'); await sleep(120); };
  await addKey('copyrights');
  let P = await p.evaluate(() => window.__ff.app.font.project.props);
  const c = P.find((x) => x.key === 'copyrights');
  ok(c && c.values.length === 2 && c.values[0].language === 'dflt' && c.values[0].value === 'Copyright Test' && c.values[1].language === 'ENG', 'Copyright + Sprache: Standard aus dem Feld, neue Zeile');
  await p.select('[data-fpp-lang$=":1"]', 'DEU'); await sleep(50);
  await p.type('[data-fpp-val$=":1"]', 'Urheberrecht Test'); await sleep(50);
  await addKey('trademarks');
  await p.type('.fiTable.props .fiTr:last-child input', 'Ductus ist ein Warenzeichen'); await sleep(50);
  await addKey('licenseURL'); await p.type('.fiTable.props .fiTr:last-child input', 'https://example.org/lizenz'); await sleep(50);
  P = await p.evaluate(() => window.__ff.app.font.project.props);
  ok(P.find((x) => x.key === 'copyrights').values[1].language === 'DEU' && P.find((x) => x.key === 'copyrights').values[1].value === 'Urheberrecht Test', 'Sprache und Text geändert');
  ok((P.find((x) => x.key === 'trademarks') || {}).values?.[0].value === 'Ductus ist ein Warenzeichen' && (P.find((x) => x.key === 'licenseURL') || {}).value === 'https://example.org/lizenz', 'Trademark und License URL');
  const rows = await p.evaluate(() => document.querySelectorAll('.fiTable.props .fiTr').length);
  ok(rows === 3, 'Tabelle zeigt 3 Zeilen (dflt-Copyright steht oben im Feld): ' + rows);
  await p.screenshot({ path: '/tmp/ui-fontprops.png' });
  // speichern + wieder öffnen
  const rt = await p.evaluate(() => { const t = window.__ff.glyphsText(); window.__ff.openText(t, 'X.glyphs'); return window.__ff.app.font.project.props.map((x) => x.key).sort().join(','); });
  ok(rt === 'copyrights,licenseURL,trademarks', 'bleibt beim Speichern/Öffnen: ' + rt);
  // Export: name-Tabelle
  const nm = await p.evaluate(() => { const res = window.__ff.exportFonts({ otf: true }); const f = res.files.find((x) => /\.(otf|ttf)$/.test(x.name)); if (!f) return ["files:" + res.files.map((x) => x.name).join(",") + " warn:" + (res.warnings || []).join(";")]; const u = f.data; const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    const n = dv.getUint16(4); let o = 12, nameOff = 0, nameLen = 0; for (let i = 0; i < n; i++, o += 16) { const tag = String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]); if (tag === 'name') { nameOff = dv.getUint32(o + 8); nameLen = dv.getUint32(o + 12); } }
    const cnt = dv.getUint16(nameOff + 2), so = nameOff + dv.getUint16(nameOff + 4); const out = [];
    for (let i = 0; i < cnt; i++) { const r = nameOff + 6 + i * 12; const pid = dv.getUint16(r), lid = dv.getUint16(r + 4), nid = dv.getUint16(r + 6), len = dv.getUint16(r + 8), off = dv.getUint16(r + 10); if (pid !== 3) continue; let s = ''; for (let k = 0; k < len; k += 2) s += String.fromCharCode(dv.getUint16(so + off + k)); out.push(nid + '/' + lid.toString(16) + '=' + s); }
    return out; });
  ok(nm.includes('0/407=Urheberrecht Test'), 'Copyright Deutsch (0x407) in der name-Tabelle');
  ok(nm.includes('7/409=Ductus ist ein Warenzeichen') && nm.includes('14/409=https://example.org/lizenz'), 'Trademark (7) und License URL (14)');
  ok(nm.some((x) => /^0\/409=Copyright Test/.test(x)), 'Standard-Copyright bleibt Englisch');
  // Weight Class frei
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.instances = [{ name: 'Book', loc: P.masters[0].loc, weightClass: 400 }]; window.__ff.runCmd('fontInfo'); }); await sleep(200);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.fiTabs button, [data-page]')].find((x) => /Exports/.test(x.textContent)); b && b.click(); }); await sleep(200);
  const has = await p.$('input.fiNum[data-f="weightClass"]');
  if (has) { await p.evaluate(() => { const i = document.querySelector('input.fiNum[data-f="weightClass"]'); i.value = ''; i.focus(); }); await p.type('input.fiNum[data-f="weightClass"]', '350'); await p.keyboard.press('Tab'); await sleep(150); }
  const wc = await p.evaluate(() => [window.__ff.app.font.project.instances[0].weightClass, document.querySelector('select[data-f="weightClass"]') && document.querySelector('select[data-f="weightClass"]').selectedOptions[0].textContent]);
  ok(has && wc[0] === 350 && /350: Custom/.test(wc[1]), 'Weight Class frei (350): ' + wc.join(' | '));
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
