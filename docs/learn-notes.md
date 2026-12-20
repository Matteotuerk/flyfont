# Notizen zu glyphsapp.com/learn (nur Beschreibung, eigene Worte)
F = Funktion in Glyphs (nachbauen) · R = Reibung/Umweg in Glyphs · V = Flyfont-Verbesserung (Idee)

## edit-view
F: Strg+T neuer Tab, Text tool; Esc macht Glyphe rechts vom Cursor bearbeitbar; Pos1/Ende = nächste/vorige Glyphe im Font (Umschalt: nur gefilterte Menge); Sample Strings in Preferences; Edit › Select Sample Text (Strg+Alt+F), Edit › Other › Next/Previous Sample String; Glyphe zweimal tippen + Vorschau.
R: Werkzeugbuchstaben tippen im Textmodus Text → Esc nötig. Sample-Weiterschalten hat kein Kürzel ab Werk.
V: Sample-Weiter/Zurück mit Kürzel ab Werk; Hinweis bei Tippen von Werkzeugkürzel im Textmodus.

## drawing-good-paths
F: Tab/Umschalt+Tab nächster/voriger Punkt; Alt-Klick Linie → Kurve, Umschalt+Alt orthogonale Griffe; Umschalt-Klick (Draw) Punkt am nächsten Extrem/Wendepunkt; Correct Path Direction (+ alle Master mit Alt); Remove Overlap; Tidy up; Add Extremes; Alt-Ziehen grüner Punkt hält Griffe; Stern-Punkt (G2) Umschalt+Enter/Umschalt-Doppelklick (Glyphs 4); Fit Curve (Strg+Alt+1–8), Balance; Segment ziehen zeigt Original, Alt hält Griffrichtung; Strg+Alt-Ziehen/Pfeile = Nudge; Kontextmenü Connect Nodes, Close Open Paths, Open Corner, Reconnect Nodes; offene Pfade werden nicht exportiert.
R: Halbtote/Null-Griffe nur per Plugin/Tab-Trick finden; Pfadprobleme (Wendepunkte, flache Kurven, Doppel-Überlappungen, Kleinteile, fast-senkrechte Linien, schiefe Griffe) nur über Plug-ins/Skripte; Kürzel für Path › Other selbst anlegen.
V: Eingebauter „Path Check“ mit Liste + Sprung (Null-Griffe, Wendepunkte, fast waagrecht/senkrecht, Kleinteile, offene Pfade, Punkt außerhalb Grenzen) — nur auf Knopfdruck, mit „Reparieren“ je Eintrag.

## spacing
F: Strg-Pfeil LSB, Cmd-Pfeil RSB (Umschalt ×10), Strg+Cmd-Pfeil Glyphe in Breite verschieben; Add Placeholder (Strg+Alt+Umschalt+P); Metrik-Schlüssel (=, |, ==, Rechnen), Update Metrics (Alt = alle Master); Transform Metrics (Relative); Auto-Ausrichtung Komponenten an/aus; Listenansicht mit LSB/RSB-Spalten; Vorschau (Größe, Umdrehen, Unschärfe).
R: macOS-Kürzelkonflikte; Auto-Spacing, Prüfungen (tabular, monospace), Metrik-Schlüssel-Verwaltung nur per Skript; Blindfold/Space Bar als Plug-ins.
V: Metrik-Schlüssel-Übersicht (Tabelle), Tabular-/Monospace-Prüfung eingebaut, „Abdecken“ (Blindfold) als Ansicht, Master-Vergleich der Abstände.

## kerning
F: Strg+Alt-Pfeile Kern (links), Cmd+Alt rechts; Schloss-Symbole für Ausnahmen; Messwerkzeug zeigt Kerning farbig; Show Group Members; Kerning-Fenster: Suche, Sortieren, Clean up, Compress, Kopieren/Einfügen; Listenansicht mit Gruppen; File › Import › Metrics; Kerning-Schritte 10/1 nur per Makro.
R: Kern-Lücken/Kollisionen/Überkerning nur per Skripte (KernCrasher, GapFinder); Kerning über Master interpolieren per Plugin; Schritte nur per Makro.
V: Schrittweite in Einstellungen; Kollisions-/Überkern-Check eingebaut; Kerning-Vergleich über Master.

## creating-icons
F: File › New Icon Set; Primitives mit Zahlen (Mitte, B/H, Schloss, 9-Punkt-Ursprung); Kontur-Einstellung (Breite, 3 Positionen) unten rechts; Doppelklick wählt ganze Form; Round Corners (Visual corrections); Maske „Subtract“; Drehen am Begrenzungsrahmen (Alt Mitte, Umschalt 45°); Kontextmenü Create Component from Selection; Smart Components mit Achsen; Export PNG/SVG/PDF mit Tokens im Dateinamen.
R: Größen-Varianten jeweils Zwischenebene von Hand; optischer Ausgleich per Hand.

## vertical-metrics
F: Parameter typo/hhea/win, Use Typo Metrics, STAT, TTF Zones.
R: Drei Metrik-Sätze von Hand rechnen; je Master/Kursivdatei kopieren; Extremwerte per Skript.
V: „Vertical Metrics“-Assistent: misst höchste/tiefste Glyphe, Strategie wählen (Web/Google/klassisch), setzt alle Master gleich, Vorschau der Zeilenabstände.

## tokens
F: Number Values je Master ($name), Rechnen ${…}, Glyph-Eigenschaften ${glyph:RSB}, Prädikate $[…] (wie Smart Filter), Alt-Klick zeigt Wert/Liste.
R: Syntax auswendig, Werte nur per Alt-Klick prüfbar, Eigenschaften nur über Makro-Fenster herausfindbar.
V: Autovervollständigung + Live-Vorschau des Token-Werts im Feature-Editor, Eigenschaftsliste eingebaut.

## contextual-kerning
F: Feature kern mit Platzhalter (Automatic Code Snippet), #ifdef VARIABLE, Number Values, Text Preview zeigt GPOS.
R: Syntax unintuitiv; kein Kontext-Kerning in der Edit-Ansicht; je Master Werte von Hand.
V: Kontext-Kerning-Paare im Kerning-Fenster anlegen (Code wird erzeugt), Vorschau in der Edit-Ansicht.

## make-your-font-work-in-windows
F: Export-Parameter DSIG, Rename Glyphs, Update Features, Remove Features, Keep Kerning in one Lookup, Legacy-Encodings-Filter.
R: Testen nur in Windows-VM; Word-Fallstricke (Namen, Familien RIBBI, Features aus).
V: Flyfont läuft unter Windows: „Schnell installieren/aktualisieren“ (Test-Install mit Versionsnummer gegen Cache-Probleme), Namens-Check für Word (RIBBI, Länge).

