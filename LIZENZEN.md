# Ductus – verwendete Bibliotheken

Alle Bibliotheken haben freizügige Lizenzen (MIT bzw. Zlib). Ductus darf damit
auch verkauft werden; Pflicht ist nur, die Lizenztexte mitzuliefern (Ordner `Lizenzen/`).

| Bibliothek | Zweck | Lizenz |
|---|---|---|
| opentype.js | OTF schreiben, Schriften lesen | MIT |
| fonteditor-core | TTF/WOFF schreiben | MIT |
| paper.js | Überlappung entfernen, Pfad-Operationen | MIT |
| pako | Komprimierung (WOFF) | MIT + Zlib |
| rfd (Windows-App) | Windows-Dateidialog für verlinkte Bilder | MIT |
| GlyphData (Georg Seifert) | Glyphennamen, Kategorien, Unicode | MIT |
| Tauri (nur Windows-App) | Programmfenster für Windows | MIT oder Apache-2.0 (frei wählbar) |
| Pyodide (Python im Makro-Panel, wird erst beim ersten Skript aus dem Internet geladen, nicht mitgeliefert) | Python-Skripte und Erweiterungen | MPL-2.0 (unverändert benutzt); enthält CPython (PSF-Lizenz) |
| brotli-wasm 3.0.1 (mitgeliefert in vendor/brotli-wasm mit Lizenztext, wird erst beim ersten WOFF2-Export geladen; die Ein-Datei-Testversion lädt es aus dem Internet) | WOFF2-Kompression | Apache-2.0 (unverändert benutzt); enthält Brotli (MIT) |
| pdf.js 3.11.174 (pdfjs-dist; wird erst beim ersten PDF-Hintergrundbild aus dem Internet geladen, nicht mitgeliefert) | erste Seite einer PDF als Bild in der Glyphe | Apache-2.0 (unverändert benutzt) |
| UTIF2 4.1.0 (wird erst beim ersten TIFF-Bild aus dem Internet geladen, nicht mitgeliefert) | TIFF-Bilder lesen | MIT |
| ag-psd 34.2.8 (wird erst beim ersten PSD-Bild aus dem Internet geladen, nicht mitgeliefert) | zusammengesetztes Bild einer Photoshop-Datei lesen | MIT |
| Microsoft Edge WebView2 (nur Windows-App) | Darstellung, von Windows mitgeliefert | Microsoft-Lizenz, Weitergabe erlaubt |
| Wortlisten für Window › Word-o-Mat (je 6.000 häufige Wörter in 7 Sprachen, `src/data/wordlists.js`) | Testwörter | Daten aus OpenSubtitles 2024 via OPUS (Helsinki-NLP), ODC-BY 1.0: Namensnennung nötig, Verkauf erlaubt (Text in `Lizenzen/NOTICE-Wortlisten.txt`); bezogen über die npm-Pakete @zxcvbn-ts/language-* (MIT) |

Nur zum Bauen und Testen (nicht im fertigen Programm): esbuild (MIT), puppeteer-core (Apache-2.0).

Nicht enthalten: GPL-Programme (z. B. ttfautohint). Die Windows-App kann ttfautohint als
getrenntes Programm aufrufen (Window › TrueType Autohint…), wenn die Person es selbst
installiert hat; Ductus liefert es nicht mit und linkt es nicht ein. Für die Tests wird
ttfautohint-py (GPL/FreeType, nur in der Testumgebung) benutzt.

Symbole, Texte und Optik von Ductus sind eigenständig gestaltet; kein Code und
keine Grafiken aus Glyphs.
