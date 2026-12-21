# Ductus – Testversion (Stufe 1, englische Oberfläche)

**Starten:** `Ductus.html` doppelklicken (Chrome oder Edge). Kein Installieren nötig.
**Oder als Windows-Programm:** auf GitHub unter Actions › neuester Lauf „Windows-App bauen“ › Artifacts › **Ductus-Windows** herunterladen, entpacken, Installer (.exe) starten.

## Aufbau (wie Glyphs)
- **Menüs** wie in Glyphs: File, Edit, Glyph, Path, Filter, View, Script, Window, Help – gleiche Namen und Reihenfolge. Was noch fehlt, ist grau mit „soon“ markiert. Eigene Zusätze stehen jeweils am Ende des Menüs.
- **Font-Übersicht** mit Abschnitten (Uppercase, Lowercase, Figures …). Doppelklick oder Enter öffnet.
- **Edit-Ansicht**: Textzeile, aktive Glyphe als Umriss.
- **Info-Feld** mittig unten (View › Show Info, Strg+Umschalt+I): Name | Unicode, Kern | LSB ⌖ RSB | Kern, Group | Width | Group, darunter X/Y/W/H der Auswahl. Bei einem einzelnen Griff zusätzlich Winkel ∠ und Länge ↔.
- **Werkzeuge** rechts oben in Glyphs-Reihenfolge: Select V, Draw P, Pencil B, Primitives F (Rechtsklick: Rechteck/Oval), Rotate R, Scale S, Knife E, Annotation A (kommt noch), Hand H, Zoom Z, Measurement L, Text T.
- **Seitenleiste**: Layers, Transformations (Ursprung 3×3, Spiegeln, Skalieren, Drehen, Schrägstellen, Ausrichten, Union/Subtract/Intersect), Anchors.
- **Strg+K**: jeden Befehl per Suche finden (englische Namen). **F1**: alle Tastenkürzel.