## easy-oblique
F: Path › Transformations-Filter (Slant / Cursivy mit Kurvenkorrektur nach Standard-Stämmen, Ursprung halbe x-Höhe), Metrik „Slant Height“, Interpolate with Background (Regler).
R: Schräge Stämme werden dicker/dünner (13 % bei 30°); diagonale Extrempunkte von Hand/Skript löschen; Cursivy über-korrigiert Punzen → Hintergrund-Interpolation als Umweg; kein Roman/Italic-Vergleich ohne Skript.
V: „Oblique“-Dialog mit Stammausgleich (Dicke bleibt), alte Extreme automatisch ersetzen (alle Master), Vorschau Roman ↔ Italic überlagert.

## stylistic-sets
F: Namen .ss01–.ss20 → Features › Update erzeugt Code; Features-Popup unten in Edit-Ansicht zum Testen; Duplicate Glyph; Find and Replace (Strg+Umschalt+F, Namen); Kontextmenü „Show all glyphs that use this glyph as a component“; ssXX-Namen pro Sprache.
R: Akzent-Varianten = Kette (duplizieren, .001 → .ss01 umbenennen, Composites neu); featureNames-Syntax für Sprachen.
V: „Make Stylistic Set“: aus gewählten Glyphen + allen davon abhängigen Akzentglyphen .ssNN anlegen (Composites zeigen automatisch auf die neue Basis).

## creating-fonts-with-complex-outlines
F: Parameter Disable Subroutines, Autohint off, Export TT/PS Hints off; Smart Filter „Has Hints“; Filter Roughen; Save as TrueType.
R: Parameter je Instanz einzeln; Hinweise-Entfernen nur per Skript; Fehlschläge („too many subpaths“) erst beim Drucken.
V: Export-Prüfung warnt bei sehr komplexen Umrissen und schlägt Optionen vor.

## diacritics
F: Sprachen-Seitenleiste (fehlende Glyphen, Generate); Anker top/bottom/ogonek und _top…, Ankerform zeigt Lage (Raute auf Metriklinie, Kreis frei, Quadrat in Zone); Set/Reset Anchors (Alt = alle Master); Kontextmenü Add Anchor; Umbenennen per Enter; „Mark cloud“ (graue Vorschau aller passenden Akzente beim gewählten Anker); *origin-Anker; Doppelklick auf Komponente öffnet Quelle; Decompose; Automatic Alignment aus; Component from Selection (idotless); .case-Akzente; Legacy-Abschnitt generieren.
R: Anker uneinheitlich über Master → Skript; Alt-Varianten für alle Master vergessen; Komponenten nicht direkt bearbeitbar; Rebuild nur über Create Composite erneut; Center-Marks fehlen in der Seitenleiste.
V: Anker-Abgleich über Master eingebaut (fehlende ergänzen), „alle Master“ als sichtbarer Schalter statt Alt-Geheimtaste, Komponente „an Ort bearbeiten“ (Quelle wird live geändert), Anzeige welche Glyphen eine Komponente nutzen.

## intermediate-layers
F: Layers-Palette: + kopiert Ebene (Backup), Aktionen-Menü/Rechtsklick: Intermediate Layer (Position eingeben), Re-Interpolate; Show All Instances.
R: Neue Ebene wird nicht ausgewählt (falsche Ebene bearbeitet); umgewandelte Ebene muss erst re-interpoliert werden; Position = Ausprobieren.
V: Neue Ebene sofort aktiv + farbig markiert; „Zwischenebene hier“ setzt Position = aktuelle Vorschau-Position und interpoliert gleich; Regler für Vorschau.

## creating-a-variable-font
F: Font Info › Font › Axes (+, Tags), Masters mit Achsenwerten/Icons, Strg+1/2 Master; Set Anchors für alle Master; Show Master Compatibility + Filter › Shape Order; Exports: Instanzen (Style Name, Weight/Width Class, Style Linking), „Variable Font Setting“, „Instance as Master“; Ebenentyp Intermediate mit Koordinaten (virtuelle Master); Parameter Virtual Master, Variable Font Origin, Axis Mappings, Axis Location, STAT; Reconnect Nodes/Open Corner; Export › Variable.
R: Kompatibilität von Hand halten; Überlappungen → dunkle Kanten → von Hand entfernen/Skript; Axis Location je Master+Instanz von Hand; Test nur in externen Tools.
V: Eingebaute VF-Vorschau mit Reglern; Axis Location als Tabelle (alle Master/Instanzen auf einen Blick); Export-Prüfung warnt vor Überlappungen.

## naming
F: Family (Font), Style (Exports), lokalisierte Namen, Style Linking, WWS-/Typographic-Namen, Weight/Width Class, Full/PostScript Name, Name Table Entry.
R: Namen an vielen Stellen, Apps lesen sie unterschiedlich; PS-Namen-Längen/Zeichen-Grenzen; Weight Class < 250 Probleme; Name-IDs von Hand nachschlagen.
V: Namens-Vorschau „so erscheint die Familie in Word / Adobe / macOS“ + Prüfung der Grenzen.

## corner-components
F: _corner.*-Glyphen (Anker left/right/origin), Rechtsklick Ecke › Add Corner Component, Ausrichtungsknöpfe im Info-Feld (links/rechts/beide/keine), Skalierung, Show Extra Nodes, Decompose Corner Component, Pfeil im Info-Feld öffnet Quelle.
R: Falsches Segment geraten; Skalieren verzerrt; Spiegeln erfordert eigene Glyphe; eins nach dem anderen; verwaiste Ecken per Skript.
V: Ecke auf viele Punkte zugleich („alle ähnlichen Ecken“), Vorschau beim Darüberfahren.

## harmonization
F: Fit Curve (8 Stufen, Strg+Alt+1–8), Alt-Ziehen grüner Punkt; Speed Punk (Krümmungskamm) als Plugin; Harmonisieren nur per Plugins (Green/Grey Harmony, SuperTool), Tunnify per Skript; Null-Griffe per Plugin.
R: Keine eingebaute Harmonisierung; Innen/Außen unterschiedliche Fit-Stufen; G2 von Hand.
V: Eingebaut: Show Curvature (Kamm), „Harmonize“ (G2 an grünen Punkten, Griffe halten Extreme), Null-Griffe-Check — jeweils nur auf Befehl.

## alter-the-glyph-order
F: Listen-Filter in der Font-Seitenleiste (Name + Glyphenliste), Mehrfachauswahl Filter; Parameter glyphOrder (mit **Überschriften**); GlyphData sortName.
R: glyphOrder ändert auch Export-Reihenfolge; XML-Bearbeitung von Hand.
V: Glyphen in der Übersicht per Ziehen umsortieren (getrennt: Anzeige-Reihenfolge vs. Export-Reihenfolge).

