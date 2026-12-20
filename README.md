# Flyfont

Eigenes Schriftgestaltungs-Programm für Windows und Web. Aufbau, Menüs und Tastenkürzel folgen Glyphs (englische Oberfläche, ⌘ = Strg, ⌥ = Alt), mit eigener Optik und eigenem Code.

## Bauen

```
npm install
npm run build        # Oberfläche → app/ (im Browser: app/index.html öffnen)
npm run pack         # Testpaket: out/Flyfont/Flyfont.html (eine Datei)
npx tauri build      # Windows-App (auf Windows, braucht Rust)
```

Die Windows-App baut GitHub Actions bei jedem Push auf `main` (Workflow „Windows-App bauen“). Den Installer gibt es dann unter *Actions › letzter Lauf › Artifacts › Flyfont-Windows*.

## Aufbau

- `src/` Oberfläche (Übersicht, Edit-Ansicht, Werkzeuge, Menüs, Schriftinfo)
- `engine/` Schrift-Engine (.glyphs lesen/schreiben, Export OTF/TTF/WOFF/Variable, Features, Hinting)
- `css/` Aussehen
- `src-tauri/` Windows-Programm (Tauri 2)
- `test/` Tests (UI-Tests mit Puppeteer)
- `docs/` Notizen zu den Glyphs-Anleitungen, Anleitung

## Lizenzen

Nur freizügige Bibliotheken (MIT, Apache-2.0, Zlib). Liste: [LIZENZEN.md](LIZENZEN.md), Texte im Ordner `Lizenzen/`.