## Testliste (ca. 20 Minuten)
1. File › New → Übersicht mit Abschnitten, „A“ doppelklicken.
2. Mit **P** ein Rechteck zeichnen, mit **V** Punkte ziehen, Pfeiltasten, Strg+Z.
3. **Doppelklick auf einen Punkt** → Ecke ↔ Rundung (wie Glyphs).
4. Einen Griff anklicken → im Info-Feld Winkel `45` und Länge `100` eintippen. Der Griff rastet trotzdem ins Raster; danach stehen die echten Werte da.
5. Mehrere Punkte wählen → **W/H** eintippen skaliert die Auswahl. Ohne Auswahl sind die Felder grau (Tooltip erklärt warum).
6. Im Info-Feld LSB `40`, RSB `=|` (gleich wie links).
7. **T** wählen, „HAHA“ tippen; zwischen H und A mit Strg+Alt+← kernen (der Wert erscheint auch im Feld „Kern“).
8. **B** (Pencil) frei zeichnen, **F** Rechteck/Oval (Umschalt = Quadrat, Alt = aus der Mitte), **E** (Knife) quer durch das A ziehen → beide Beine werden abgeschnitten, **L** messen.
9. Transformations-Palette: Ursprung wählen, 110 % hoch/runter, 90° drehen, spiegeln, ausrichten.
10. **Raster**: View › Show Grid; Abstand unter View › Grid Spacing… (= File › Font Info › Other). Sichtbar ab etwas Zoom.
11. **Overshoots**: File › Font Info › Masters › Overshoots – pro Master; die Zonen erscheinen als helle Bänder an den Metriklinien.
12. Schrift mit mehreren Mastern: Edit › Edit All Masters at Once (Strg+Alt+Umschalt+M), Punkt verschieben → alle Master. View › Show Master Compatibility (Strg+Alt+N) zeigt die Master übereinander.
13. Strg+S speichern, File › Export (Strg+E) → OTF/TTF/WOFF.
14. **Ziehen wie Glyphs:** Alt-Ziehen am runden (grünen) Punkt lässt ihn zwischen den Griffen gleiten; Alt-Ziehen an einer Ecke bewegt sie ohne Griffe; Alt-Ziehen am Griff behält den Winkel; Strg+Alt-Ziehen am Griff macht den Gegengriff gleich lang; Strg+Alt-Ziehen am Punkt = Nudge.
15. **Kurvensegment direkt ziehen** formt die Kurve (Griffe passen sich an), mit Alt bleiben die Griffwinkel. Alt-Ziehen an einem ganz gewählten Pfad = Kopie.
16. **Umschalt+V** schaltet zwischen Rechteck- und Lasso-Auswahl. **Alt+Enter** macht eine Ecke rund, ohne die Griffe zu bewegen.
17. **Schriftinfo (Strg+I)** ist jetzt ein Fenster mit Reitern oben: Font · Masters · Exports · Features · Other · Notes. Ausprobieren: Achse mit + hinzufügen, Custom Parameter mit + suchen (jede Zeile hat eine Erklärung), Masters links wählen und Overshoots in den Metrik-Zeilen ändern, bei Exports „+ › Add Instance for each Master“, Style Linking (Bold of Regular), unter Other „with Shift“ auf 20 setzen und dann Umschalt+Pfeil probieren, UPM eintippen und „Scale…“ klicken.
18. **Übersicht wie im Video:** links Filter mit Zählern (z. B. „Exporting Glyphs 9/11“), darunter **Languages › Latin** mit Untergruppen. Auf einen roten Zähler klicken: Liste der fehlenden Zeichen, „Generate“ legt sie an und baut Akzente gleich aus Komponenten (bei Großbuchstaben mit .case-Akzent, wenn vorhanden). Unten links die Glyph-Info mit Name, Unicode, Abständen, Gruppen, Export und Farbe.
19. **Edit › Find › Find and Replace (Strg+Umschalt+F):** zum Beispiel „.sc“ durch „.smcp“ ersetzen. Die Vorschau zeigt vorher, was umbenannt wird.
20. **Glyph › Component from Selection:** Teil eines Buchstabens wählen, Befehl aufrufen, Namen eingeben. Der Teil wird eigene Glyphe und als Komponente eingesetzt (in allen passenden Mastern).
21. **Komponente anklicken:** im Info-Feld unten erscheint rechts der Komponenten-Teil. Name eintippen tauscht die Komponente, dazu X/Y, Breite/Höhe in % und Drehung. Der Pfeil öffnet die Komponente. Links oben im Info-Feld stehen Pfade ◇ Punkte · Komponenten.
22. **Rechtsklick** in der Edit-Ansicht oder Übersicht: unten Farbpunkte für die Markierung und „Export“ ein/aus.
23. **Farbmarkierung** (Rechtsklick › Farbpunkt): In der Edit-Ansicht erscheint eine farbige Leiste über der Glyphe, der Kopf im Info-Feld wird eingefärbt.
24. **Mehrere Master:** Jede Form bekommt eine eigene helle Farbe und eine Nummer am Startpunkt (Reihenfolge für die Kompatibilität). Ausschalten unter View › Show Shape Order.
25. **Mehrere Punkte wählen:** Im Info-Feld rechts gibt es neun kleine Kästchen. Damit wählst du, auf welchen Punkt sich X/Y und das Skalieren mit W/H beziehen (z. B. oben links).
26. **Zwei Punkte eines Stamms wählen › Rechtsklick › Add Vertical Hint** (bzw. Horizontal). Ein oranges Band zeigt den Hint. Path › Other › Remove Hints entfernt ihn.
27. **Zeichnen-Werkzeug:** Kurvenpunkt ziehen, dabei Alt drücken: nur der ausgehende Griff bewegt sich weiter, der andere bleibt (Ecke).

### Filter und Pfad-Extras

