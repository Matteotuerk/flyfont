# Flyfont – Testversion (Stufe 1, englische Oberfläche)

**Starten:** `Flyfont.html` doppelklicken (Chrome oder Edge). Kein Installieren nötig.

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

**Bitte melden:** am besten gesammelt als Liste, das Wichtigste oben, gern mit Screenshot.
