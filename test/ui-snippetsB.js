// Handbuch: FeatureSnippetsNAME.plist im ASCII-Format ( { title = …; code = …; } ) – Gruppe aus dem Dateinamen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300);
  const a = await p.evaluate(() => window.__ffSnip.parseSnippetPlist('(\n{\ntitle = "Kern Class";\ncode = "pos @A @B -20;";\n},\n{\ntitle = "Sub";\ncode = "sub a by b;";\n}\n)', 'FeatureSnippetsMine.plist'));
  ok(a.length === 2 && a[0].title === 'Kern Class' && a[0].code === 'pos @A @B -20;' && a[1].group === 'Mine', 'ASCII-plist im Handbuch-Format, Gruppe „Mine“: ' + JSON.stringify(a));
  const x = await p.evaluate(() => window.__ffSnip.parseSnippetPlist('<?xml version="1.0"?><plist><array><dict><key>title</key><string>X</string><key>code</key><string>sub x by y;</string></dict></array></plist>', 'FeatureSnippetsOther.plist'));
  ok(x.length === 1 && x[0].group === 'Other', 'XML-plist weiterhin, mit Gruppe');
  ok(await p.evaluate(() => { try { window.__ffSnip.parseSnippetPlist('( { title = ', 'x.plist'); return false; } catch (e) { return /not a valid/.test(e.message); } }), 'kaputte Datei: Fehlermeldung');
  const d = await p.evaluate(async () => { const U = window.__ffus; await U.store.write('Snippets', 'FeatureSnippetsTeam.plist', '( { title = "Team Kern"; code = "pos a b -5;"; } )'); return window.__ffSnip.loadSnippetFolder(); });
  ok(d.length === 1 && d[0].group === 'Team' && d[0].title === 'Team Kern', 'Snippet-Ordner: Datei erscheint mit Gruppe ' + JSON.stringify(d));
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
