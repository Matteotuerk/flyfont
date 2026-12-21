# Erzeugt src/data/wordlists.js für Script/Text › Word-o-Mat-Testwörter.
# Quelle: commonWords.json der npm-Pakete @zxcvbn-ts/language-* (Häufigkeitslisten aus OpenSubtitles 2024 via OPUS,
# Lizenz ODC-BY, Hinweis in LIZENZEN.md). Aufruf: python3 scripts/wordlists.py <Ordner mit entpackten Paketen>
import json, sys, os, re, unicodedata
root = sys.argv[1]; N = 6000
langs = {'en': 'en', 'de': 'de', 'fr': 'fr', 'es': 'es-es', 'it': 'it', 'nl': 'nl-be', 'pt': 'pt-br'}
out = {}
for k, pkg in langs.items():
    d = [x for x in os.listdir(root) if x.startswith('zxcvbn-ts-language-' + pkg + '-')][0]
    src = os.path.join(root, d, 'package', 'src')
    words = json.load(open(os.path.join(src, 'commonWords.json'), encoding='utf-8'))
    # Vornamen/Nachnamen und Ausrufe (hmm, aah) herausfiltern; die Namenslisten dienen nur als Filter und werden nicht mitgeliefert
    names = set()
    for nm in ('firstnames.json',):
        try: names |= {x.lower() for x in json.load(open(os.path.join(src, nm), encoding='utf-8'))}
        except FileNotFoundError: pass
    seen, keep = set(), []
    for w in words:
        w = unicodedata.normalize('NFC', w.strip().lower())
        if not (2 <= len(w) <= 16) or not all(c.isalpha() for c in w) or w in seen: continue
        if (w in names and len(keep) > 800) or re.search(r'(.)\1\1', w) or not re.search('[aeiouyäöüàáâãèéêëìíîïòóôõùúûœæ]', w) or re.fullmatch(r'(a+h+|o+h+|u+h+|u+m+|e+h+|h+a+|h+u+h+|a+w+)', w): continue
        seen.add(w); keep.append(w)
        if len(keep) >= N: break
    out[k] = ' '.join(keep)
hdr = '// Erzeugt von scripts/wordlists.py – häufige Wörter je Sprache (OpenSubtitles 2024 via OPUS, ODC-BY; über @zxcvbn-ts/language-*, MIT). Nicht von Hand ändern.\n'
open(os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'wordlists.js'), 'w', encoding='utf-8').write(hdr + 'export const WORDLISTS = ' + json.dumps(out, ensure_ascii=False) + ';\n')
print({k: len(v.split()) for k, v in out.items()}, sum(len(v.encode()) for v in out.values()))