## rounded-corners
F: Filter › Round Corners (Radius, Visual Corrections, Live-Vorschau, auf Auswahl/Glyphen), Aktionen-Menü „Copy Custom Parameter“ → als Export-Filter (RoundCorner;r;0|1, negativ = Innenecken, include:); Filter › Rounded Font (Stamm aus Masters).
R: Direkt anwenden zerstört Original; Parameter-Kopieren-dann-Abbrechen-Falle; Innenecken nur nach Remove Overlap.
V: Filter als „nicht-destruktive Ebene“ (Live-Filter, jederzeit änderbar) + Knopf „als Export-Filter speichern“.

## making-small-caps
F: Suffixe .sc/.smcp/.c2sc; Smart Filter (Count of Paths > 0), Find & Replace mit Regex (\L, \1); Metrik mit Scope Case=Smallcaps; Seitenleiste Small Caps + fehlende generieren; Add Glyphs Alias-Syntax i.sc=idotless.sc; Create Composite.
R: Skalieren mit Stammerhalt nur per Bezahl-Plugin (RMX); Umbenennen per Regex/Skript.
V: „Make Small Caps“: Skalieren mit Stammausgleich (aus Dimensions), Höhe = Small-Cap-Metrik, Abstände anpassen, Umbenennen automatisch.

## mark-attachment
F: Set/Reset Anchors, Add Anchor, Sprachen-Seitenleiste → nötige Akzente; Glyph › Make Component Glyph (Composites neu aufbauen); Window › Glyph Info.
R: Anker oft von Hand korrigieren; .case/.sc-Akzente = viele Handschritte; Null-Breite-Akzente schwer anklickbar.
V: „Make .case marks“ (Kopie, über Versalhöhe schieben, Anker neu, Composites umstellen); Null-Breite-Glyphen in Edit-Ansicht mit Klickfläche.

## pixel-perfection
F: UPM, Grid Step + Subdivision (Font Info › Other).
R: UPM ÷ PPM von Hand rechnen.
V: Raster-Rechner: „Ziel-Pixelgröße“ eingeben → UPM/Grid-Vorschläge; Pixel-Vorschau bei Größe X.

## webfonts
F: Export: OTF/CFF vs TT, WOFF/WOFF2, Autohint, Remove Overlap, Export Destination; Parameter Webfont Formats/Only, Remove/Keep Glyphs (Wildcards), Feature-Teilmengen, TTFAutohint-Optionen; Copy Glyph Names.
R: Formate einzeln vergleichen; Teilmengen → Feature-Fehler; testen in externen Tools.
V: Export-Dialog zeigt Dateigröße je Format; Teilmengen-Assistent (Sprachen ankreuzen) mit automatischer Feature-Bereinigung; eingebaute Web-Testseite.

## custom-parameters
F: Custom Parameters in Font/Masters/Exports (+, Häkchen an/aus, Reihenfolge ziehen, Suche mit Erklärung), lokalisierbare Namen, Sample texts, EditView Line Height, glyphOrder; Filter-Dialoge: ⚙ „als Parameter speichern“; include:/exclude:; PreFilter; Kopieren/Einfügen zwischen Instanzen, Mehrfachauswahl.
R: Abbrechen-statt-Anwenden-Falle; Vorrang-Regeln (Exports > Font, Instance > Master) unsichtbar; Mehrfach-Einfügen von Hand.
V: Parameter-Editor mit Suche + Beschreibung + Wert-Hilfe; Anzeige „wirksamer Wert“ und woher er kommt; „auf alle Instanzen anwenden“.

## importing-existing-fonts
F: UFO öffnen/speichern; Convert to Cubic/Quadratic; Add Other Font als Master; Enforce Compatibility Check; Correct Path Direction in all Masters; Shape Order; Update Glyph Info; Features Update; Kerning Clean up; Get Hints from Master.
R: OTF verliert Features/Komponenten; Composites je Master neu bauen; Kompatibilität von Hand.
V: OTF/TTF öffnen mit automatischer Komponenten-Erkennung (gleiche Formen → Komponenten) und Feature-Rückgewinnung (GSUB/GPOS → Code/Kerning).

## importing-from-illustrator
F: Grid Spacing (0 = Kommazahlen), Einfügen aus Illustrator, „Correct Bounds“-Abfrage, Round Coordinates, Transformations zum Einrasten.
R: Falsche Größe/Position beim Einfügen; Ursprung je Illustrator-Version anders; jede Glyphe einzeln positionieren.
V: Einfügen von SVG/AI-Pfaden mit Optionen „auf Versalhöhe skalieren“, „auf Grundlinie setzen“, „Abstände 50/50“; mehrere Formen → mehrere Glyphen (nach Reihenfolge/Name).

## figure-sets
F: Seitenleiste Number › Decimal Digit generieren; Add Glyphs zero=zero.tf; Suffixe .tf/.tosf/.lf/.osf; Features Update erzeugt lnum/onum/pnum/tnum; Stil-Erkennung der Standardziffern.
R: Jede Ziffernart = Add Glyphs je Ziffer; Features nur nach „Update“.
V: „Figure set“-Knopf: Satz wählen (tabellarisch/proportional, Mediäval/Versal) → alle 10 angelegt, tabellarische Breite gleich gesetzt.

## fractions
F: Duplicate + Find&Replace .001→.dnom; Transform scale; Offset Path; Add Glyphs .numr aus .dnom; Features numr/dnom/frac automatisch; fraction-Glyphe + Kerning.
R: Skalieren + Strich ausgleichen von Hand je Ziffer; Fraction-Fever-Code per Skript.
V: „Build Small Figures“ (numr/dnom/sups/sinf) mit Stammausgleich; besserer frac-Code ab Werk.

## porting-to-glyphs
F: UFO lesen/schreiben; File › Import › Metrics (AFM); Einstellungen „Keep glyph names from imported files“, „Disable automatic alignment for imported files“; Font Info › Other: Use custom naming, Disable automatic alignment; Kerning compress; Pos1/Ende.
R: Kerning-Gruppen per Skript; doppelte Glyphen (arab. Präsentationsformen) von Hand.
V: Import-Assistent zeigt, was umbenannt würde (vorher/nachher) mit Abwahl.

## recipes
F: Add Glyphs: Namen oder Zeichen (ä→adieresis), t_t = Ligatur aus Komponenten, a=b (eine Komponente), base+mark=result (Anker), f.ligature+icaron=f_icaron.liga, Bereiche uni2500:uni257F; Window › Glyph Info (eingebaute Rezepte); #exit/#entry-Anker; Copy Glyph Names › One per Line.
R: Rezepte in externem Editor bearbeiten; Hilfsglyphen von Hand.
V: Add-Glyphs-Feld mit Vorschau (was entsteht, Warnung bei Unbekanntem), Rezept-Autovervollständigung.

## positioning-with-number-values
F: Features: pos mit Wertangaben, Klassen-Bereich, Masters › Number Values ($name, ${…}), Compile.
R: Rechnen von Hand; Fehler erst beim Compile.
V: Fehler live beim Tippen (haben wir), Werte-Vorschau je Master.

