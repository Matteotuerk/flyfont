# Flyfont – verwendete Bibliotheken

Alle Bibliotheken haben freizügige Lizenzen (MIT bzw. Zlib). Flyfont darf damit
auch verkauft werden; Pflicht ist nur, die Lizenztexte mitzuliefern (Ordner `Lizenzen/`).

| Bibliothek | Zweck | Lizenz |
|---|---|---|
| opentype.js | OTF schreiben, Schriften lesen | MIT |
| fonteditor-core | TTF/WOFF schreiben | MIT |
| paper.js | Überlappung entfernen, Pfad-Operationen | MIT |
| pako | Komprimierung (WOFF) | MIT + Zlib |
| GlyphData (Georg Seifert) | Glyphennamen, Kategorien, Unicode | MIT |
| Tauri (nur Windows-App) | Programmfenster für Windows | MIT oder Apache-2.0 (frei wählbar) |
| Microsoft Edge WebView2 (nur Windows-App) | Darstellung, von Windows mitgeliefert | Microsoft-Lizenz, Weitergabe erlaubt |

Nur zum Bauen und Testen (nicht im fertigen Programm): esbuild (MIT), puppeteer-core (Apache-2.0).

Nicht enthalten: GPL-Programme (z. B. ttfautohint). Die Windows-App kann ttfautohint als
getrenntes Programm aufrufen (Window › TrueType Autohint…), wenn die Person es selbst
installiert hat; Flyfont liefert es nicht mit und linkt es nicht ein. Für die Tests wird
ttfautohint-py (GPL/FreeType, nur in der Testumgebung) benutzt.

Symbole, Texte und Optik von Flyfont sind eigenständig gestaltet; kein Code und
keine Grafiken aus Glyphs.
