import fs from 'fs'; import * as GW from '../engine/fontbuilder.js'; import { Font } from '../src/model.js'; import { buildGlyphsText, readBackgrounds, readLayers } from '../src/glyphsio.js';
const load = (t) => { const d = GW.parsePlist(t); const f = Font.fromEngine(GW.parseGlyphsFile(d)); readLayers(d, f); readBackgrounds(d, f); return f; };
const f = load(fs.readFileSync(process.argv[2], 'utf8'));
const show = (f) => { const g = f.glyph('x'); for (const k in g.layers) console.log(JSON.stringify(k), JSON.stringify(g.layers[k].meta), g.layers[k].width, JSON.stringify(g.layers[k].paths.map(P=>P.pts.map(q=>q.a.join(',')).join(' '))).slice(0,150)); };
show(f); const t = buildGlyphsText(f); console.log('---'); show(load(t));
const d = GW.parsePlist(t); console.log(JSON.stringify(d.glyphs.find(g=>g.glyphname==='x').layers.map(l=>[l.name,l.layerId,l.associatedMasterId,l.attr])));