## batch-renaming
F: Edit › Find › Find and Replace (Strg+Umschalt+F) für gewählte Glyphnamen, Regex, leeres Suchen = Suffix anhängen; Suche in Font-Ansicht.
R: Versteckte Suffix-Funktion; Regex nötig; Ligaturen landen in dlig → von Hand nach liga.
V: Umbenennen-Dialog mit Vorschau-Tabelle (alt → neu), Vorlagen (Suffix anhängen/ersetzen/entfernen), Konflikt-Warnung; Feature-Zuordnung (liga/dlig) per Kontextmenü.

## creating-an-icon-webfont
F: Font Info Copyright-Refresh; +/− in Font-Fenster; uniE000-Namen = PUA; Strg+0 Einpassen; Info-Feld L/R; Grid Step/Subdivision; Export WOFF + Destination.
R: Namenskonflikte (PUA); CSS von Hand; Cache-Probleme.
V: Icon-Font-Export mit fertiger CSS/HTML-Vorschau.

## superscript-and-subscript-figures
F: Add Glyphs-Rezepte → .sups/.sinf aus .dnom (Komponenten); Path › Transformations Translate Y; Features Update erzeugt sups/subs/sinf.
R: Jeden Satz von Hand verschieben; Update vergessen → Features fehlen.
V: Features automatisch aktuell halten (Hinweis „Features veraltet“ + Ein-Klick-Update; beim Export automatisch); Small-Figures-Assistent.

## working-with-ufo
F: Einstellungen Keep names / Disable alignment für Importe; Export › UFO (Produktionsnamen); Save As UFO; Import Metrics mit Gruppen.
R: Glyphs-Eigenes geht in UFO verloren; ein UFO je Master; Gruppen-Seiten vertauscht zu MetricsMachine.
V: UFO/designspace-Export aller Master auf einmal mit Bericht, was verloren geht.

## creating-an-all-caps-font
F: Kategorien-Filter, Remove Glyph (Strg+Entf), Update Glyph Info (mehrere Unicodes), Add Glyphs I=i usw., locl für Türkisch, Smart Filter (Count of Paths, Category, Is Auto-Aligned), Filter › Transformations › Metrics relativ (cpsp-Sperrung), Alignment Zones.
R: Viele Handschritte; Smart-Filter-Bau umständlich.
V: Vorlage „All-caps font“: Kleinbuchstaben → Verweis auf Versalien in einem Schritt (inkl. Türkisch-i/locl).

## custom-sidebar-entries
F: Seitenleiste Kategorien/Sprachen; eigene Gruppen per plist (name, icon, subGroup, list, predicate); CustomFilter-Dateien neben der .glyphs; Script › Open Scripts Folder.
R: plist von Hand, Neustart nötig, Syntax heikel.
V: Eigene Seitenleisten-Gruppen/Filter direkt in der App anlegen (Liste oder Bedingungen per Formular), werden in der Datei gespeichert.

## hinting-manual-postscript-hinting
F: Rechtsklick › Add Horizontal/Vertical Hint (zwei Extrempunkte), Ghost Hint (ein Punkt), Info-Badge oben/unten umschalten, Make Ghost Hint; Autohint für Glyphen ohne manuelle Hints; Hints im ersten Master.
R: Ein manueller Hint → alle von Hand; Test nur extern (InDesign).
V: Hint-Vorschau in kleinen Größen direkt in Flyfont (gerastert), Auto-Hints als Startpunkt übernehmen und anpassen.

## hinting-postscript-autohinting
F: Autohint beim Export (OTF), Parameter Autohint je Instanz; Masters: Vertical/Horizontal Stems; Alignment Zones mit „Update“-Knopf (raten); Parameter blueScale/blueShift/blueFuzz/Family Alignment Zones.
R: Zonen-Regeln (max 6+6, Abstände) von Hand; geratene Zonen verfehlen Overshoots; Test nur extern.
V: Zonen-Prüfung mit Klartext-Fehlern, Zonen aus Glyphen messen (höchste/tiefste Punkte je Gruppe), Stamm-Werte aus Dimensions übernehmen.

## monoline
F: Offene Pfade + Filter › Offset Curve (Make Stroke, Position %, Auto Stroke), Round Corners, Roughen; Filter als Parameter (⚙ Copy Custom Parameter); View › Show Offset Preview.
R: Filter nur über Parameter-Kopieren in Instanzen; Vorschau erst nach einmal Anwenden; Reihenfolge der Filter von Hand testen.
V: Kontur direkt als Pfad-Eigenschaft (Strichstärke, Enden, Ecken) mit Live-Anzeige, nicht-destruktiv (Glyphs 3 hat Strokes als Pfad-Attribute – nachbauen).

## slashed-zero
F: Add Glyphs zero=zero.zero; Features Refresh baut „zero“; Kontextmenü Component From Selection, Add Component, Add Anchor, Export an/aus; Align Selection zentriert Anker zwischen zwei Punkten.
R: Jede Ziffernvariante einzeln; Anker von Hand.
V: (in Figure-set-Assistent integriert)

## pixelfont
F: UPM/Grid/Subdivision; Pixel-Werkzeug (unter Pencil, Klick/Ziehen setzt/löscht Pixel-Komponente); Alt-Ziehen dupliziert; Alt-Rahmen wählt Komponenten; Show Next/Previous Glyph (Ende/Pos1); Parameter Rename Glyphs, Filter/PreFilter; Window › Text Preview.
R: Diagonale Pixel nicht verbunden (Offset-Trick); Filter-Wiederverwendung umständlich.
V: Pixel-Werkzeug mit „Pixel verbinden“-Option; Pixel-Form als Auswahl (Quadrat/Kreis/…).

## segment-components
F: _segment.*-Glyphen mit start/end-Ankern; Rechtsklick Segment › Add Segment Component (Suche).
R: Anker exakt auf Endpunkten; pro Master manuell hinzufügen; Knotenzahl bleibt → Verzerrung.
V: Segment-Komponente in allen Mastern zugleich einfügen.

## unicode
F: Window › Glyph Info (Strg+Alt+I in Glyphs; Suche, Name, Unicode, Zerlegung, „Add to Font“); Unicode in Font-Ansicht; Add Glyphs original=duplicate; Metrik-Schlüssel =space für Breite; mehrere Unicodes je Glyphe; uniXXXX/uXXXXX-Namen.
R: Hex-Codes kennen müssen; externe App UnicodeChecker.
V: Glyph Info eingebaut mit Zeichen-Suche (auch nach Beschreibung „a with ring“), Zeichen kopieren.

## component-tricks
F: Add Component (Q aus O); Component from Selection; Kontextmenü Add Guide (durch zwei Punkte); Hilfslinien/Anker kopieren-einfügen; _-Präfix/Export an/aus; Enable Automatic Alignment; #exit/#entry.
R: Pfade+Komponenten gemischt → keine Auto-Ausrichtung; Anker auf gleicher Höhe von Hand; Winkel über Hilfslinien-Trick.
V: Warnung „Auto-Ausrichtung aus, weil Pfade gemischt“ mit Knopf „Pfade in Komponente umwandeln“.

