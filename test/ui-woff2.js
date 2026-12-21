// WOFF2-Export: gültig ohne Brotli (FontFace lädt), mit Brotli (vom CDN, hier lokal) deutlich kleiner
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const BW = '/tmp/bw/package';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack)); let cdn = 0;
  await p.setRequestInterception(true);
  p.on('request', (r) => { const m = /cdn\.jsdelivr\.net\/npm\/brotli-wasm@[^/]+\/([^?]+)/.exec(r.url());
    if (m) { cdn++; const f = path.join(BW, m[1]); if (!fs.existsSync(f)) return r.respond({ status: 404, body: '' }); return r.respond({ status: 200, contentType: f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }); }
    r.continue(); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const r = await p.evaluate(async () => { const res = window.__ff.exportFonts({ woff2: true, woff: true }); const w2 = res.files.find((f) => /\.woff2$/.test(f.name)); const raw = w2.data.length;
    const load = async (d, n) => { try { const ff = new FontFace(n, d); await ff.load(); return true; } catch (e) { return String(e); } };
    const l1 = await load(w2.data, 'W2a'); await window.__ffWoff2(res); const l2 = await load(w2.data, 'W2b');
    return { names: res.files.map((f) => f.name), raw, comp: w2.data.length, l1, l2, magic: String.fromCharCode(...w2.data.slice(0, 4)), warn: res.warnings };
  });
  ok(r.names.some((n) => /\.woff$/.test(n)) && r.names.some((n) => /\.woff2$/.test(n)), 'WOFF und WOFF2: ' + r.names.join(', '));
  ok(r.magic === 'wOF2', 'Kennung wOF2');
  ok(r.l1 === true, 'unkomprimiertes WOFF2 lädt im Browser: ' + r.l1);
  ok(r.l2 === true && r.comp < r.raw * 0.7, 'mit Brotli kleiner und lädt: ' + r.raw + ' → ' + r.comp + ' B');
  ok(cdn >= 2, 'Brotli erst beim Export geladen (' + cdn + ' Anfragen)');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