F1. **Filter › Round Corners…:** Glyphe öffnen, Radius eintippen, die Vorschau zeigt es sofort. Positiver Radius rundet die äußeren Ecken, negativer die inneren. Sind Punkte gewählt, werden nur diese Ecken rund. „Visual Corrections“ lässt spitze und stumpfe Ecken gleich rund wirken. Cancel stellt alles wieder her.
F2. **Filter › Roughen…, Hatch Outline…, Extrude…, Rounded Font…:** gleiche Bedienung mit Vorschau. Strg+R wiederholt den letzten Filter mit denselben Werten.
F3. **In der Übersicht** mehrere Glyphen wählen und einen Filter aufrufen: er wirkt auf alle gewählten Glyphen im aktuellen Master.
F4. **Filter › Shape Order…** (bei mehreren Mastern): alle Formen aller Master nebeneinander. Zwei Formen eines Masters anklicken tauscht sie. „Match First Master“ ordnet automatisch.
F5. **Filter › Glyph as Image…:** speichert die Glyphe als PNG oder SVG.
F6. **Path › Harmonize** (am Ende des Menüs): glatte Punkte zwischen zwei Kurven werden so verschoben, dass die Krümmung auf beiden Seiten gleich ist. Die Griffe bleiben stehen.
F7. **Path › Cursivy…:** schrägt wie Slant, dreht Rundungen aber leicht mit, damit sie geschrieben wirken. Vorschau beim Tippen.
F8. **Monoline (Palette „Stroke“ rechts):** mit dem Zeichenstift einen offenen Pfad zeichnen, dann in der Palette „Add Stroke“. Breite, Höhe, Lage (Left/Center/Right) und runde oder eckige Enden einstellen. Die Punkte bleiben bearbeitbar, die Fläche folgt sofort. „Expand“ macht echte Umrisse daraus.
F9. **Farbschrift (Palette „Color Layers“ rechts):** „Palettes…“ öffnen, Farben wählen (mit Deckkraft), OK. Dann „+ Color Layer“: die Ebene kopiert die Umrisse des Masters und bekommt die nächste Palettenfarbe. Ebene anklicken und bearbeiten, alle Farbebenen sind dabei farbig zu sehen. Mit dem Auswahlfeld wechselst du die Farbe, ↓ ändert die Reihenfolge. Export als OTF ergibt eine COLR/CPAL-Farbschrift. Auch Window › Color Palettes….
F10. **Hinting:** einen Punkt an der Oberkante einer Form wählen › Rechtsklick › Add Ghost Hint (gestrichelte Linie mit Pfeil). View › Show Hints blendet Hints ein und aus. Window › Hinting Preview zeigt die Schrift klein in vielen Größen und vergrößert als Pixel, links mit, rechts ohne Hints.
F11. **Pixel-Schrift:** File › Font Info › Other: Grid Spacing z. B. 50. In einer Glyphe Rechtsklick (oder Halten) auf den Bleistift › Pixel. Klicken setzt ein Pixel, Klick auf ein Pixel löscht es, Ziehen malt bzw. löscht weiter. Die Glyphe „pixel“ entsteht von selbst; ändert man ihre Form, ändern sich alle Pixel. Filter › Pixelate… wandelt vorhandene Umrisse in Pixel um.
F12. **Icon-Font:** File › Import › Icons (SVG)… und mehrere SVG-Dateien wählen (z. B. heart.svg). Jede wird eine Glyphe mit eigenem Code ab U+E000, auf Wunsch als Ligatur (h_e_a_r_t): Tippt man in der fertigen Schrift „heart“, erscheint das Icon. File › Export Icon Webfont… lädt WOFF, CSS und eine HTML-Übersicht aller Icons herunter.
F13. **SVG-Farbschrift:** Window › Color Palettes… › Häkchen „Also export an SVG table“. Der Export enthält dann zusätzlich zu COLR/CPAL eine SVG-Tabelle.
F14. **TrueType-Hinting (nur Windows-App):** ttfautohint von freetype.org installieren (oder ttfautohint.exe neben Ductus.exe legen). Window › TrueType Autohint… › Häkchen setzen, „Test“ muss „Found: ttfautohint …“ zeigen. Dann File › Export › TTF oder Webfont: die Dateien sind mit TrueType-Anweisungen gehintet. Window › Hinting Preview vergleicht mit und ohne.
F15. **Arabisch/RTL:** Glyphen beh-ar, beh-ar.init, beh-ar.medi, beh-ar.fina, alef-ar, alef-ar.fina anlegen (Glyph › Add Glyphs). In einer Glyphe das Text-Werkzeug nehmen und mit arabischer Tastatur ببا tippen: Die Zeile läuft von rechts nach links, und Ductus setzt die passenden Formen (Anfang, Mitte, Ende). View › Right to Left und View › Contextual Forms while Typing schalten das von Hand.
F16. **Mark Cloud und CJK-Raster:** View › Show Mark Cloud einschalten und „a“ öffnen: alle Akzente mit passendem Anker erscheinen blass darüber; bei einem Akzent erscheinen alle Buchstaben, auf die er passt. File › Font Info › Font › Custom Parameters › „CJK Grid“ = 8 und „CJK Guide“ = 80: die Edit-Ansicht zeigt die Geviert-Box mit Raster und Mittelquadrat.
F17. **TrueType-Pixel:** View › Show TrueType Pixels: über der Glyphe erscheint das Pixelraster, rechts ein Wasserfall 8–40 px, unten rechts eine Leiste (px ▲▼, Black & White / Grayscale / ClearType, × schließt). Ein Klick im Wasserfall wählt die Größe. In der Windows-App mit ttfautohint zeigen die Pixel die gehintete Schrift.
F18. **Filter beim Export:** File › Font Info › Font › Custom Parameters › „Filter“ mit dem Wert RoundCorner;40;0 (optional ;exclude:h) anlegen, dann exportieren: alle Ecken sind gerundet, h bleibt eckig. „PreFilter“ läuft vor dem Entfernen der Überlappungen. Filter aus Glyphs-Dateien (auch in Instanzen) bleiben beim Speichern erhalten.
F19. **sbix-Bildschrift:** In einer Glyphe Glyph › Add Image… (PNG) setzen. Window › Color Palettes… › „sbix bitmap sizes“ z. B. 32 64 160 eintragen. File › Export als OTF oder TTF: die Datei enthält die Bilder als Apple-sbix-Tabelle (Mac/iOS, Chrome zeigen sie farbig).
F20. **Hangeul:** Glyph › Hangul Jamo legt die 67 Grundformen an (uni1100 …). Zeichne ein paar davon an ihrer Stelle im Geviert, optional Varianten wie uni1100.horz (vor waagrechtem Vokal) oder uni1161.f (mit Schlusskonsonant). Glyph › Hangul Syllables… › Text 가고간 › Build: die Silben entstehen aus Komponenten, die Varianten wählt Ductus nach Regel. Devanagari: Custom Parameter „shoulderHeight“ zeigt die Schulterhöhe als Linie.
F21. **Eigene TrueType-Anweisungen:** View › Show TrueType Pixels einschalten. Einen Punkt wählen › Path › Add TrueType Align (rundet ihn aufs Pixelraster). Zwei Punkte wählen (z. B. oben und unten an einem Querstrich) › Path › Add TrueType Stem. Die Anweisungen erscheinen lila. Export als TTF (Autohint an, TrueType-Autohint aus): die Schrift enthält die Anweisungen.
F22. **Interpolate und Delta:** Drei Punkte wählen › Path › Add TrueType Interpolate (der mittlere wird zwischen den äußeren eingepasst). Einen Punkt wählen › Path › Add TrueType Delta… › Pixelgröße und Verschiebung (z. B. 12 px, −0,25) eingeben.
F23. **Stems und Hint-Ersetzung:** File › Font Info › Masters › Stems: mit + H / + V weitere Stämme anlegen und Werte eintragen. Beim Export mit Autohint landen alle Werte als StemSnap in der Schrift; überlappende Stämme bekommen automatisch Hint-Ersetzung.
F24. **Volle Farbe, SVG, iColor:** Seitenleiste Color Layers › + Full: Formen bekommen eine eigene Füllfarbe (Feld Fill). + SVG bzw. + iColor › Picture… legt ein SVG- bzw. PNG-Bild in die Ebene. Beim Export entstehen COLR, eine SVG-Tabelle bzw. sbix in der Größe der iColor-Ebene.
F25. **Pixelvorschau:** View › Show Pixel Preview zeigt die übrigen Glyphen der Textzeile gerastert (Größe wie in der TrueType-Ansicht).
F26. **Symbol-Vorlage einlesen:** File › Import › Symbol Template (SVG)… eine Vorlage wählen (z. B. eine mit File › Export Symbol Template… erzeugte), Glyphennamen und Master je Gewicht prüfen, Import.
F27. **TrueType Instructor:** in der Edit-Ansicht Umschalt+I drücken (Werkzeug ganz rechts). Unten rechts erscheinen Pixelgröße und Wasserfall. Zwei Punkte oben und unten wählen und A drücken (lila Snap), zwei Punkte eines Stamms wählen und S drücken (blauer Stem mit Pfeil), X drücken: Richtung wechselt, die vorigen Hints werden blass. Ein Abzeichen anklicken und Entf löscht nur diesen Hint. Rechtsklick › TrueType Autohint (Snap + Stem) setzt beides automatisch. Mit . und , die Pixelgröße ändern und das Raster beobachten.
F28. **TrueType-Zonen:** File › Font Info › Masters, unten „TrueType Zones“ › „Get PS zones“. Im Instructor einen Snap-Hint an der x-Höhe setzen, anklicken: das Info-Feld oben zeigt „Auto (xHeight)“, Rundung und bei Stems den Stamm. Unter Font › Custom Parameters „TTFOvershootSuppressionBelowPPM“ = 30 setzen: der rote gehintete Umriss liegt bei kleinen Größen flach auf der x-Höhe.

