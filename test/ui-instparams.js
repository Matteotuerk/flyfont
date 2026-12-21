// Custom Parameters je Master und Instanz (Schriftinfo) und ihre Wirkung beim Export
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a); const P = () => F(() => window.__ff.app.font.project);
  await F(() => window.__ff.runCmd('fontInfo')); await sleep(150);
  // Master
  await p.click('[data-page="masters"]'); await sleep(80);
  ok(await F(() => [...document.querySelectorAll('.fiMain h3, .fiMain .sect, .fiMain *')].some((x) => x.children.length === 0 && x.textContent === 'Custom Parameters')), 'Masters: Abschnitt Custom Parameters');
  await p.click('[data-cp-add]'); await sleep(60);
  ok(await F(() => [...document.querySelectorAll('.cpNames [data-cp-sel]')].some((x) => x.dataset.cpSel === 'Master Color') && ![...document.querySelectorAll('.cpNames [data-cp-sel]')].some((x) => x.dataset.cpSel === 'glyphOrder')), 'Master-Liste: Master-Parameter, keine Schrift-Parameter');
  await p.type('#cpSearch', 'strikeoutSize'); await sleep(60); await p.click('.cpNames [data-cp-sel].on', { count: 2 }); await sleep(120);
  await F(() => { const i = document.querySelector('[data-cp="strikeoutSize"]'); i.value = '55'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(50);
  ok(JSON.stringify((await P()).masters[0].customParams) === '[{"name":"strikeoutSize","value":55}]', 'Master-Parameter am Master gespeichert');
  ok(!((await P()).customParams || []).some((c) => c.name === 'strikeoutSize'), 'nicht auf Schrift-Ebene');
  // Number Values
  await p.click('[data-num-add]'); await sleep(80);
  await F(() => { const n = document.querySelector('[data-num-name="0"]'); n.value = 'stemBold'; n.dispatchEvent(new Event('change', { bubbles: true })); const v = document.querySelector('[data-num-val="0"]'); v.value = '80'; v.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(60);
  ok(JSON.stringify((await P()).numbers) === '["stemBold"]' && (await P()).masters[0].numberValues.stemBold === 80, 'Number Values: Name + Wert je Master');
  ok(/numbers = \(\s*\{\s*name = stemBold;/.test(await F(() => window.__ff.glyphsText())) && /numberValues = \(\s*80\s*\);/.test(await F(() => window.__ff.glyphsText())), 'Number Values in .glyphs');
  // Instanz
  await p.click('[data-page="instances"]'); await sleep(80);
  const hasI = await F(() => (window.__ff.app.font.project.instances || []).length); if (!hasI) { await p.click('[data-add-i-menu]'); await sleep(50); await p.click('[data-add-i]'); await sleep(80); }
  const add = async (n, v) => { await F(() => { if (!document.querySelector('#cpSearch')) document.querySelector('[data-cp-add]').click(); }); await sleep(60); await F(() => { const s = document.querySelector('#cpSearch'); s.value = ''; }); await p.type('#cpSearch', n); await sleep(60);
    await F((n) => { const b = [...document.querySelectorAll('.cpNames [data-cp-sel]')].find((x) => x.dataset.cpSel === n); b.click(); }, n); await sleep(40); await F(() => document.querySelector('.cpDesc [data-cp-pick]').click()); await sleep(100);
    await F((a) => { const i = document.querySelector('[data-cp="' + a[0] + '"]'); i.value = a[1]; i.dispatchEvent(new Event('input', { bubbles: true })); }, [n, v]); await sleep(40); };
  await add('fileName', 'Probe-Eins'); await add('Export Folder', 'Unter'); await add('Remove Features', 'kern'); await add('preferredFamilyName', 'Probe Familie'); await add('Save as TrueType', '1');
  const ip = await F(() => window.__ff.app.font.project.instances[window.__ff.app.font.project.instances.length - 1].customParams);
  ok(ip && ip.length === 5 && ip.find((c) => c.name === 'Save as TrueType').value === 1, 'Instanz-Parameter an der Instanz: ' + JSON.stringify(ip));
  // Export
  const r = await F(() => { const P = window.__ff.app.font.project; const inst = P.instances[P.instances.length - 1]; const res = window.__ff.exportFonts({ otf: true, instances: [inst] }); const f = res.files[0]; const d = f.data; const s = String.fromCharCode(...d.slice(0, 4));
    // name ID 16 lesen
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength); const n = dv.getUint16(4); let name = null, gpos = false; for (let i = 0; i < n; i++) { const o = 12 + i * 16; const tag = String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]); const off = dv.getUint32(o + 8); if (tag === 'GPOS') gpos = true;
      if (tag === 'name') { const cnt = dv.getUint16(off + 2), so = dv.getUint16(off + 4); for (let k = 0; k < cnt; k++) { const r = off + 6 + k * 12; if (dv.getUint16(r) === 3 && dv.getUint16(r + 6) === 16) { const len = dv.getUint16(r + 8), oo = dv.getUint16(r + 10); let t = ''; for (let q = 0; q < len; q += 2) t += String.fromCharCode(dv.getUint16(off + so + oo + q)); name = t; } } } }
    return { name: f.name, magic: s.charCodeAt(0), id16: name, gpos, n: res.files.length }; });
  ok(r.name === 'Unter/Probe-Eins.ttf', 'Dateiname + Ordner + TrueType: ' + r.name);
  ok(r.magic === 0, 'TrueType-Daten (nicht OTTO)');
  ok(r.id16 === 'Probe Familie', 'preferredFamilyName → name ID 16: ' + r.id16);
  // .glyphs schreiben + lesen
  const txt = await F(() => window.__ff.glyphsText());
  ok(/strikeoutSize/.test(txt) && /Probe-Eins/.test(txt) && /"Export Folder"/.test(txt), 'Parameter in .glyphs geschrieben');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