## smart-components
F: _part./_smart.-Glyphen; connect/_connect-Anker; Ebenen duplizieren (NarrowShoulder …); Smart Glyph Settings (Eigenschaften min/max, Ebenen zuordnen); Rechtsklick Show Smart Component Settings (Regler); Bounding Box Width/Height; Smart-Griffe = Anker mit Eigenschaftsnamen.
R: Ebenen/Werte je Ebene von Hand; Regler „unhandlich“; Ankernamen müssen exakt passen.
V: Smart-Assistent: Eigenschaft anlegen → Ebene wird gleich erzeugt und verknüpft; Regler direkt im Info-Feld; Ziehgriffe ab Werk.

## advanced-diacritics-multiple-anchors
F: top_viet, top_1/top_2 usw.; Alt-Ziehen kopiert Anker; Info-Feld der Akzent-Komponente: Anker auswählen.
R: Zusatzanker von Hand je Glyphe; Massen-Umstellung per Skript.
V: Anker-Auswahl für viele Composites zugleich.

## advanced-diacritics-narrow-marks
F: Duplicate (.001) → umbenennen .i/.narrow → Create Composite (Alt = alle Ebenen).
R: Jeder schmale Akzent von Hand; Composites danach neu bauen.
V: Composites erkennen neue Varianten selbst und fragen „neu aufbauen?“ (eine Liste, ein Klick).