### Features, Glyphen, Export, Import, Einstellungen

E1. **File › Export (Strg+E):** oben OTF/TTF, Variable, Webfont. Darunter Remove Overlap, Autohint, „Check font before export“ und **Export Destination** (Ordner wählen, Ductus merkt ihn sich). Findet die Prüfung etwas, zeigt sie eine Liste; ein Klick auf eine Zeile öffnet die Glyphe.
E2. **Schriftinfo › Masters:** neuer Abschnitt **Vertical Metrics** (typo/hhea/win). „Fill in“ setzt sinnvolle Werte, „Reset“ leert sie wieder.
E3. **Schriftinfo › Features:** links eine Gruppe **Automatic** mit den automatisch erzeugten Features (Code nur zum Lesen). **Update** erzeugt sie neu. Darunter: Namen für Stylistic Sets, Tokens und ein kleines Formular für **Kontext-Kerning** (z. B. f T o, −40).
E4. **Türkisch/Katalanisch:** Glyphe „i.loclTRK“ anlegen, dann **Update**. Das locl-Feature entsteht von selbst.
E5. **Glyph › Add Glyphs… (Strg+Umschalt+G):** Rezepte wie „a+acutecomb=aacute“ oder „f+f+i=f_f_i“ bauen die Glyphe gleich aus Komponenten.
E6. **Glyph › Glyph Info…:** Zeichen suchen (Name, Unicode oder das Zeichen selbst), abhaken, „Add to Font“. **Glyph › Custom GlyphData…:** eigene Namen und Unicodes eintragen oder eine GlyphData.xml laden.
E7. **Glyph › Batch Rename…:** z. B. Endung „.sc“ anfügen oder ersetzen. Komponenten, Kerning, Features und Metrik-Schlüssel werden mit umbenannt.
E8. **File › Open:** auch OTF, TTF, WOFF, UFO und designspace (Kerning und Features kommen mit). **File › Import › Outlines…** lädt SVG oder PDF. In Illustrator einen Pfad kopieren und in Ductus mit Strg+V einfügen.
E9. **Edit › Preferences (Strg+,):** Reiter Sample Strings (eigene Probetexte), Shortcuts (auf ein Kürzel klicken und die neue Taste drücken), Appearance (Größe, Akzentfarbe) und Glyph Data.
E10. **Übersicht als Liste:** rechts oben neben dem Größenregler auf das Listensymbol klicken. Spalten anklicken sortiert, Werte lassen sich direkt ändern, Zeilen ziehen ändert die Reihenfolge (sortiert nach #). **Glyph › Sort Glyphs…** sortiert die ganze Schrift neu.
E11. **Eigene Filter:** in der Seitenleiste links „+ Filter“, z. B. „Name enthält .sc“. Der Filter erscheint mit Zähler; Doppelklick bearbeitet ihn.

### Features, Glyphen, Export, Import, Einstellungen

E1. **File › Export (Strg+E):** oben OTF/TTF, Variable, Webfont. Darunter Remove Overlap, Autohint, „Check font before export“ und **Export Destination** (Ordner wählen, Ductus merkt ihn sich). Findet die Prüfung etwas, zeigt sie eine Liste; ein Klick auf eine Zeile öffnet die Glyphe.
E2. **Schriftinfo › Masters:** neuer Abschnitt **Vertical Metrics** (typo/hhea/win). „Fill in“ setzt sinnvolle Werte, „Reset“ leert sie wieder.
E3. **Schriftinfo › Features:** links eine Gruppe **Automatic** mit den automatisch erzeugten Features (Code nur zum Lesen). **Update** erzeugt sie neu. Darunter: Namen für Stylistic Sets, Tokens und ein kleines Formular für **Kontext-Kerning** (z. B. f T o, −40).
E4. **Türkisch/Katalanisch:** Glyphe „i.loclTRK“ anlegen, dann **Update**. Das locl-Feature entsteht von selbst.
E5. **Glyph › Add Glyphs… (Strg+Umschalt+G):** Rezepte wie „a+acutecomb=aacute“ oder „f+f+i=f_f_i“ bauen die Glyphe gleich aus Komponenten.
E6. **Glyph › Glyph Info…:** Zeichen suchen (Name, Unicode oder das Zeichen selbst), abhaken, „Add to Font“. **Glyph › Custom GlyphData…:** eigene Namen und Unicodes eintragen oder eine GlyphData.xml laden.
E7. **Glyph › Batch Rename…:** z. B. Endung „.sc“ anfügen oder ersetzen. Komponenten, Kerning, Features und Metrik-Schlüssel werden mit umbenannt.
E8. **File › Open:** auch OTF, TTF, WOFF, UFO und designspace (Kerning und Features kommen mit). **File › Import › Outlines…** lädt SVG oder PDF. In Illustrator einen Pfad kopieren und in Ductus mit Strg+V einfügen.
E9. **Edit › Preferences (Strg+,):** Reiter Sample Strings (eigene Probetexte), Shortcuts (auf ein Kürzel klicken und die neue Taste drücken), Appearance (Größe, Akzentfarbe) und Glyph Data.
E10. **Übersicht als Liste:** rechts oben neben dem Größenregler auf das Listensymbol klicken. Spalten anklicken sortiert, Werte lassen sich direkt ändern, Zeilen ziehen ändert die Reihenfolge (sortiert nach #). **Glyph › Sort Glyphs…** sortiert die ganze Schrift neu.
E11. **Eigene Filter:** in der Seitenleiste links „+ Filter“, z. B. „Name enthält .sc“. Der Filter erscheint mit Zähler; Doppelklick bearbeitet ihn.

E12. **Edit › Add Placeholder (Strg+Alt+Umschalt+P):** z. B. „nn“ tippen, Placeholder einfügen, „oo“ dahinter. Mit Ende/Pos1 wechselt nur die Glyphe im Placeholder, der Text drumherum bleibt. Eine Glyphe in der Übersicht anklicken geht auch.
E13. **Raster:** Schriftinfo › Other › Grid Spacing 10 und Subdivision 2. Beim Zoomen erscheinen hellere Zwischenlinien, Punkte rasten auf 5er-Schritte.
E14. **Skizze als Bild:** Glyph › Add Image… oder ein PNG/JPG in die Edit-Ansicht ziehen. Das Bild wird auf Schrifthöhe gesetzt, halb durchsichtig. Mit dem Auswahlwerkzeug verschieben, Doppelklick öffnet Deckkraft, Größe, Drehung, Sperren, „Fit to Metrics“. View › Show Image blendet es aus.
E15. **Annotation-Werkzeug (A):** oben erscheint eine Leiste mit Text, Pfeil, Kreis, Plus, Minus. Klicken setzt, beim Kreis die Größe ziehen, beim Pfeil die Richtung. Gesetzte Anmerkungen lassen sich ziehen, Entf löscht, Doppelklick ändert den Text.
E16. **Lineale und globale Hilfslinien:** View › Show Rulers. Aus dem oberen Lineal eine waagrechte, aus dem linken eine senkrechte Hilfslinie ziehen. Mit gedrückter Alt-Taste beim Loslassen wird sie global (rot, in jeder Glyphe dieses Masters). Path › Make Guide Global / Local wandelt um.
E17. **Kerning:** In der Textzeile siehst du gekernte Stellen farbig (rot negativ, blau positiv, View › Show Kerning). Im Info-Feld neben „Kern“ sitzt ein Schloss: Klick macht eine Ausnahme nur für diese Glyphe. View › Show Group Members zeigt die Mitglieder der Gruppen unter der Glyphe. Window › Kerning: Suche links/rechts, Sortieren per Spaltenkopf, Filter „Exceptions“, Clean Up und Compress.
E18. **Messwerkzeug (L):** Maus über die Textzeile bewegen. Eine waagrechte Linie zeigt an dieser Höhe die Abstände zum Rand, Stammdicken, Punzen und das Kerning. View › Show Measurement Line (Strg+Alt+L) lässt die Linie auch mit den anderen Werkzeugen stehen.
E19. **Features in der Textzeile:** In der Edit-Ansicht unten links auf „Features“ klicken und z. B. `liga` oder `ss01` ankreuzen. Die Textzeile zeigt sofort die ersetzten Glyphen (Ligaturen, Alternativen); „Default“ schaltet zurück.
E20. **File › New from Glyph Sets:** Familienname eingeben, Schriftsystem-Kachel wählen (z. B. Latin), Regionen ankreuzen (Western, Central …). Create legt die Schrift mit allen Zeichen an, Akzentbuchstaben gleich als Komponenten.
E21. **Schriftinfo › Font:** Bei Custom Parameters „+“: links die Liste, rechts die Erklärung, Doppelklick fügt ein. Lange Werte mit „…“ im großen Editor bearbeiten. Achsen-„+“ bietet alle registrierten Achsen.
E22. **Schriftinfo › Exports und Features:** „+“ › Add Variable Font Setting legt eine eigene Einstellung für den variablen Export an. Bei Features „+ Feature“ (Liste mit Suche) und „+ Class“ (z. B. Uppercase, wird automatisch gefüllt).
E23. **Schriftinfo › Masters / Exports / Other / ?:** Unter Exports zeigt „Preview“ eine Textprobe der gewählten Instanz (Text änderbar). Masters-„+“ zeigt Add Master, Add Other Font… (Master aus einer anderen .glyphs-Datei) und Duplicate Selected, unten steht „1 of 2“. Other hat „Use Custom Naming“ und die Dateiformat-Version. Das „?“ oben rechts erklärt jeden Reiter.
E24. **Übersicht › Listenansicht und Filter:** Rechtsklick auf die Spaltenköpfe blendet Spalten ein/aus (Script, Subcategory, Case …). Das „+“ unter den Filtern bietet Add Smart Filter, Add List Filter, Add Folder und Remove Filter; Filter kommen per Doppelklick › Folder in einen Ordner.
E25. **File › Export Symbol Template…:** Eine oder mehrere Glyphen wählen. Im Dialog den Gewichten Ultralight, Regular und Black je einen Master zuordnen und dann auf Export klicken. Pro Glyphe entsteht eine SVG-Vorlage für Symbol-Apps (Größe S, mit Grundlinie, Capline und Rändern).
E26. **Devanagari und Arabisch automatisch:** Glyphen wie `ka-deva ssa-deva ra-deva halant-deva k-deva k_ssa-deva reph-deva rakar-deva` anlegen (Glyph › Add Glyphs). In Schriftinfo › Features auf Update klicken: half, akhn, rphf, blwf, pres usw. erscheinen von selbst. Für Arabisch `beh-ar.init/.medi/.fina/.isol` und `lam_alef-ar` anlegen, dann entstehen init/medi/fina/isol und rlig.
E27. **Skripte (Python):** Window › Macro Panel (Strg+Alt+M) öffnen. Beim ersten Mal lädt Python ein paar Sekunden (Internet nötig). Eintippen: `for g in Glyphs.font.selection: print(g.name, g.layers[0].width)` und dann Run (Strg+Enter). Mit „Save as Script…“ landet das Skript am Ende des Script-Menüs; Script › Run Last Script (Strg+Alt+R) wiederholt es. Ein Strg+Z nimmt einen ganzen Skriptlauf zurück. Window › Plugin Manager…: „Add Example Filter“ legt Filter › Move Outlines… an. In der Windows-App liegen Skripte und Erweiterungen in Dokumente\Ductus\Scripts bzw. \Plugins (Script › Open Scripts Folder).

**Bitte melden:** am besten gesammelt als Liste, das Wichtigste oben, gern mit Screenshot.

### Bauteile, Ebenen und Master

B1. **Ebenen-Palette** (rechte Seitenleiste, „Layers“): mit + eine Ebene hinzufügen, Doppelklick benennt um, ⋯ öffnet Kopieren, Umwandeln (Brace/Bracket/Backup), „Use as Master“ und Re-Interpolate. „Add Intermediate Layer…“ (über + oder Strg+K) legt eine Brace-Ebene zwischen zwei Mastern an.
B2. **View › Show all Masters**: alle Master einer Glyphe nebeneinander bearbeiten. **View › Fix Master Compatibility**: gepunktete Linien zeigen, welche Punkte zusammengehören; „Fix automatically“ repariert Startpunkt, Richtung und Reihenfolge.
B3. **Vorschau unten** (Window › Preview Panel): oben in der Vorschau Master, Instanz oder eigene Werte per Regler je Achse wählen.
B4. **Corner Component**: Rechtsklick auf einen Eckpunkt › Add Corner Component, Teil aus der Liste wählen oder „Create New Part“. In der Palette „Parts“ Ausrichtung (links/rechts/mittig) und Skalierung je Master; „Decompose“ macht normale Kontur daraus. Genauso Add Cap (Pfadende), Add Segment und Add Brush (offener Pfad).
B5. **Smart Components**: Glyph › Smart Glyph Settings in der Bauteil-Glyphe, Eigenschaften (z. B. Höhe) anlegen; die Pol-Ebenen entstehen von selbst. Die Komponente in einer anderen Glyphe anklicken: in der Seitenleiste Regler ziehen, die Form ändert sich live.
B6. **Set Anchors für mehrere Glyphen**: in der Übersicht mehrere Glyphen wählen, Strg+U (aktueller Master) oder Strg+Alt+U (alle Master). Strg+Umschalt+U setzt verschobene Standard-Anker zurück, eigene Anker bleiben.
B7. **Ligatur-Anker**: Glyphe f_f_i anlegen (Glyph › Add Glyphs), Strg+U: top_1, top_2, top_3, bottom_… und caret_1, caret_2 entstehen über den Teilen.
B8. **Akzent an Ligatur hängen**: in einer Glyphe aus Ligatur + acutecomb den Akzent wählen, Rechtsklick › Attach to Anchor › top_2. Glyph › Realign Components lässt ihn dort.
B9. **Automatische Ausrichtung**: Komponente wählen, Rechtsklick › Disable Automatic Alignment; danach bleibt sie beim Realign stehen.
B10. **Wo wird eine Glyphe benutzt?** Rechtsklick auf acutecomb (Übersicht oder Komponente in der Edit-Ansicht) › Show all glyphs using this glyph as component: ein neuer Reiter zeigt alle Glyphen mit diesem Teil.
B11. **Komponente im Info-Feld:** neben Drehung gibt es jetzt Schrägstellung (⫽, in Grad) und darunter Bezugspunkt, Position (X/Y) und Größe (W/H) der Komponente. Ins Namensfeld klicken öffnet eine Suchliste mit Vorschau und Unicode, Enter oder Klick tauscht die Komponente.
B12. **Seitenleiste „Component“** (bei gewählter Komponente): Mask schneidet die Komponente aus den übrigen Formen aus, Reverse kehrt ihre Richtung um (z. B. für eine Punze). Bei mehreren Mastern bekommen auch Komponenten eine eigene Tönung und Nummer.
B13. **Rechtsklick auf eine Komponente** wie in Glyphs: Make First, Decompose, Disable Automatic Alignment, Lock Component, … Show Glyph in Font View. Gesperrte Komponenten lassen sich nicht mehr anklicken; Rechtsklick › Unlock Components.
B14. **Anker anklicken** (z. B. „top“ im o): alle Akzente, die an diesen Anker passen, erscheinen grau darüber.
B15. **Path › Assign Background…**: in einer Glyphe den Namen einer anderen eintippen (z. B. „n“), ihr Umriss liegt dann im Hintergrund. In der Übersicht mit mehreren Glyphen (z. B. a.ss01, n.ss01) bekommt jede die Glyphe ohne Endung. **Path › Interpolate with Background** mischt den Umriss mit dem Hintergrund; der Regler zeigt die Wirkung sofort, Abbrechen stellt alles wieder her.
B16. **View › Show Path Errors** (ganz unten im View-Menü): rote Pfeile mit kurzer Erklärung an offenen Pfaden, fehlenden Extrempunkten, falscher Pfadrichtung, fast waagrechten/senkrechten Linien oder Griffen und doppelten Punkten. **Edit › Select Glyphs with Outline Errors** wählt in der Übersicht alle betroffenen Glyphen. **View › Show Curvature** zeigt den Krümmungskamm an allen Kurven.
B17. **Tab / Umschalt+Tab** wählt den nächsten/vorigen Punkt, an Kurven auch die Griffe dazwischen. **Alt+←/→** ändert den linken Abstand, **Strg+←/→** den rechten (mit Umschalt um 10), **Strg+Alt+←/→** schiebt die Glyphe in ihrer Breite.
B18. **==n** ins LSB-Feld tippen: der Schlüssel gilt nur für diesen Master (=n gilt für alle). **Glyph › Transform Metrics**: in der Übersicht mehrere Glyphen wählen, z. B. LSB -10 und RSB 10 mit „Relative“, oder Breite 600 mit „Center“.
B19. **Zeichnen:** beim Ziehen eines neuen Punkts die Leertaste halten verschiebt den Punkt samt Griffen; loslassen und weiterziehen formt wieder den Griff. Im Auswahlwerkzeug ein offenes Pfadende auf ein anderes offenes Ende ziehen verbindet die Pfade (auf den eigenen Anfang: Pfad wird geschlossen).
B20. **Path-Befehle wie in Glyphs:** Correct Path Direction (Strg+Umschalt+R), Tidy up Paths (Strg+Umschalt+T) und Add Extremes wirken mit Auswahl nur auf die gewählten Pfade, ohne Auswahl auf alle, in der Übersicht auf alle gewählten Glyphen. Mit Alt dazu (Strg+Alt+Umschalt+R / T) in allen Mastern. Neue Extrempunkte liegen auf ganzen Einheiten.
B21. **Komponente spiegeln/drehen/schrägstellen** (Transformations-Palette): die Komponente bekommt −100 %, den Winkel bzw. die Schrägstellung, statt nur verschoben zu werden. **Strg+Umschalt+C** öffnet eine Suchliste mit Vorschau (auch ein Zeichen wie „ü“ eintippen). **Strg+Alt+Umschalt+D** löst Komponenten in allen Mastern auf.
B22. **Stern-Punkt (G2):** einen grünen Punkt zwischen zwei Kurven wählen und **Umschalt+Enter** drücken (oder Umschalt-Doppelklick). Er wird zum Stern und rutscht von selbst an die Stelle mit gleicher Krümmung auf beiden Seiten. Zieh danach einen Griff der Nachbarpunkte: der Stern wandert mit. Ohne Stern: einen grünen Punkt mit **Alt** ziehen, ein blasser Stern zeigt die G2-Stelle, dort rastet er ein.
B23. **Vorschau unten** (Fenster-Knopf rechts oben): rechts unten gibt es einen Größenregler (Doppelklick = automatisch), Weiß auf Schwarz, waagrecht spiegeln und auf den Kopf stellen.
B24. **Hint-Werkzeug** (Umschalt+H, letztes Symbol der Werkzeugleiste): von einem Punkt einer Stammkante zum Punkt der anderen Kante ziehen → Hint-Band erscheint (senkrecht gezogen = horizontaler Hint, waagrecht = vertikaler). Klick auf einen Punkt oben/unten = Ghost Hint, nochmal klicken = andere Seite. Alt-Klick auf Punkt oder die Marke links neben der Glyphe entfernt den Hint.
