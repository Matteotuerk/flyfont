// Baut Ductus: src/main.js → app/dist/flyfont.js, kopiert index.html + css nach app/ (Ordner für Browser und Tauri)
import { build } from 'esbuild';
import { opentypeHints } from './opentype-hints.mjs';
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.join(root, 'app');
/* Handbuch Text-Tokens {{{versionString}}}/{{{buildNumber}}}: Programmversion aus package.json, Build-Nummer = Zahl der Commits */
const PKG = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
let BUILD = '0'; try { const { execSync } = await import('child_process'); BUILD = String(execSync('git rev-list --count HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })).trim() || '0'; } catch (e) { /* kein git */ }
fs.mkdirSync(path.join(app, 'dist'), { recursive: true }); fs.mkdirSync(path.join(app, 'css'), { recursive: true });
await build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, format: 'iife', platform: 'browser', target: 'chrome100', outfile: path.join(app, 'dist/flyfont.js'), external: ['./node/self.js', './node/extend.js'], logLevel: 'warning', minifySyntax: true, plugins: [opentypeHints], define: { __DUCTUS_VERSION__: JSON.stringify(PKG.version || '0'), __DUCTUS_BUILD__: JSON.stringify(BUILD) } });
fs.copyFileSync(path.join(root, 'index.html'), path.join(app, 'index.html'));
for (const f of fs.readdirSync(path.join(root, 'css'))) fs.copyFileSync(path.join(root, 'css', f), path.join(app, 'css', f));
/* mitgelieferte Laufzeit-Dateien (z. B. Brotli für WOFF2 ohne Netz) */
if (fs.existsSync(path.join(root, 'vendor'))) fs.cpSync(path.join(root, 'vendor'), path.join(app, 'vendor'), { recursive: true });
console.log('Ductus gebaut → app/');
