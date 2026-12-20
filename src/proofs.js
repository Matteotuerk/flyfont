// Flyfont – Wort-Proben für die Vorschau unten
import { kernValue } from './model.js';

// Häufige deutsche und englische Wörter (eigene Auswahl)
const WORDS = ('Haus Hand Himmel Hafen Honig Ofen Ordnung Abend Anfang Bogen Buch Dorf Erde Ende Fenster Garten Glück Insel Jahr Kaffee Kreis Licht Mond Nacht Nebel Ort Papier Quelle Regen Reise Sommer Sonne Stadt Tag Tisch Uhr Vogel Wald Wasser Wind Zeit Zug Äpfel Ärger Öfen Übung Bücher Brücke Grüße Straße Größe Fuß Mädchen Löwe Küste Märchen Schön Wörter ' +
  'Amber Bridge Candle Delta Echo Forest Garden Harbor Island Jungle Kitten Lemon Mirror Nickel Ocean Pepper Quartz River Silver Timber Umbrella Velvet Window Xenon Yellow Zebra ' +
  'abend acht alle anders arbeit auch aufgabe bald baum berg bild blau boden brief dank dunkel ecke eben eis fahrt farbe feld fisch flug form frage frei gabe gang garten gelb geld gift glas gold gras grund gut haus heft hell hier hof hund idee jagd jahr junge kalt kanne kapitel karte katze kind klein knopf kopf kraft kugel lage lampe land laub leben leicht linie loch luft mann markt maus mehr milch mitte morgen musik nabel nacht nadel name nebel neu ohr opfer paket pfad pinsel platz punkt quark quelle rabe rand regal reihe rose rund saft salz sand satz schrift seite sonne spiel stein stift stufe tafel tage tal tinte tisch treppe tropfen uhr umweg vogel wagen wand weg welt wolke wort zahl zaun zeit ziel zimmer zucker zweig über ähnlich ölig übrig müde schön grün hören fühlen löffel küche größe fußweg mäßig ' +
  'about after again also apple banana before black bring brown candle cloud color could dream early every fixed flower jazz jumped jungle know kitchen light little minute night ocean often orange paper quick quiet river round seven shadow silver small square stone story table thank there thing timber under very water where which white window world yellow young zero quartz oxygen'
).split(/\s+/);

export const PREVIEW_MODES = [['line', 'Text line'], ['words', 'Words'], ['spacing', 'Spacing']];

const nonEmpty = (font, n, master) => { const g = font.glyph(n); if (!g) return false; const L = font.layer(n, master); return L.paths.length || L.components.length || n === 'space'; };

function charOf(font, name) { const g = font.glyph(name); return g && g.unicode != null ? String.fromCodePoint(g.unicode) : null; }

// Glyphennamen für die Probe; '|' trennt Wörter (wird zu Leerraum)
export function proofNames(font, active, master, mode, lineNames) {
  if (mode === 'spacing') return spacingNames(font, active);
  if (mode !== 'words') return lineNames;
  const ch = active && charOf(font, active); const out = [];
  const usable = (w) => [...w].every((c) => { const n = font.byUni.get(c.codePointAt(0)); return n && nonEmpty(font, n.name, master); });
  const ok = WORDS.filter((w) => usable(w));
  let pick = ch ? ok.filter((w) => w.includes(ch)) : [];
  if (ch && pick.length < 4 && ch.toLowerCase() !== ch.toUpperCase()) pick = pick.concat(ok.filter((w) => w.toLowerCase().includes(ch.toLowerCase()) && !pick.includes(w)));
  if (!pick.length) pick = ok;
  // Wörter mit dem Zeichen zuerst, kurze und lange gemischt
  pick = pick.slice().sort((a, b) => (a.length % 5) - (b.length % 5) || a.localeCompare(b));
  for (const w of pick.slice(0, 40)) { if (out.length) out.push('|'); for (const c of w) out.push(font.byUni.get(c.codePointAt(0)).name); }
  if (!out.length && active) return [active];
  return out;
}

// Spacing-Reihe nach dem bekannten Muster: HH?HOHO?OO bzw. nn?nono?oo
function spacingNames(font, active) {
  const ch = active && charOf(font, active);
  let a = 'n', b = 'o';
  if (ch && /[A-ZÄÖÜ]/.test(ch)) { a = 'H'; b = 'O'; } else if (ch && /[0-9]/.test(ch)) { a = '1'; b = '0'; }
  const N = (c) => { const g = font.byUni.get(c.codePointAt(0)); return g ? g.name : null; };
  const A = N(a), B = N(b); const X = active;
  const seq = [A, A, X, A, B, A, B, X, B, B, '|', A, X, A, X, B, X, B]; return seq.filter((n) => n);
}

// Positionen mit Kerning
export function proofLayout(font, names, master) {
  const items = []; let x = 0, prev = null, word = 0; const sp = font.glyph('space') ? font.layer('space', master).width : 250;
  for (const n of names) {
    if (n === '|') { x += sp; prev = null; word++; continue; }
    const g = font.glyph(n); if (!g) continue;
    const k = prev ? kernValue(font, prev, n, master) : 0; x += k;
    const w = font.layer(n, master).width; items.push({ name: n, x, w, word }); x += w; prev = n;
  }
  items.width = x; return items;
}
