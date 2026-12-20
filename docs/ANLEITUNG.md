# Flyfont – Testversion (Stufe 1, englische Oberfläche)

**Starten:** `Flyfont.html` doppelklicken (Chrome oder Edge). Kein Installieren nötig.
**Oder als Windows-Programm:** auf GitHub unter Actions › neuester Lauf „Windows-App bauen“ › Artifacts › **Flyfont-Windows** herunterladen, entpacken, Installer (.exe) starten.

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

**Bitte melden:** am besten gesammelt als Liste, das Wichtigste oben, gern mit Screenshot.
