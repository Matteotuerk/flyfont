// Handbuch: installierte Skriptpakete aktualisieren sich automatisch (neuer Stand im Repository)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300);
  const r = await p.evaluate(async () => {
    const U = window.__ffus; const a = window.__ff.app; await U.store.write('Scripts', 'demo-scripts/Tool.py', '#MenuTitle: Tool\nprint(1)\n');
    a.settings.pmPackages = { 'demo-scripts': { url: 'https://github.com/someone/demo-scripts', title: 'Demo', files: 1, sha: 'old' } }; a.settings.pmSources = {};
    const real = window.fetch; window.fetch = async (u) => { u = String(u);
      if (/api\.github\.com\/repos\/someone\/demo-scripts\/git\/trees\/HEAD/.test(u)) return new Response(JSON.stringify({ sha: 'new', tree: [{ type: 'blob', path: 'Tool.py' }] }), { status: 200 });
      if (/raw\.githubusercontent\.com\/someone\/demo-scripts\/HEAD\/Tool\.py/.test(u)) return new Response('#MenuTitle: Tool\nprint(2)\n', { status: 200 });
      return real(u); };
    const n = await U.autoUpdateExtensions(true); window.fetch = real;
    const f = (await U.store.list('Scripts')).find((x) => x.name === 'demo-scripts/Tool.py');
    return { n, code: f && f.code, sha: a.settings.pmPackages['demo-scripts'] && a.settings.pmPackages['demo-scripts'].sha };
  });
  ok(r.n === 1 && /print\(2\)/.test(r.code || '') && r.sha === 'new', 'Paket mit neuem Stand neu installiert ' + JSON.stringify(r));
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