## features-part-1..4 + ligatures
F: Features-Reiter: + mit durchsuchbarer Tag-Liste, Code-Feld + Notiz-Feld, Häkchen „automatisch“ und „deaktiviert/active“, Compile, Spec-Knopf (Microsoft-Doku), Fix-Knopf bei Warnungen (z. B. fehlendes ;), Update, Snippets (Lookup-Flags), Autovervollständigung + Syntaxfarben, Alt-Klick Glyphname = Vorschau, Strg+] / Strg+[ einrücken; Klassen (+ › Class, automatisch generiert z. B. AllLetters, Reihenfolge ziehen); Prefix; Features-Popup unten links in Edit-Ansicht (Feature anwenden, Update Features); Decompose (Alt = alle Master); Set Anchors setzt top_1/caret_1 bei Ligaturen; .liga-Suffix → liga statt dlig; Copy Glyph Names › Space Separated.
R: Fehlende Semikolons häufigster Fehler; Glyphnamen statt Zeichen; Klassen von Hand gleich lang/gleiche Reihenfolge; ignore-sub-/Lookup-Reihenfolge-Fallen; Testen = Compile → Edit-Tab → Feature wählen → tippen.
V: Live-Vorschau des Features direkt neben dem Code (Testzeile, kompiliert beim Tippen); Klassen-Editor mit Glyph-Auswahl (Klick in Übersicht); Prüfung „Klassen ungleich lang“ mit Zeile; Zeichen im Code erlaubt (ä → adieresis beim Kompilieren); Ligatur-Ziel (liga/dlig) per Kontextmenü.

## switching-shapes
F: Layers-Palette: + dupliziert Master, Rechtsklick › Alternate (Bracket-Ebene), Doppelklick Ebenenname = Achsenbereich; Use as Master; Preview „Show all instances“; Parameter Feature for Feature Variations, Rename/Remove Glyphs mit Wildcards; Snippets „OTVAR Feature Variations“.
R: Bracket-Ebenen mehrachsig mühsam; statisch vs. variabel getrennt pflegen.
V: Bracket-Ebene mit Regler-Vorschau („ab hier wechselt die Form“), automatisch gleich für statisch + variabel.

## advanced-diacritics-adapted-base-letters
F: Basis-Varianten g.topAccent / .bottomAccent / kombinierte Suffixe werden von Composites bevorzugt.
R: Für jeden Ankertyp Kopie von Hand; strenge Namensregeln.
V: Kontextmenü „Variante für Akzente oben anlegen“ → Name richtig + Composites neu.

## sketching
F: Align Selection (x oder y), Pfeile (Umschalt 10, Strg 100), Show Info mit Stammbreite/-höhe + Schloss; Alt-Klick Segment = Griffe, Rücktaste entfernt Griff; Fit Curve; Alt-Ziehen Punkt bewegt ihn zwischen Griffen.
R: Grobe Punkte, mehrere Durchgänge Ausrichten; Stammdicken von Hand angleichen; Overshoot von Hand.
V: Sketch-Hintergrund (Bild) mit „Nachzeichnen“ (sauberer Tracer, wenige Punkte an Extremen — juju-Wunsch).

## getting-your-glyph-names-right
F: Glyph Info (Suche, Bindestrich für Schriften, Add to Font, Mehrfachauswahl); Info for Selection (Produktionsname); Update Glyph Info; Use custom naming; Zeichen → Name beim Tippen.
R: Strenge Namensregeln; Update setzt eigene Namen zurück.
V: Namens-Prüfung beim Tippen mit Vorschlag.

## adding-glyphs-to-your-font
F: Seitenleisten-Zähler „8/24“ (vorhanden/gesamt), Rechtsklick → fehlende Glyphen anzeigen → Generate; Gruppen Categories/Languages/Filters; Add List Filter; Duplicate; Add Glyphs mit Bereichen a:z, uni0300:uni033F, Rezepten; Glyph Info (Suche nach Name/Unicode/Zeichen, -deva für Schrift); + unten in Font-Ansicht (newGlyph mit Autovervollständigung); − / Strg+Entf.
R: Neue Glyphe landet unsichtbar unter „Other“; .001-Suffixe umbenennen.
V: Neue Glyphe wird sofort angezeigt + Namensfeld aktiv; Duplizieren fragt gleich nach Suffix (.ss01, .alt …).

## multiple-masters-part-1
F: Masters-Reiter: + › Add Master / Add Other Font / Duplicate Selected; Alt-Ziehen Master dupliziert; Strg+1/2; Master-Umschalter oben; Alt = alle Master bei Paths-Befehlen; Edit › Show all Masters (nebeneinander); Strg+Alt-Ziehen/Pfeile = Nudge; Hilfslinie als Messlinie (Kontextmenü), Strg+Alt+Cmd = Messwerkzeug kurz, G macht Messlinie zu Hilfslinie.
R: Alle Zahlenfelder in allen Mastern gleich befüllen; Glyphe in jeden Master kopieren/anpassen; Alt-Varianten.
V: Neuer Master übernimmt alle Glyphen (Kopie) automatisch; „Fehlende Werte“-Prüfung über Master.

## multiple-masters-part-2
F: Roter Hinweis in Font-/Edit-Ansicht bei inkompatibel; Smart Filter „Master Compatible = No“; Shape Order (Formen in Reihenfolge ziehen); Show Master Compatibility (farbige Segmente, Verbindungslinien, gelb > 20°); Make Node First; Set Anchors alle Master; Open Corner/Reconnect Nodes; Enter = Ecke/Rund; Alt-Ziehen Punkt entlang Linie; Show All Instances in Vorschau.
R: Startpunkt-Fehler häufigste Ursache, oft von Hand; fehlende Punkte durch Tabben suchen; „Shapeshifter“/Knick-Finder nur per Skripte.
V: Kompatibilitäts-Reparatur: Startpunkt automatisch passend wählen, Formen-Reihenfolge automatisch zuordnen, fehlende Anker ergänzen, Knick-Prüfung (Glättungs-Verhältnisse über Master), Liste „gefährliche Glyphen“.

## multiple-masters-part-3
F: Exports: + › Add Instance / for Each Master; Kopieren/Einfügen, Alt-Ziehen; Style Name, Weight/Width Class, Achsen; Localized Style Names; Style Linking; Parameter Grid Spacing 0; Vorschau: Instanz-Popup inkl. Show All Instances, Invertieren, Spiegeln, Unschärfe; Export › Test Install.
R: Verteilung der Instanzen (Luc(as)/Pablo) per Skript; Namenslängen für Windows durch Testen.
V: Instanz-Verteilung per Knopf (linear/Luc(as)/Pablo/Impallari) mit Vorschau; Namens-Längen-Prüfung.

## creating-a-layered-color-font
F: Farb-Achse, Enforce Compatibility aus, ein Master je Farbebene, Parameter Master Color (+ Dark); Layers-Palette Augen-Symbole (sichtbar/sperren); Select All Layers tool (Umschalt+V); Update Metrics all masters; Link Metrics With First Master; Filter Extrude/Offset/Round/Hatch.
R: Formen zwischen Ebenen kopieren; Master Color je Master; Option-Varianten.
V: (später, Farb-Schriften)

## video-building-diacritics
F: Nur Video + Verweise auf Plug-ins (Akzent-Platzierung, Anker-Hilfen).
R: Wesentliche Hilfen nur als Plug-ins von Dritten.
V: Akzent-Prüfblatt (alle Basis+Mark-Kombinationen auf einen Blick) eingebaut.

## reusing-shapes-brushes
F: Glyphe _brush.name mit einem offenen Pfad, Anker start/end; Rechtsklick auf offenen Pfad › Add Brush; Breite/Position über Pfad-Attribute.
R: Pinsel nur aus genau einem Pfad; Name muss mit _brush. beginnen; Einstellungen versteckt im Kontextmenü.
V: Pinsel-Liste in der Seitenleiste, Vorschau, Pinsel aus Auswahl erzeugen.

## troubleshooting-a-font-that-does-not-export
F: Fehlermeldungen von makeotf, Temp-Ordner mit Zwischendateien; Parameter Use Extension Kerning, Disable Subroutines, Remove Features (mark/mkmk).
R: Kryptische Fehler, Nutzer muss Temp-Dateien suchen; Lösung oft Parameter-Raten.
V: "Vor Export prüfen" mit Klartext-Fehlern + Ein-Klick-Reparatur; Extension-Lookups automatisch (haben wir schon).

## localize-your-font-turkish
F: idotless/idotaccent, locl für TRK/AZE/CRT/KAZ/TAT, Problem i-Punkt bei fi-Ligatur (Ligatur in locl ausschalten).
R: Sprach-Feature-Code von Hand; Fallen bei Ligaturen.
V: Sprach-Vorlagen (Haken "Türkisch" → nötige Glyphen + locl automatisch), Warnung fi/i-Punkt.

## roll-your-own-glyph-data
F: Eigene GlyphData.xml überschreibt Standard (Name, Unicode, Kategorie, Komponenten); Neustart nötig.
R: XML von Hand, Neustart; Tool nur extern.
V: Glyph-Info pro Datei im Programm bearbeitbar, sofort wirksam.

## hinting-manual-truetype-hinting
F: TT-Instructor-Werkzeug (I): blau unverzerrt/rot gehintet, PPM-Wasserfall; Werkzeuge Snap A, Stem S, Shift F, Interpolate G, Diagonal D, Delta E, X = Richtung; Info-Box Zonen/Stems/Rundung; Rendering-Menü Grayscale/ClearType/DirectWrite, px-Feld; Parameter TTFZones, TTFStems, TTFBlueFuzz, TTMinimumDistance, gasp, Get Hints From Master; Zahnrad "Get PS Zones/Stems"; Kontext Autohint/Remove hints/Point Indexes/Preview 2×/4×.
R: Nur im Haupt-Master; manuell + auto nicht kombinierbar; Zonen/Stems gleiche Anzahl in allen Mastern; Autohint kann ungültig sein; Delta im VF ignoriert; Vorschau nicht exakt; Entfernen nur alles-oder-nichts; Test unter Windows braucht VM.
V: Wir laufen unter Windows: echte Systemdarstellung (DirectWrite/GDI) als Vorschau; Hints einzeln löschen; Prüfung Zonen-Kompatibilität mit Reparatur.

## hinting-truetype-autohinting
F: Export-Haken Autohint (ttfautohint, nur TTF); Parameter TTFAutohint options je Instanz (Dialog: Bereich, Skript, Limit, Fallback-Stamm, x-Höhe, Windows-Kompatibilität, Stem-Modus); gasp.
R: Schließt manuelle Hints aus; nicht für VF; Test braucht Windows; Referenzschrift nur über Text-Bearbeitung; Fallback-Stamm pro Instanz von Hand messen.
V: Fallback-Stamm automatisch aus Dimensions; Referenzschrift im Dialog; Vorschau direkt im Programm (Windows-Rendering). GPL: ttfautohint nur als externes Programm.

## scripting-glyphs-part-1
F: Macro Panel (Window, Strg+Alt+M), oben Code/unten Ausgabe, Run Strg+Enter, Clear Strg+K; Glyphs.fonts/Glyphs.font, glyphs[i]/["a"], Eigenschaften name/category/unicode.
R: Ausgabe nur Text; Clear von Hand; keine Fehlerhilfe für Anfänger.
V: Ausgabe als Tabelle/kopierbar, klare Fehlerzeile, Autovervollständigung; Kürzel-Konflikt Strg+K (Befehlssuche) beachten.

## creating-a-microsoft-color-font
F: Color Palettes Parameter (Font Info › Font), Paletten+Farbfelder; Layers-Palette + dupliziert Master-Ebene, Rechtsklick › Color Palette; Farbkreis je Ebene, * = Nutzerfarbe; Master = Schwarzweiß-Ersatz; Vorschau farbig wenn Farbebene gewählt; Instanz-Parameter Color Palette for CPAL, Export COLR Table.
R: Jede Farbebene von Hand; Reihenfolge = Erstellreihenfolge; Ersatz muss größte Ausdehnung haben (sonst Chrome-Beschnitt); Palette je Instanz per Zahl; Umwandlung nur über Skripte.
V: Ebenen per Ziehen ordnen, "Alle fehlenden Farbebenen anlegen" eingebaut, Warnung Beschnitt, Palettenwahl per Klick.

## scripting-glyphs-part-2
F: font.selectedLayers, layer.parent/.paths/.nodes, node.x editierbar, help() auf Objekten.
R: Kein Font offen → Fehler; Ausgabe GSLayer <0x…> unlesbar; kein Undo-Hinweis, "auf Kopie arbeiten".
V: Lesbare Objekt-Ausgabe, Skript-Läufe als ein Undo-Schritt, freundliche Meldung "keine Schrift offen".

## scripting-glyphs-part-3
F: .py in Scripts-Ordner → Script-Menü; #MenuTitle:, __doc__ als Tooltip; Alt im Script-Menü = Reload Scripts; Strg+Alt+R letztes Skript wiederholen.
R: Ordner im versteckten Library-Pfad; neues Skript erst nach Reload sichtbar; externer Editor nötig; Skripte nur auf gewählten Ebenen.
V: Eingebauter Editor, Skripte sofort sichtbar (Ordner beobachten), "Open Scripts Folder" direkt, Option "alle Master".

## scripting-glyphs-part-4
F: layer.anchors/components/bounds, applyTransform(Matrix), Doku docu.glyphsapp.com.
R: Drehen um Mitte = 3 Schritte; Matrix von Hand, Grad→Radiant; Fehler nur mit Zeilennummer.
V: Hilfsfunktionen rotate/scale/skew(origin='center'), eingebaute API-Hilfe, Vorschau vor Anwenden.

## creating-an-svg-color-font
F: Ebenentyp svg/Color per Rechtsklick; SVG-Dateien auf svg-Ebene ziehen (relativer Pfad); Show Info › Attributes für Füllung/Kontur; Parameter Color Layers to SVG, Color Palette for SVG, Export SVG Table, SBIX to SVG, Export COLR/sbix Table.
R: SVG-Ebene erbt Breite vom Master; Animation nicht sichtbar; Verläufe/Schatten teils unsupported; jede Umwandlung eigene Parameter; Abschalten anderer Tabellen von Hand.
V: Export-Ziel "Farbschrift: COLR/SVG/sbix/alle" als Auswahl statt 6 Parameter; Kompatibilitäts-Hinweis je Funktion.

## creating-an-apple-color-font
F: iColor-Ebenen (Rechtsklick), Name "iColor 128" = Auflösung; PNG hineinziehen; Breite im Master; Export sbix/SVG-Umschalter.
R: Bildgrößen extern erstellen; Position über unsichtbare Hilfspfade (Chrome-Beschnitt); Größe über Namen; Breite von Hand rechnen; hheaAscender anheben; Stapel-Import braucht strikte Namen.
V: Ein Bild hineinziehen → alle Größen automatisch, Breite aus Seitenverhältnis, Beschnitt-Warnung + Auto-Fix.

## plugins (Entwickler)
F: Typen File format, Filter (mit/ohne Dialog), General, Palette, Reporter, Select Tool; Bündel mit mehreren Plugins.
R: Vorlagen mit ____-Platzhaltern umbenennen; Dialoge brauchen Xcode; Python-only.
V: Flyfont-API in JS (läuft im Browser + Windows), Plugin-Vorlage mit Assistent, Dialoge deklarativ (JSON) statt Xcode.

## extending-glyphs
F: Window › Plugin Manager (Module/Skripte/Plugins mit einem Klick); Script-Menü spiegelt Unterordner; Reload Scripts Strg+Alt+Umschalt+Y, Open Scripts Folder Strg+Umschalt+Y; Fehler im Macro Panel; Einstellungen › Addons (Python-Version, weitere Paketquellen); Debug-Modus.
R: Plugins brauchen Neustart; Python-Downloads können halb installiert hängen; abgestürzte Plugins bleiben in Quarantäne (nur Debug-Modus); manuelle Skripte ohne Updates; Fehler nur als rohe Meldungen.
V: Kein Neustart, Erweiterungen isoliert (Absturz reißt nichts mit), Fehler im Klartext + "deaktivieren/neu laden"-Knopf.

## testing-your-fonts-in-adobe-apps
F: Export-Ziel (Export Destination + Path) wird gemerkt, danach Strg+E, Enter.
R: Adobe-Fonts-Ordner von Hand anlegen + Rechte; Neustart; Cache-Konflikte; Temp-Ordner kann Export stören.
V: Unter Windows: Export-Ziel "Adobe Fonts" vorschlagen (C:\Program Files\Common Files\Adobe\Fonts), Ordner prüfen; Versionsnummer im Familiennamen gegen Cache.

## localize-your-font-polish-kreska
F: Add Glyphs (Strg+Umschalt+G) mit Namen; Kopieren/Einfügen ergibt .001 → umbenennen .loclPLK; Features › Update erzeugt locl + languagesystem automatisch.
R: Alle 10 Glyphen von Hand tippen; Namensfehler brechen alles still.
V: "Sprachvariante anlegen…" (Polnisch → Kreska-Set mit Komponenten), Namensprüfung mit Warnung.

## localize-your-font-catalan-punt-volat
F: Features › Update erzeugt locl für .loclCAT; Compile-Knopf prüft Code; Add Glyphs mit Rezepten (L+periodcentered.loclCAT.case=Ldot); automatische Rangfolge Spacing → Ligatur → Ldot; mekkablue Build Ldot.
R: Drei Lösungswege mit je eigenen Nachteilen; sprachunabhängig nur durch Code-Kopieren nach calt; smcp/c2sc von Hand.
V: Sprach-Assistent mit Wahl der Lösung + Vorschau "COL·LEGI", erzeugt Glyphen und Code.

## alternating-glyph-shapes (Glyphs 2, Bracket)
F: Layers › Copy, Umbenennen "Light [100]"/"Bold ]140]"; View › Show Master Compatibility (Strg+Alt+Umschalt+N) je Satz getrennt.
R: Syntax exakt tippen; Schwelle von Hand; Übersicht zeigt falschen Master; nur eine Achse.
V: (Glyphs 3: switching-shapes, schon notiert) Schwellenwert per Regler mit Live-Vorschau.

## creating-a-devanagari-font
F: Seitenleiste Languages › Devanagari mit Unterkategorien (Rechtsklick zeigt Glyphen); -deva-Namen → automatischer Code; Master-Parameter shoulderHeight; Set Anchors (Strg+U) auf Schulterhöhe; Anker scheinen durch Komponenten; Add Component (Strg+Umschalt+C); automatische Halbformen/Konjunkte; Rechtsklick "Show all glyphs using this glyph as component"; Add Anchor im Kontextmenü.
R: Viele Kombinationen manuell testen; Namen müssen exakt sein; Überschreiben von Ankern je Glyphe; Strg+U Glyphe für Glyphe.
V: Kombinations-Prüfblatt automatisch, Set Anchors für Auswahl, Namens-Prüfung.


## creating-a-hangeul-font
F: Languages › Korean (Jamo, Choseong/Jungseong/Jongseong, Codepages Adobe-KR/KS X 1001); -ko-Namen; Metrik-Box mit Geviert + Mittellinien; Master-Parameter CJK Grid; Glyph › Create Composite (Strg+Alt+C) baut Silben aus Jamo; Window › Glyph Info zeigt Zusammensetzung; Duplicate Glyph für Varianten; Komponente im Info-Feld tauschen, Doppelklick öffnet Original.
R: 2.780 Silben über Rechtsklick-Listen; Zusammensetzung nur per XML änderbar; Jamo-Varianten pro Silbe von Hand tauschen (5–20 je Jamo); Regel-Engine "coming soon".
V: Regelbuch für Varianten (Plan Stufe 2), Zusammensetzung in Glyph Info direkt bearbeitbar.

## creating-an-sf-symbol
F: File › Import › Symbol Template; Layers-Palette mit Brace-Ebenen + Re-Interpolate im Kontextmenü; Paths › Correct Path Direction for All Masters (Strg+Alt+Umschalt+R); Filter › Shape Order; View › Show Master Compatibility (Strg+Alt+Umschalt+N); Filter Offset Path/Round Corners/Rounded Font; Font Info Grid Spacing + Subdivision.
R: Externe App + Plugin für Hin/Rück; Knoten-Inkompatibilität per Tab einzeln suchen; Brace-Ebenen-Namen mit Koordinaten tippen; Prüfung ob Brace nötig = viele Schritte.
V: "Zwischenebene hier einfügen" per Klick auf Achsen-Regler, Vergleich interpoliert vs. gezeichnet als Überlagerung, Inkompatibilitäten mit Pfeilen + Auto-Fix.

## arabic
F: New from Glyph Sets › Arabic (Basic Shapes …); lesbare Namen alef-ar + .init/.medi/.fina (Produktionsnamen beim Export); Set Anchors (Strg+U); Metrik-Schlüssel =| spiegelt Seiten; Font Info › Masters › Metrics Verbindungslinie; Segment-Komponenten an Strichenden per Kontextmenü; Mark Cloud (Einstellung); Create Composite (Strg+Alt+C) mit Rezepten, auch Stapel; Features › Update erzeugt Positionsformen; RTL-Schalter unten rechts im Edit-Fenster.
R: Jede Positionsform von Hand; exit/entry-Anker an jeder init/medi von Hand; Mark Cloud versteckt; Positionsformen nur im RTL-Modus sichtbar; Verbindungsfehler nur per Fremd-Skript gemeldet.
V: Entry/Exit-Anker automatisch an Verbindungshöhe, Verbindungsprüfung mit Fix, Positionsform direkt anklickbar in RTL.

## additional-masters-the-brace-trick (Glyphs 2)
F: Layers › Copy, Name "Intermediate {90, 100}"; Zahnrad › Re-Interpolate; Deaktivieren durch Klammer weg/"off"; Preview "Show all instances".
R: Syntax exakt; Re-Interpolate überschreibt ohne Warnung; Position im Design-Raum von Hand.
V: Re-Interpolate mit Undo + Warnung; Ebene ein/aus-Schalter statt Umbenennen.

## small-cap-figures
F: Ziffern kopieren, auf Kapitälchen-Höhe skalieren, .sc; Features › Update → smcp/c2sc; Suffix-Reihenfolge = Feature-Reihenfolge (zero.sc.zero); .tf.sc/.tosf.sc.
R: Alles von Hand; Umordnen Features = Umbenennen; Update vergessen.
V: "Kapitälchen-Ziffern erzeugen" (Skalieren mit Stammausgleich, Plan Stufe 2); Features automatisch aktuell (Auto-Update-Häkchen).

## alternating-glyph-shapes-with-multiple-axes (Glyphs 2)
F: Alternativ-Glyphen nicht exportieren; Instanz-Parameter Rename Glyphs (alt=ziel je Zeile); Parameter in mehrere Instanzen kopieren.
R: Pro Instanz kopieren; exakte Namen.
V: Glyphs 3 Switching Shapes (notiert); Parameter für mehrere Instanzen zugleich setzen.

## system-services
F: macOS-Dienste Make Nice/Production Glyph Names, Unicodes↔Glyph Names, auf Textauswahl in jeder App.
R: Nur macOS, Neustart, von Hand aktivieren.
V: In Flyfont: Text-Umwandler-Fenster (Namen/Unicodes/Produktionsnamen) + Windows-Kontextmenü später.

## localize-your-font-romanian-and-moldovan
F: Set Anchors Strg+U / Reset Anchors Strg+Alt+U; Add Glyphs Scommaaccent; Add Component (Strg+Umschalt+C); Features › Update → locl ROM/MOL; Create Composite (Strg+Alt+C) baut Großbuchstaben neu.
R: commaaccentcomb von Hand, Komma oft zu groß; S-Anker optisch nachjustieren; Tcedilla-Dilemma; .case von Hand; Update vergessen.
V: Sprach-Assistent (Rumänisch) mit Warnung Cedilla/Komma, Akzent-Prüfblatt.

## localize-your-font-accented-dutch-ij
F: Add Glyphs Jacute/jacute/jacute.sc; Generate Feature Automatically → locl (iacute j → jacute bei NLD), ccmp (i/j → dotless unter Akzent), languagesystem.
R: jdotless/acutecomb vorher anlegen; Update von Hand; nur bei Sprache Niederländisch.
V: Assistent legt Voraussetzungen mit an; Features automatisch aktuell.

## localize-your-font-spanish-inverted-marks
F: Add Glyphs mit "exclam=exclamdown" (Komponente); Transformations-Spiegeln auf Komponenten; Ausrichtung automatisch; .case/.c2sc.
R: Unter Unterlänge: zerlegen/stauchen von Hand; 4 Glyphen nötig.
V: Rezept "gedreht" eingebaut (Rotation 180° der Komponente), Warnung bei Unterlängen-Überschreitung.

## video-drawing-paths
F: Nur Video; Verweise auf Path Problem Checker, Show Angled Handles, Red Arrow (Edit › Select Glyphs with Outline Errors).
R: Pfad-Prüfung nur über Plugins.
V: Eingebaut: Pfadfehler-Markierung (Rote Pfeile: fehlende Extrempunkte, schräge Griffe, doppelte Punkte, offene Pfade) + "Select Glyphs with Outline Errors".

## localize-your-plug-in
F: Glyphs.localize({de:…}), .strings je Sprache, 13 UI-Sprachen.
R: macOS/Xcode-only, IDs fehleranfällig, Neustart.
V: Flyfont-Oberfläche später Deutsch per Sprachdatei (JSON), Plugin-Texte gleich mitübersetzbar.
