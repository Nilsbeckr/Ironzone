# IRONZONE

Taktischer Ego-Shooter mit realistischer Grafik (PBR-Materialien, Foto-Texturen, physikalischer Himmel), großen Bot-Gefechten und **realistischer Physik**.
Läuft im Browser (Three.js / WebGL), gestartet wird über ein kleines Python-Skript.

## Starten

**In PyCharm:** `start.py` öffnen → Rechtsklick → *Run 'start'*. Der Browser öffnet sich automatisch.

**Im Terminal:**

```bash
cd Stahlregen
python3 start.py
```

Dann im Browser `http://127.0.0.1:8765/index.html` öffnen (passiert automatisch).
Beim ersten Start wird Three.js aus dem Internet (CDN) geladen.
Am besten in Chrome, Edge oder Firefox spielen – dort funktioniert das Maus-Einfangen (Pointer-Lock).

## Steuerung

| Taste | Aktion |
|---|---|
| WASD | Bewegen |
| Maus | Zielen |
| Linke Maustaste | Feuern |
| T | Zielen an/aus (praktisch fürs Touchpad) |
| Rechte Maustaste | Zielen, solange gedrückt (Shift dabei = Atem anhalten beim Zielfernrohr) |
| Feuern im Gehen | Die Waffe bleibt in der Hüfte; gezielt wird nur mit der Zieltaste |
| Shift | Sprinten |
| Leertaste | Springen / Aufstehen |
| C / X | Ducken / Hinlegen |
| Q / E | Nach links / rechts lehnen |
| R | Nachladen |
| Z | Zeitlupe an/aus (25 %, nicht im Pausenmenü) |
| B | Feuermodus (Auto / Einzel) |
| G / H | Handgranate / Rauchgranate |
| F | Waffe vom Boden aufheben / Kiste öffnen (Battle Royale) |
| V | Verbandskasten anlegen (Battle Royale) |
| 1 / 2 / Mausrad | Waffe wechseln |
| I | Inventar (Waffen mit Bild und Kennwerten) |
| Tab | Punktestand |
| Esc | Pausenmenü (Weiterspielen, Einstellungen, Steuerung, Neu starten, Zum Hauptmenü) |

**Tasten frei belegen:** Einstellungen → Steuerung. Jede Aktion hat zwei Plätze; anklicken, dann die neue Taste oder Maustaste drücken (auch Maustaste 4/5), Esc bricht ab. Ist die Taste schon vergeben, tauschen die beiden Aktionen. „Grundbelegung“ setzt alles zurück. Die Belegung wird gespeichert, Hinweise im Spiel (z. B. „F – Aufheben“) zeigen die eigene Taste (`core/input.js`).

## Spielmodi

- **Eroberung** – 5 Punkte pro Karte einnehmen. Jeder Tod kostet ein Ticket, wer mehr Punkte hält, lässt die Tickets des Gegners zusätzlich schrumpfen. Einsetzen an der Basis oder an eigenen Punkten. **Auf eigenen Flaggenpunkten füllt sich die Munition** nach und nach auf (alle 12 s auch eine Granate); Bots mit wenig Munition laufen dafür eigene Punkte an.
- **Team-Deathmatch** – Abschusslimit oder 15 Minuten.
- **Battle Royale** – nur auf der eigens gebauten **Insel Sturmhaken**. Jeder gegen jeden, **keine Teams** (jeder Spieler trägt ein eigenes Tarnmuster, keine Armbinden, keine Teamfarben im Killfeed). Kein Flugzeug: Man wählt auf der Inselkarte (mit Ortsnamen) den Punkt, an dem man **aufwacht** – nur mit einer Pistole und einem Magazin; Klicks ins Wasser rasten am Ufer ein. **Waffen liegen in Munitionskisten** (in Häusern und an den Orten der Insel, öffnen mit **F**), dazu Verbandskästen (**V**, +45 Leben in 3 s), Schutzwesten und Granaten. Eine **Zone** zieht sich in sechs Phasen zusammen (auf der Insel mit längeren Phasen), außerhalb gibt es steigenden Schaden. **Bis zu 100 Spieler** (Regler im Menü). In der Nähe deines Startpunkts wacht kein Gegner auf (70–130 m je nach Spielerzahl), und die ersten **10 Sekunden sind eine Schutzphase**: Niemand kann verletzt werden, niemand schießt. Bots reservieren Kisten (nicht alle laufen zur selben) und kämpfen in der Plünderphase nur auf kurze Distanz. **Oben rechts steht nur die Zahl der übrigen Spieler** – wo sie sind, zeigt niemand an (Gegner erscheinen in keinem Modus auf der Minikarte). Bots wachen verteilt an Land auf, plündern, ziehen zu Orten im nächsten Kreis und halten dort Stellung; sie kennen keine Positionen, sondern reagieren nur auf das, was sie sehen und hören (Schüsse), Wald verdeckt sie; wer nur eine Pistole hat, weicht Gewehrschützen aus. Kein Wiedereinstieg – am Ende steht die Platzierung.
- **Schießstand** – Stahlziele auf 25–500 m, Durchschuss-Station (Holz, Blech, Beton, Erde), sichtbare Flugbahnen und Messwerte für jeden Schuss.

### Gegner (Bots)

Die Bots spielen mit denselben Regeln wie du: gleicher Körper, gleiche Waffen, echte Ballistik, Rückstoß, Sichtlinien. Sie sehen nicht durch Wände und kennen deine Position nur, wenn sie dich sehen, hören oder von dir beschossen werden. Wie das im Einzelnen funktioniert, steht im Kapitel **[So funktioniert die Gegner-KI](#so-funktioniert-die-gegner-ki)**.

## So funktioniert die Gegner-KI

Jeder Bot ist ein `Bot` (`src/ai/bot.js`), der einen `Soldier` steuert – dieselbe Klasse, die auch der Spieler benutzt. Die KI drückt sozusagen nur die Tasten: Sie bewegt den Körper, dreht den Kopf, wählt die Haltung und zieht den Abzug. Treffer, Rückstoß, Flugbahn und Verletzungen rechnet das Spiel für Bots genauso wie für dich.

```
          alle 0,2–0,32 s                       jedes Bild
 ┌───────────────┐   ┌───────────────┐   ┌──────────────────────────────┐
 │ Wahrnehmung   │ → │ Entscheidung  │ → │ Handeln                      │
 │ perceive()    │   │ decide()      │   │ update(): laufen, drehen,    │
 │ Wen sehe ich? │   │ Was tue ich?  │   │ zielen, schießen, stechen    │
 └───────────────┘   └───────────────┘   └──────────────────────────────┘
          ↑                   ↑
   Lernen (learn.js)    Spielmodus (match.js: Ziele, Punkte, Zone)
```

Das Denken läuft nicht in jedem Bild, sondern alle 0,2–0,32 s und für jeden Bot zu einem leicht anderen Zeitpunkt. Das spart Rechenzeit und wirkt menschlicher: Niemand reagiert in derselben Hundertstelsekunde.

### 1. Wahrnehmung – wen sieht der Bot?

Für jeden Gegner innerhalb der Sichtweite der Karte wird geprüft:

1. **Blickfeld:** Gegner hinter dem Bot (außerhalb von etwa ±78°) werden nicht bemerkt. Ausnahmen: näher als 7 m, gerade schießend (hörbar bis 90 m, mit Schalldämpfer nur 35 m) oder der Gegner, der ihn zuletzt angegriffen hat.
2. **Sichtlinie:** Strahlen vom Auge des Bots zu Kopf und Brustmitte des Gegners gegen die Kartengeometrie. Rauch blockiert die Sicht. Dichter Wald verkürzt die Sichtweite (am Standort des Gegners stärker als am eigenen).
3. **Entdecken ist Wahrscheinlichkeit, kein Schalter.** Pro Denkschritt würfelt der Bot, ob er einen sichtbaren Gegner auch *bemerkt*:

   | Einfluss | Faktor |
   |---|---|
   | Grundwert der Schwierigkeit (`spot`) | 0,7 – 1,5 |
   | Entfernung | sinkt linear bis auf 12 % am Rand der Sichtweite |
   | liegend / kniend | × 0,35 / × 0,7 |
   | schießt gerade | × 2,5 |
   | bewegt sich (> 1 m/s) | × 1,4 |
   | seitlich im Blickfeld | × 0,5 |
   | im Bewuchs | bis × 0,45 |
   | an einer Stelle, von der du schon oft geschossen hast (Lernen) | bis × 1,4 |

4. **Zielwahl:** der nächste bemerkte Gegner. Das bisherige Ziel und der letzte Angreifer werden bevorzugt, damit der Bot nicht ständig umschwenkt.
5. **Gedächtnis:** Die letzte bekannte Position wird gespeichert. Verschwindet das Ziel kurz hinter einem Baum, bleibt der Bot 1 s im Gefecht, statt neu zu reagieren. Nach 7 s ohne Sicht wird das Ziel vergessen. Kugeln, die knapp vorbeizischen, verraten die Richtung des Schützen.

### 2. Entscheidung – was tut der Bot?

Die KI ist ein kleiner Zustandsautomat mit vier Zuständen:

| Zustand | Wann | Was der Bot tut |
|---|---|---|
| `objective` | kein Gegner in Sicht | Er erfüllt den Spielmodus: Eroberungspunkte einnehmen und halten, Gegner suchen (Team-Deathmatch), im Battle Royale in die Zone laufen, Kisten plündern, Stellungen halten. Das Ziel vergibt `Match.assignGoal()`. |
| `combat` | Gegner sichtbar und in Kampfentfernung | Er sucht Deckung, wählt die Haltung, weicht seitlich aus, wirft Granaten und schießt. |
| `hunt` | Gegner vor weniger als 7 s verloren, näher als 70 m | Er läuft zur letzten bekannten Position und wirft gelegentlich eine Granate dorthin. |
| `melee` | nur ein Messer in der Hand | Er läuft im Zickzack direkt an, bremst vor dem Gegner ab und sticht aus 1,6 m zu. |

**Deckung** (`findCover`): Gesucht wird ein Hindernis von 0,75–1,75 m Höhe im Umkreis von 16 m. Der Platz dahinter (vom Gegner aus gesehen) muss begehbar sein. Mit einem Schussstrahl wird geprüft, ob er dort wirklich geschützt ist. Plätze, an denen schon ein Kamerad steht, sind unbeliebt. In Deckung wechselt der Bot zwischen Ducken und Auftauchen; unter Beschuss bleibt er länger unten.

**Haltung:** Mit Scharfschützengewehr oder MG legt er sich ab 45 m oft hin, ab 25 m kniet er häufig, unter starkem Beschuss duckt er sich.

**Ausweichen:** Im Gefecht läuft er seitlich. Meist weiter in dieselbe Richtung oder er bleibt kurz stehen, denn stehend trifft man besser. Selten kehrt er abrupt um. Mit der Schrotflinte drängt er auf kurze Distanz nach vorn.

**Unterdrückung:** Jede Kugel, die nah vorbeigeht oder trifft, erhöht den Wert `suppression` (0–1). Das verlängert die Reaktionszeit, vergrößert den Zielfehler, lässt ihn sich ducken und bremst das Sprinten.

**Waffen:** Nachladen in ruhigen Momenten. Bei leerem Gewehr die Seitenwaffe, ohne alles das Messer. Wer seine Waffe durch einen Armtreffer verliert, hebt die nächste herumliegende auf.

**Battle Royale:** Jeder kämpft für sich. 60 % der Bots sind zurückhaltend und kämpfen nur auf kurze Distanz oder gegen den, der sie angreift. In der Plünderphase (erste 100 s) gibt es nur Nahbegegnungen. Wer nur eine Pistole hat, weicht Gewehrschützen aus und sucht weiter nach Waffen.

### 3. Zielen und Schießen – wie ein Mensch, nicht wie ein Aimbot

Ein Bot zielt nie perfekt. Sein Fadenkreuz hat einen **Zielfehler**, der sich aus mehreren Teilen zusammensetzt:

1. **Reaktionszeit:** Nach dem Entdecken vergeht je nach Stufe 0,3–0,95 s (zufällig ±30 %, länger unter Beschuss), bevor er schießt.
2. **Anfangsfehler:** Beim ersten Anvisieren liegt er 20–60 mrad daneben, mehr auf große Entfernung und unter Beschuss.
3. **Einschwingen:** Beim Nachführen wird der Fehler mit der Rate `settle` kleiner – aber nie null.
4. **Bleibendes Zittern** (`sway`): Ein Mensch hält nie still. Es wächst, wenn der Bot läuft, steht statt kniet, ohne Visier schießt, beschossen wird oder einem schnellen Ziel folgt.
5. **Rückstoß:** Jeder Schuss reißt sein Ziel nach oben und etwas zur Seite; liegend halb so stark, kniend 80 %. Getroffene Bots zucken zusammen und verreißen.

**Ballistik:** Bots rechnen mit derselben Ballistik-Tabelle wie die Geschosse im Spiel: Flugzeit und Fallhöhe je Munition und Entfernung. Daraus ergibt sich der **Vorhalt** auf bewegte Ziele und das **Höherhalten** auf Distanz. Schwächere Stufen berücksichtigen davon nur einen Teil (`lead`, `drop`) und schießen deshalb auf große Entfernung öfter vorbei.

**Zielpunkt:** normalerweise die Brustmitte. Nur in wenigen Gefechten unter 60 m zielen sie bewusst auf den Kopf (leicht 0 %, normal 3 %, schwer 7 %, Elite 12 %). Kopftreffer sind sonst Zufall.

**Feuerrhythmus:** Automatikwaffen schießen Feuerstöße (nah bis 12 Schuss, mittel 3–7, weit 2–4) mit Pausen, die mit der Entfernung länger werden. Einzelfeuer hat einen Takt. Scharfschützen drücken erst ab, wenn der Fehler klein genug ist.

**Drehen:** Drehungen beschleunigen und laufen aus, statt auf das Ziel einzurasten. Die höchste Drehrate hängt von der Stufe ab.

### 4. Bewegung und Wegfindung

`src/ai/navgrid.js` legt beim Laden ein **Raster aus 1-m-Zellen** über die Karte. Eine Zelle ist begehbar, wenn dort fester Boden ist, der Hang nicht zu steil ist und kein Wasser steht. Zellen neben Hindernissen sind etwas teurer, so laufen Bots nicht an Wänden entlang. Wege werden mit **A\*** (mit Binärheap) gesucht und danach geglättet, damit der Bot nicht im Zickzack von Zelle zu Zelle läuft. Wird eine Wand oder Kiste zerstört, rechnet das Raster dort neu. Pro Bild sind höchstens 3 Wegsuchen erlaubt, damit 40 Bots auf einmal nicht ruckeln; wer warten muss, versucht es kurz danach erneut. Wer hängen bleibt, merkt das nach 1,5 s und plant neu. Kameraden halten etwas Abstand voneinander.

### 5. Schwierigkeitsstufen

Alle Werte stehen in `DIFF` in `src/ai/bot.js`:

| Stufe | Reaktion | Anfangsfehler | Einschwingen | Drehrate | Vorhalt | Fallkorrektur | Granaten | Entdecken | Zittern | Kopf |
|---|---|---|---|---|---|---|---|---|---|---|
| leicht | 0,95 s | 60 mrad | 1,0 /s | 3,0 rad/s | 40 % | 50 % | 4 % | 0,7 | 13 mrad | 0 % |
| normal | 0,60 s | 40 mrad | 1,5 /s | 4,5 rad/s | 65 % | 80 % | 10 % | 1,0 | 9 mrad | 3 % |
| schwer | 0,42 s | 28 mrad | 2,1 /s | 6,0 rad/s | 85 % | 95 % | 18 % | 1,25 | 6,5 mrad | 7 % |
| elite | 0,30 s | 20 mrad | 2,8 /s | 7,5 rad/s | 95 % | 100 % | 25 % | 1,5 | 4,8 mrad | 12 % |

### 6. So lernen die Bots

Das Lernen steckt in `src/ai/learn.js`. Es ist bewusst **kein neuronales Netz** und nichts, das über Runden hinweg stärker wird. Es ist ein kleines Gedächtnis, das alle Bots einer Runde gemeinsam haben und das mit jeder neuen Runde leer beginnt. Es beobachtet nur dich, den Spieler, und es hat zwei Teile:

**a) Stellungsgedächtnis – „von dort schießt er gern“**

- Die Karte ist dafür in Felder von 12 × 12 m eingeteilt. Trifft der Spieler einen Bot, bekommt das Feld, in dem der Spieler steht, Gewicht: **+1 für einen Abschuss, +0,35 für einen Treffer**, höchstens 4. Die gemerkte Position wandert dabei zu 30 % an die neue Stelle.
- Das Gewicht **verblasst mit einer Halbwertszeit von 2 Minuten**: Wer die Stellung wechselt, wird bald wieder überrascht.
- Höchstens 24 Stellungen werden gemerkt; die schwächste fällt heraus.
- **Wirkung:** Steht der Spieler an einer bekannten Stelle, bemerken ihn Bots dort bis zu 40 % eher. Bots ohne Ziel schauen alle 4–9 s mit 60 % Wahrscheinlichkeit für 1–2 s zu der bekanntesten Stellung in 6–70 m Entfernung – so, wie ein Mensch zum Fenster blickt, aus dem vorhin geschossen wurde.

**b) Form – „er dominiert uns“**

- Ein Wert `form` zwischen −20 % und +12 % wirkt als Faktor auf **Reaktionszeit und Anfangsfehler** der Bots gegen den Spieler (`skillMul = 1 − form`).
- Jeder Abschuss durch den Spieler erhöht ihn: `form ← form + 0,008 · (1 − form / 0,12)`. Der Zuwachs wird also immer kleiner, und die Grenze von 12 % wird nie erreicht. Nach 10 Abschüssen ist etwa die Hälfte erreicht (`0,12 · (1 − 0,933¹⁰) ≈ 6 %`).
- Jedes Mal, wenn ein Bot den Spieler ausschaltet, sinkt er um 5 Prozentpunkte.
- Ohne neue Abschüsse **klingt er mit einer Halbwertszeit von 3 Minuten ab**.

**Warum so begrenzt?** Bots sollen schlagbar bleiben. Das Lernen soll sich lebendig anfühlen – die Gegner reagieren auf deinen Spielstil, campen lohnt sich nicht ewig – aber es macht sie nie stärker als ihre Schwierigkeitsstufe plus einen kleinen Zuschlag. Andere Bots werden nicht beobachtet: Bots gegen Bots kämpfen immer mit ihren reinen Stufenwerten.

### 7. Was Bots bewusst *nicht* können oder haben

- Kein Blick durch Wände, keine Kenntnis deiner Position ohne Sicht, Geräusch oder Beschuss.
- Keine perfekte Treffsicherheit: Der Zielfehler wird nie null.
- In der Standardausrüstung keine Raketenwerfer und kein Messer. Ein Messer bekommen sie nur, wenn im Menü für ihr Team keine Waffen ausgewählt sind, oder als letzte Waffe, wenn alles leergeschossen ist.
- Eigenbeschuss ist standardmäßig aus (im Menü einschaltbar). Bots prüfen allerdings nicht, ob ein Kamerad in der Schusslinie steht – mit Eigenbeschuss können sie also auch eigene Leute treffen.

## Karten

Hügeldorf · Waldfront · Hafen · Wüstenstadt (Eroberung, Team-Deathmatch) · **Insel Sturmhaken** (Battle Royale) · Schießstand

**Insel Sturmhaken** (800 × 800 m Gelände, Insel ca. 680 m): Küste mit Stränden, Kaps und Palmen, ein 50 m hoher Funkberg, Waldsee, große Wälder, Asphalt- und Schotterstraßen mit Strommasten und liegengebliebenen Autos. 14 Orte: **Neustadt** (Straßenraster, Markt mit Brunnen, Kirche mit Turm, Rathaus), **Kaserne** (Mauer mit drei Toren, Baracken, Fahrzeughalle, Wachtürme, Landeplatz), **Flugfeld** (Rollbahn mit Markierungen, Hangars, Kontrollturm, Tanks, Windsack), **Hafen** (Kaimauer, Piers, Fischerboot, Lagerhallen, Containerstapel, Portalkran), **Fabrik** (Halle, Schornstein, Silos), Altdorf, drei Bauernhöfe, Tankstelle, Sägewerk, Funkberg mit Sendemast, Burgruine, Leuchtturm sowie verstreute Hütten und Hochsitze. Gras wird auf der großen Karte nur in Spielernähe erzeugt, weit entfernte Kacheln im Dunst werden nicht gezeichnet.

## Die Physik

- **Außenballistik:** Jedes Geschoss wird einzeln simuliert (Runge-Kutta-Integration) mit Schwerkraft, Luftwiderstand nach der **G7-Widerstandskurve** abhängig von der Machzahl, echten ballistischen Koeffizienten und **Wind**. Beispiel 5,56 mm: 910 m/s an der Mündung, ~809 m/s und ~6,5 cm Abfall auf 100 m – wie in echt.
- **Schaden aus Energie:** Schaden hängt von der kinetischen Energie beim Auftreffen ab (½·m·v²) – auf Distanz verlieren Geschosse Energie und damit Wirkung. Trefferzonen: Kopf, Torso, Arme, Beine.
- **Durchschlag:** Jedes Material hat einen Energieverlust pro Zentimeter. Holzwände und Blechcontainer werden durchschlagen, Beton und Sandsäcke nicht. Die Wanddicke ergibt sich aus der echten Geometrie, das Geschoss wird beim Austritt leicht abgelenkt.
- **Querschläger:** Wahrscheinlichkeit aus Auftreffwinkel und **kritischem Winkel des Materials** (Erde ~9°, Beton ~18°, Stahl ~28°; Pistolen-/Rundkopfgeschosse und Posten prallen leichter ab). Von harten Flächen geht das Geschoss **flacher** ab, als es kam, aus Erde steigt es wieder auf; dabei Geschwindigkeitsverlust und Streuung in der Fläche. Danach **taumelt** es (vielfacher Luftwiderstand, schlechterer Durchschlag) und jault mit fallender Tonhöhe.
- **Geschosszerlegung:** Steile Treffer auf Stahl, Stein und Beton zerlegen das Geschoss in 2–5 **Splitter**, die flach über die Fläche spritzen und noch verletzen können.
- **Taumeln nach Durchschuss:** Nach dicken Zielen oder einem Körperdurchschuss taumelt das Geschoss und wird abgelenkt.
- **Wasser:** Flache Treffer prallen von der Wasseroberfläche ab, steile tauchen ein und werden nach kurzer Strecke gestoppt (Fontäne, Gischt).
- **Ragdolls mit Trefferreaktion:** Gefallene Soldaten werden zu Verlet-Ragdolls (21 Massepunkte). Wie sie fallen, hängt vom Treffer ab: **Kopf** – sofort schlaff, sackt in sich zusammen; **Rumpf** – Oberkörper hält kurz Spannung, die Knie geben nach, dann kippt der Körper; **Bein** – das getroffene Bein knickt weg, der Körper fällt zur Seite; **Arm** – Drehung; Granaten schleudern sie weg. Überlebte Treffer lassen den Oberkörper zucken.
- **Granaten:** Starrkörper-Kugel mit Abprallen, Reibung und Rollen. Splittergranaten verschießen ~70 echte Splitter-Projektile.
- **Rückstoß:** Aus Geschossimpuls und Waffenmasse berechnet (schwere MG = wenig Rückstoß, Pistole = viel). Für den Spieler ist der Hochschlag der Kamera um gut ein Viertel kleiner, der Stoß der Ego-Waffe um ein Sechstel; Bots behalten den alten Wert.
- **Schall:** Ferne Schüsse hört man mit Verzögerung (343 m/s) und dumpfer; Überschallgeschosse knallen beim Vorbeiflug.
- **Pendelziele:** Die Stahlscheiben am Schießstand schwingen durch den übertragenen Drehimpuls.

## Waffen und Inventar

Die Modelle sind realen Waffen nachgebaut – Maße aus den technischen Daten, Form im direkten Bildvergleich mit Referenzfotos angeglichen (im Spiel mit neutralen Namen):

| Im Spiel | Vorbild | Original-Maße |
|---|---|---|
| Sturmgewehr | M4A1 (Quad-Rail, Klappvisiere) | 838 mm, Lauf 368 mm, 5,56 mm |
| Sturmgewehr 39 | AKM | 880 mm, Lauf 415 mm, 7,62×39 mm |
| Bullpup-Gewehr | Steyr AUG A3 (Schiene statt Optik) | 790 mm, Lauf 508 mm, 5,56 mm |
| Maschinenpistole | HK MP5A3 | 550–680 mm, Lauf 225 mm, 9 mm |
| Maschinengewehr | M249 Para | 914 mm, Lauf 349 mm, 5,56 mm |
| Kampfgewehr | HK G3A3 | 1025 mm, Lauf 450 mm, 7,62×51 mm |
| Präzisionsgewehr | M110 SASS | 1029/1181 mm, Lauf 508 mm |
| Scharfschützengewehr | Accuracy International AWM | 1270 mm, Lauf 686 mm, .338 |
| Anti-Material-Gewehr | Barrett M82A1 | 1448 mm, Lauf 737 mm, 12,7×99 mm |
| Schrotflinte | Remington 870 | Lauf 18,5", 12/70 |
| Pistole | Glock 17 | 202 × 139 mm, Griffwinkel 22° |
| Revolver | S&W 686 (4") | ca. 241 mm, .357 Magnum |
| Modulgewehr 7,62 | eigener Entwurf (Kurzhub-Gaskolben, Aluminium-Obergehäuse) | Schienen rundum, Spannhebel vorn links, Klapp-Skelettschaft, 20 Schuss 7,62×51 mm |
| Schwere Pistole .50 | eigener Entwurf (Gasdrucklader, fester Laufblock) | 267 mm, Edelstahl, Schiene auf dem Lauf, Hahn, 7 Schuss .50 AE – ein Treffer in den Oberkörper ist tödlich (ab 900 J Restenergie, also nicht nach Durchschuss durch Deckung) |
| Reihenfeuerpistole | eigener Entwurf (Pistole mit Dauerfeuer) | Kompensator im Schlitten, Feuerwahlhebel, sandfarbener Rahmen, 33er-Magazin, 1100 Schuss/min |

Alle Waffen kommen **ohne Optik** – nur mit Kimme und Korn bzw. Klappvisieren, die sich beim Aufsetzen einer Optik umlegen. Beim Zielen zoomt die Ansicht auch über Kimme und Korn heran (Gewehre ca. 1,6–1,8-fach, Kurzwaffen etwas weniger).

**Aufsätze** (`combat/attachments.js`, Modelle in `combat/guns/attach.js`) werden in der **Waffenkammer** und im Einsatzbildschirm je Waffe ausgewählt und gespeichert. Was passt, folgt dem Vorbild: Picatinny-Schienen (M4, M110, AWM, M82, AUG A3, M249-Deckel), HK-Klauenmontage (G3, MP5), Seitenmontage (AK), Sattelschiene (870), Schlitten (Glock); der Revolver nimmt nichts auf.

| Platz | Aufsätze | Wirkung |
|---|---|---|
| Visier | Rotpunkt, Holo, Mikro-Rotpunkt, Kompaktoptik 4× (Winkel mit Fallmarken), Zielfernrohr 3,5–10× (Mil-Dot), 5–25× (Mil-Teilung), Pistolen-Rotpunkt | Zoom, Absehen maßstabsgetreu in Milliradiant |
| Mündung | Schalldämpfer, Mündungsbremse | Dämpfer: leiser, kein Mündungsfeuer, schwerer zu orten · Bremse: weniger Hochschlag |
| Unterlauf | Senkrechtgriff, Winkelgriff, Zweibein | weniger Rückstoß / schneller im Anschlag / im Liegen kaum Rückstoß |
| Seite | Laser-Licht-Modul (kompakt, ca. 17 × 21 × 70 mm) | präziser aus der Hüfte |

Jeder Aufsatz bringt sein Gewicht mit (Anschlagzeit, Bewegung, Rückstoß ändern sich). Bots tragen je Waffe eine von wenigen festen Ausstattungen, Scharfschützen fast immer ein Zielfernrohr; deren Modelle werden beim Laden gebaut, damit im Spiel nichts ruckelt.

- **Durchschauen** (`combat/guns/sights.js`, `actors/viewmodel.js`): Das Absehen von Rotpunkt, Holo, Mikro- und Pistolen-Rotpunkt liegt wie beim echten Reflexvisier optisch im Unendlichen. Es zeigt immer in Visierrichtung, ist nur durch das Fenster zu sehen und wandert beim Schwanken nicht mit dem Gehäuse. Aus der Hüfte verschwindet es. Die Punkte leuchten über das Bloom, das Holo hat einen 65-MOA-Ring mit Mittelpunkt. Die Gläser sind vergütet (klar in der Mitte, leicht farbig zum Rand, schwacher Reflex). Beim Zielen rückt das Auge je nach Optik passend dicht heran.
- **Zielfernrohr:** Das Okularbild entsteht jetzt im Nachbearbeitungs-Shader (`core/post.js`): Rohrrand mit Lichtkante, leichte Tonnenverzeichnung und Farbsaum zum Rand. Sitzt das Auge nicht genau hinter dem Okular (Schwanken, Rückstoß), wandert ein Schattenrand ins Bild. Schwanken und Schattenrand sind beim Blick durchs Zielfernrohr halb so stark wie aus Kimme und Korn. Bei niedrigster Qualitätsstufe bleibt die alte Maske.
- **Visiermodelle überarbeitet:** Holo mit offener Haube aus Front- und Heckrahmen, querliegendem Batteriefach, Tastenfeld, Justierschrauben und Rändelmutter. Röhren-Rotpunkt mit echter Wandstärke (man blickt hindurch), Turmsattel, Helligkeitsschalter, Batteriefach, Ringmontage und aufgeklappter Gummikappe. Mikro-Rotpunkt und Pistolen-Rotpunkt mit Rändeln, Rastmarken, Tasten, LED-Sender und Befestigungsschrauben. Kompaktoptik mit schmalem Lichtleiter in einer Rinne mit Haltern. Linsen der Vergrößerungsoptiken sind gewölbt und mehrschichtvergütet (grün-violetter Schimmer).
- **Laser-Licht-Modul:** Klemmplatte, angefastes Gehäuse mit Kühlrippen, Lampenkopf mit Rändelring, Hohlspiegel, LED und Schutzglas, zwei Laseröffnungen (rot und IR) mit Schutzlippe, Justierschrauben für Höhe und Seite, Wahlschalter, Wipptaster, Kabelanschluss und gelber Warnaufkleber.
- **Klappvisiere (Kimme und Korn):** Hinten mit Schutzohren, erhabener Lochscheibe (Ghost-Ring), Rillen und Erleichterungsfenster; vorn mit Schutzohren, Rasttrommel und schlankem Kornpfosten.
- **Aufsatzmodelle:** Die Zweibeine von Aufsatz und 12,7-mm-Gewehr klappen nach vorn, mit Rastringen und Gummifüßen; das MG-Zweibein klappt wie beim Vorbild nach hinten. Der Winkelgriff sitzt so, dass die Hand ihn am Handschutz greift. Zielfernrohre haben einen Klemmring am Objektiv und eine aufgeklappte Schutzkappe.
**Ausrüstung:** 2 Handgranaten, 1 Rauchgranate

- **Glatte, detaillierte Modelle:** Große Teile (Gehäuse, Schäfte, Griffe, Handschutz, Magazine) sind **Lofts** mit echten Querschnitten – gerundete Kanten, Verjüngungen, waagerecht geschnittene Griffe, gebogene Magazine mit Sicken. Dazu Details wie Schrauben, Stifte, Nieten- und Schweißpunktreihen, Rändel an Türmen und Kappen, Lüftungs-Langlöcher, Bedienelemente (Schließhilfe, Magazinhalter mit Schutzwulst, Verschlussfang, T-Spannhebel, Sicherungsmarkierungen), sichtbarer Verschluss im Auswurffenster (läuft beim Schuss zurück), kannelierte Revolvertrommel, Glock-Schlitten mit Fase, AUG mit undurchsichtigem Rauchglas-Magazin.
- **Keine durchsichtigen Stellen mehr:** Drehteile (Mündungsfeuerdämpfer, Schalldämpfer, Zielfernrohre) werden automatisch richtig herum orientiert, Profilkanten nur noch nach außen gerundet; `tools/vergleich.js` enthält `flipCheck()`, das alle Waffen auf umgedrehte Flächen prüft. **Geschlossene Modelle:** Offene Drehteile bekommen automatisch Deckel (`kit.js`); `tools/geschlossen.js` rendert jede Waffe und jeden Aufsatz aus 26 Richtungen einmal einseitig und einmal doppelseitig und meldet jede durchsichtige Stelle mit Datei und Zeile. Gefunden und geschlossen: Mikro-Rotpunkt, Kompaktoptik, Schalldämpfer, Mündungsbremsen, Abzugsbügel des 12,7-mm-Gewehrs. Die festen Teile jeder Waffe werden pro Material zusammengefasst (wenige Draw-Calls).
- **Modelle nach Fotos vermessen:** Alle 12 Waffen wurden aus freien Fotos/Silhouetten (Wikimedia Commons) vermessen – Umriss je 2,5 mm Länge relativ zur Laufachse, schräg fotografierte Waffen automatisch waagerecht gedreht, Schlagschatten herausgefiltert – und danach in Weltmaßen gebaut (gerundete Kanten, Holzmaserung, Bakelit, Brünierung, Polymer). Das Werkzeug liegt in `tools/vergleich.js` (Foto mit Messkontur, Modell mit Fotokontur, Studioansicht).
- **Visiere im Spiel geprüft:** Kimme und Korn liegen exakt auf der Visierlinie – U-Kimme mit Korn und Schutzohren (AK), Trommel-Diopter mit Ringkorn (G3, MP5), Perlkorn (870), Punkt-in-U mit weißer Umrandung (Glock), rote Rampe (Revolver), Rotpunkt mit Kimme/Korn im unteren Drittel (M4), Holosight (M249).
- **Waffenbilder:** Werden beim Start aus den detaillierten 3D-Modellen gerendert, ausgerüstete Waffen bei Bedarf mit ihren Aufsätzen.
- **Gebackene Umgebungsverdeckung** (`combat/guns/bake.js`): Für jedes Modell wird einmal auf der Grafikkarte aus 72 Richtungen berechnet, wie verdeckt jeder Eckpunkt ist. Fugen, Ritzen und Innenecken werden dunkler und sammeln Schmutz; gebogene Teile werden mit eckerhaltender Glättung (Chaikin) rund statt facettiert.
- **Soldaten in der 3. Person:** In der Nähe (unter 9 m) tragen sie das volle Detailmodell mit Aufsätzen, weiter weg eine geglättete grobe Stufe – beides als ein einziges Mesh mit Farbe, Rauheit und Metall je Eckpunkt.
- **Ausrüstungsmenü:** Primär- und Sekundärwaffe als Karten mit Bild und Kennwerten (Schaden, Reichweite, Feuerrate, Präzision, Handhabung, Kontrolle – berechnet aus den Ballistikdaten).
- **Inventarleiste** unten rechts im Spiel, **Inventar-Bildschirm** mit Taste **I**.

## Treffer und Verletzungen

- **Kopftreffer sind tödlich** (jedes Geschoss mit relevanter Energie).
- Rumpftreffer: Schaden aus der Auftreffenergie – 5,56 mm braucht 2–3 Treffer, 7,62 mm meist 2, .338 und 12,7 mm einen.
- **Armtreffer (nur Bots):** Die Waffe fällt aus der Hand (die letzte Waffe wird festgehalten), danach streut der Bot stärker.
- **Beintreffer (nur Bots):** Der Soldat stürzt als echte Ragdoll: Das getroffene Bein gibt nach, der Körper fällt je nach Laufrichtung und Wucht. Er bleibt 1–3 Sekunden liegen und kämpft sich aus genau dieser Lage über Knie und Halbkniestand wieder hoch (Wahrscheinlichkeit steigt mit der Energieabgabe). Am Boden kann er schießen, trifft aber schlechter; beim Fallen und Aufstehen nicht. Danach Humpeln, kein Sprinten. Du selbst verlierst nie die Waffe, stürzt und humpelst nicht – Schaden nimmst du aber ganz normal.
- **Zerreißen:** Eine Handgranate dicht am Körper (unter ca. 2,3 m) reißt Glieder ab; 12,7 mm trennt das getroffene Glied ab, .338 am Oberschenkel und sehr viele Treffer an derselben Stelle ebenfalls. Arme und Beine können brechen (das Gelenk verliert seinen Halt). Abgetrennte Teile behalten Kleidung und Wunden.
- Nur leichte Erholung (bis 65 %), schwere Treffer bleiben.
- Gefallene und verletzte Soldaten lassen ihre Waffe fallen – mit **F** aufheben. Bots ohne Hauptwaffe holen sich selbst eine.
- **Schaden nach Kaliber** (`actors/wounds.js`): Für jede Munition ist hinterlegt, wie viel Energie sie pro Zentimeter Gewebe abgibt (Wundprofile nach Fackler) und ab welcher Geschwindigkeit das Geschoss kippt oder sich zerlegt. Daraus folgen Einschuss, Ausschuss, Durchschuss mit Restenergie, Blutmenge und Wucht. 9 mm macht kleine Löcher, 5,56 mm aus der Nähe große Ausschüsse, aus der Ferne kleine. **Kopf in vier Stufen:** 1 Durchschuss (9 mm), 2 Knochenbruch (.357, 7,62×39), 3 aufgerissen (5,56 nah, 7,62×51, .338), 4 zerstört (12,7 mm). Der Helm bekommt eigene Löcher, löst sich und kullert davon.
- **Wunden am Körper:** Je nach Oberfläche verschieden: Stoff saugt sich mit einem dunklen, langsam wachsenden Fleck voll (ca. 30 s) und hat einen dunkleren Saugrand, Haut zeigt kleine Löcher mit kurzen Rinnsalen, Weste, Rucksack und Helm bekommen ausgefranste Löcher mit Fasern und kaum Fleck. Einschüsse sind klein, Spritzer gibt es nur am Ausschuss, große Ausschüsse am Körper sind echte Öffnungen. Blut färbt den Stoff dunkel statt rot ein. Sie sitzen schon am lebenden Soldaten, wandern beim Tod mit und entstehen auch beim Beschuss Liegender. In der Schutzphase und bei eigenen Leuten gibt es weder Schaden noch Blut.
- **Ragdolls** (`actors/ragdoll.js`): 21 Massepunkte mit echten Gelenkgrenzen (Knie und Ellbogen knicken nur in eine Richtung; Hals, Hüfte, Wirbelsäule und Knöchel begrenzt), Rucksack und Weste stoßen an den Boden, einknickende Beine bremsen den Fall. **Kopf:** alle Muskeln sofort schlaff, selten kurze Streckstarre. **Wirbelsäule:** Beine fallen sofort aus. **Rumpf:** Taumeln, Krümmen, Hand zur Wunde, dann geben die Knie nach; hohe Energie verkürzt das. Manchmal letzte Bewegungen. Ruhende Körper werden zu wenigen Objekten zusammengefasst.
- **Treffer an Lebenden:** Der Körper wird an der getroffenen Stelle weggestoßen (Schulter dreht, Rumpf zuckt und krümmt sich, Bein sackt ein), Bots kommen kurz aus dem Tritt.
- **Blut** (`combat/blood.js`): einzelne Tropfen mit Flugbahn – wo einer auftrifft, entsteht sein eigener Fleck (rund bei senkrechtem, länglich bei flachem Aufprall). Menge, Tempo und Feinheit folgen der Energie: Pistole tropft, ein schnelles Gewehr sprüht einen Nebelkegel aus dem Austritt. Zusammenhängendes Muster und Rinnsale an der Wand dahinter, pulsierende Blutungen, Lachen, die wachsen und sich Boden und Gefälle anpassen. Frisches Blut ist fast schwarzrot und glänzt, altes wird braun und matt; Bodenflecken sind runder, mit wenigen kurzen Ausläufern.

## Einschläge und Zerstörung

- **Trefferformen wie sichtbar** (`world/physics.js`): Geschosse prüfen bei Felsen, Baumstämmen, Sandsäcken, Autos und liegendem Holz die sichtbaren Dreiecke statt grober Hüllen; zum Laufen bleiben die einfachen Formen. Zäune halten Geschosse jetzt auf. Anteil der Testschüsse, die etwas Unsichtbares treffen: vorher bis 64 % (Felsen), jetzt 0 %, bei Sandsäcken 1–2 % (gemessen auf allen fünf Gefechtskarten mit `tools/trefferformen.js`).
- **Wände sind zerstörbar:** Haus- und Hofmauern bestehen aus Paneelen (ca. 1,2 × 1,45 m) mit Festigkeit je Material – Holz gibt unter Gewehrfeuer nach (~20 Treffer 5,56 mm), Lehm und Ziegel brauchen viele Treffer, Granaten oder das 12,7-mm-Gewehr (~6 Treffer), Beton hält fast alles aus. Zerstörte Paneele brechen mit Brocken, Brettern und Staubwolke heraus, das Paneel darüber stürzt nach, Bots finden neue Wege.
- **Einschlagseffekte je Material:** Erdfontäne mit Staubwolke, die abtreibt (Boden), Staubstoß mit Schwebstaub (Mauerwerk), Funkenregen mit Lichtblitz, der am Boden abprallt (Stahl), Splitter (Holz), Wasserfontäne; Abpraller hinterlassen Schleifspuren.
- **Einschläge überarbeitet:** Auf hartem Grund zerplatzt das Geschoss mit einem kurzen Aufblitz. Ein schneller, enger Staubstrahl schießt zwischen Flächennormale und Abprallrichtung heraus und bremst nach wenigen Dezimetern ab. Verputzte Wände stauben hell und zeigen den Ziegel unter der abgeplatzten Stelle; reine Ziegelwände stauben rot. Löcher und Abplatzungen haben neue, doppelt so feine Texturen: ausgefranster Kern, aufgeworfener Kraterrand, Abstreifring, feine Risse, kantig ausgebrochene Splitter.
- Herausgebrochene Trümmer bleiben liegen: Ziegel, Beton und Lehm verlieren kleine Brocken, Stein nur kleine Splitter.
- Bäume platzen an der Einschussstelle auf (helles Holz unter der Rinde), Blätter rieseln beim Durchschuss.
- Autos bekommen Löcher und Dellen; Front- und Heckscheibe (Verbundglas) bekommen Sprünge, die Seitenscheiben (Einscheiben-Sicherheitsglas) zerfallen in Krümel.
- Fässer laufen aus, aus Sandsäcken rieselt Sand.
- Fensterscheiben zerspringen. Holzkisten und Markttische zerbrechen nach genug Treffern oder einer Granate in Bretter (Bots passen ihre Wege an).

## Killcam, Sieg und Startbildschirm

- **Killcam:** Wenn du fällst, siehst du dich aus den Augen des Schützen – mit seiner Waffe und seinen Armen im Bild (beim Zielfernrohr durch die Optik), der Leuchtspur des tödlichen Schusses und eineinhalb Sekunden Zeitlupe. Unten stehen Name, Waffe, Trefferzone, Entfernung und seine Restgesundheit. Danach folgt der Einsatzbildschirm bzw. im Battle Royale die Auswertung. Du kannst sofort wieder einsetzen, ohne Wartezeit; die Bots warten weiterhin einige Sekunden.
- **Nach dem Sieg weiterspielen:** Gewinnst du (oder dein Team), erscheint ein Sieg-Banner und du kannst dich frei weiterbewegen; **Enter** öffnet die Auswertung, **Esc** das Menü.
- **Startbildschirm** (`ui/startmenu.js`): Titelbild, dann das Hauptmenü mit **Schnellstart** (letzte Auswahl), **Gefecht** (Modus, Karte, Gegner), **Waffenkammer** (Waffe auf dem Drehteller mit Kennwerten), Einstellungen und Steuerung. Maus oder Tastatur. Beim Laden erscheinen Kartenbild und Tipps. 3D wird im Menü nur in der Waffenkammer gerechnet.
- **Pausenmenü** (Esc): „Zum Hauptmenü“ braucht einen zweiten Klick zur Bestätigung. Weiter geht es per Klick, weil der Browser die Maus nur nach einem Klick wieder einfängt.

## Animationen

Alles prozedural (keine vorgefertigten Animationen): Federsystem für Rückstoß, Waffenträgheit und Landung; Verschluss/Schlitten bewegen sich bei jedem Schuss und bleiben bei leerem Magazin offen; sichtbare Hülsen.

- **Rückstoß in der Hand:** drei Anteile mit eigenen Federn. Ein harter, kurzer Stoß nach hinten und oben (klingt in etwa 60 ms ab), eine langsamere Körperbewegung, mit der Schulter oder Handgelenk den Schuss auffangen, und ein feines Nachzittern je Waffe. Die Waffe dreht dabei um Schulter (Gewehre) bzw. Handgelenk (Pistole, Revolver), nicht um ihre Mitte. Im Anschlag ist der Stoß kleiner.
- **Hülsen je Kaliber** (`combat/casings.js`): Drehkörper nach den echten Maßen mit Zündhütchen (mit Schlagbolzeneindruck), Rand, Auszieherrille, Schulter und Hals; innen hohl, an der Mündung angerußt. 5,56, 7,62×51, .338, 12,7, 9 mm und .357 (vernickelt, mit Rand) sind aus Messing, 7,62×39 aus lackiertem Stahl, die Schrotpatrone hat einen roten Kunststoffmantel auf Messingboden. Jede Waffe wirft in ihre Richtung und mit ihrer Wucht aus: das MG nach unten, das AK steil nach vorn rechts, die Pistole hoch nach rechts, der Repetierer schwach. Die Hülse taumelt um ihre Querachse, springt am Boden zwei-, dreimal auf, rollt quer zu ihrer Achse aus und bleibt 20 s liegen (bis zu 220, ein InstancedMesh je Kaliber). Bots werfen dieselben Hülsen aus ihrem Auswurffenster aus (bis 45 m Entfernung zur Kamera).
- **Mündungsfeuer** (`combat/muzzle.js`): Stern zur Kamera und gekreuzte Flammenkegel entlang der Laufachse, die man von der Seite voll und von hinten kaum sieht. Die Form hängt von der Mündung ab: Feuerdämpfer (schlank), Mündungsbremse (AK, 12,7 mm und Kompensator: kurze Flamme, Seitenstrahlen), Kurzwaffe (Feuerball), Schrotflinte (großer runder Feuerball), Schalldämpfer (nur Gas). Die Länge passt zur Waffe. Bots haben dasselbe Mündungsfeuer bis 160 m, weiter weg einen Lichtpunkt.
- **Rauch:** Pulvergas schießt nach vorn (bei der Bremse zur Seite), bremst ab und bleibt als hellgraue Wolke stehen. Nach langen Feuerstößen steigt ein dünner Rauchfaden vom heißen Lauf auf. Rauch- und Staubteilchen haben eine Wolkentextur aus Rauschen mit ausgefranstem Rand und werden von der Sonne seitlich beleuchtet (hell zur Sonne, dunkler auf der abgewandten Seite, Gegenlicht scheint durch).
Eigene Nachlade-Abläufe nach dem echten Handgriff: M4/M110 Magazin fallen lassen, neues festklopfen, bei leerer Waffe Daumen auf den Verschlussfang · AK altes Magazin mit dem neuen herausdrücken, neues vorn einhaken und einrocken, Spannhebel rechts unter der Waffe durch · G3/MP5 Spannhebel zurück und einrasten, Magazin wechseln, „HK-Slap“ · AUG Spannhebel links · M82 Spannhebel rechts · Glock Überhandgriff am Schlitten · Zuführdeckel und Gurtkasten (MG), Patrone für Patrone (Flinte), Trommel ausschwenken mit Schnelllader (Revolver), Kammerstengel (Scharfschützengewehr).
Dazu: Waffe wegstecken/ziehen, Granatwurf mit der Hand, Sprinthaltung, Waffe vor Wänden hochnehmen, Zweibein klappt im Liegen aus. Die Arme folgen der Waffe per Gelenk-Berechnung (IK).

**Hände mit Fingern** (`actors/hands.js`): Handschuhe mit drei Gliedern je Finger, Daumen, Mittelhand, Knöchel- und Fingerprotektoren und Wildleder-Handfläche. Die Finger schließen sich um das, was die Hand gerade hält: Pistolengriff (Zeigefinger am Abzug, krümmt sich beim Abziehen), Handschutz von unten (Daumen links, Finger rechts hoch), Senkrechtgriff, Magazin beim Wechsel, Kammerstängel, Granate. Bei Kurzwaffen umschließt die Stützhand die Schießhand; der Handballen sitzt tiefer, damit das Visier im Anschlag frei bleibt. Arme laufen per IK zum Handgelenk, mit Ärmelbündchen und Klettband (links mit Uhr). Dieselben Hände zeigt die Killcam. Kosten: etwa 25 Draw-Calls und 11 000 Dreiecke je Hand.

**Schritte in der Ego-Ansicht** (`actors/player.js`, `_gait`): Ein gemeinsamer Schritttakt steuert Geräusch, Kamera und Waffe. Der Blick sinkt bei jedem Auftritt ein und verlagert sich auf das Standbein, die Waffe folgt mit leichter Verzögerung, beim Sprint deutlich kräftiger. Im Anschlag ist das fast ganz gedämpft, Kimme und Korn bleiben zentriert.

**Haltung der Soldaten:** Beide Arme greifen die Waffe per Gelenk-Berechnung, im Stand bleiben die Füße stehen und setzen beim Drehen um, außer Gefecht wird die Waffe gesenkt und der Kopf schaut sich um.

**Laufen der Soldaten** (`actors/soldier.js`): Fußbahnen mit Stand- und Schwungphase für Gehen, Laufen und Sprint (der Standfuß bleibt am Boden stehen), Beine per Gelenk-Berechnung, Füße passen sich Hang und Stufen an; Becken federt und dreht, der Oberkörper lehnt sich in die Beschleunigung; seitwärts und rückwärts dreht die Hüfte mit. Im Hocken kniet ein Bein. Prüfwerkzeug: `tools/trefferstudio.js` (Bildreihen von Treffern und Laufzyklen).

## Sound

- **Schüsse nach Messdaten aufgebaut** (Routh & Maher, Montana State University, AES 2016; Maher, IEEE SAFE 2007): Der Mündungsknall ist ein einzelner Druckstoß (Friedlander-Welle: Anstieg in Mikrosekunden, Über- und Unterdruckphase), nur ca. 0,6–3 ms lang, Pistolen am kürzesten, Gewehre, Schrotflinte und Barrett (Mündungsbremse) länger. Er hat keine Tonhöhe. Dazu kommen Gasturbulenz-Rauschen, ein tiefes Rauschband um das gemessene Energiemaximum (5,56 mm um 250–360 Hz, große Kaliber tiefer, Pistolen höher), der Überschallknall (N-Welle) bei Gewehren, die Bodenreflexion nach rund 8 ms und ein kurzes Metallklacken des Verschlusses. Es gibt keine Sinustöne und kein Glockenklingeln. Jede der 12 Waffen hat ihr eigenes Profil in 4 Varianten. Das „Bumm" danach entsteht wie in echt erst durch die Umgebung.
- **Kein Hall auf Waffen:** Schüsse, Verschlussgeräusche und Hülsen klingen trocken (nur die Bodenreflexion wenige Millisekunden nach dem Knall). Raumhall je Karte gibt es nur noch für Granatexplosionen.
- **Entfernung:** Schalllaufzeit (343 m/s) und Luftdämpfung – ferne Schüsse kommen verzögert, leiser und dumpfer an.
- **Mechanik** (Rauschimpulse durch breite Resonanzen – klackt, klingelt nicht): Verschluss und Schlitten nach jedem eigenen Schuss, Repetieren und Pumpen im Takt der Animation, Nachladen in Etappen (Magazinhalter, Magazin raus/rein, Einrasten, Verschluss vor), Patronen einzeln in die Flinte, Revolvertrommel mit auswerfenden Hülsen, klingelnde Hülsen am Boden, Überschallknall vorbeifliegender Geschosse.

## Grafik

Das Spiel zielt auf ein möglichst fotorealistisches Bild statt Low-Poly-Optik:

- **Licht und Himmel** (`world/sky.js`): vier **Himmelsfotos von Poly Haven (CC0)** aus `assets/sky/` (Quellen: `assets/sky/QUELLEN.md`), passend zum Sonnenstand der Karte ausgerichtet, dazu ferne Bergketten mit Relief in Dunstschichten. Der Dunst wird mit der Entfernung dichter, nimmt mit der Höhe ab und hellt zur Sonne hin auf – ferne Geländeteile gehen nahtlos in den Horizont über. Aus dem Himmel entsteht das Umgebungslicht (IBL) für alle Materialien; die Sonne ist deutlich heller als der Himmel (harte Schatten wie an einem klaren Tag).
- **Materialien** (`world/surface.js`): alle Oberflächen sind physikalisch basiert (Farbe, Normal-Map, Rauheit, Metall). Putz, Ziegel, Holz, Lehm, Beton, Dachziegel, Wellblech, Fels, Gras, Erde, Sand, Rinde, Kies, Pflaster, Asphalt und Waldboden nutzen **Foto-Texturen von Poly Haven (CC0)** aus `assets/textures/` (Quellen: `assets/textures/QUELLEN.md`); Lack, Stahl und Sackleinen werden berechnet. Die Texturen werden in Weltkoordinaten projiziert (bei gedrehten Gebäuden im Gebäude-Koordinatensystem), die gemalte Grundfarbe der Karte tönt sie. Fehlt der Ordner, fällt das Spiel auf berechnete Oberflächen zurück.
- **Vegetation** (`world/flora.js`, `world/grass.js`): Fichten mit Astquirlen und hängenden Zweigen, Laubbäume mit Ästen und Blattwerk, Palmen, Büsche – jeweils aus texturierten Blattflächen mit Kronen-Schattierung, Durchlicht und Windbewegung, in zwei Detailstufen. Dichte Wiese aus Grasbüscheln mit Rispen und Blüten in Bodenfarbe.
- **Soldaten** (`actors/body.js`): runde Körper statt Quadern – Gliedmaßen, geformter Rumpf, Helm mit Tarnbezug, Plattenträger, Taschen, Rucksack, Stiefel; Tarnstoffe als organische Fleckenmuster mit Gewebe- und Faltenrelief (Team Blau blaugrau, Team Rot rotbraun, dazu eine farbige Armbinde). Ragdolls und abgetrennte Teile nutzen dieselben Formen.
- **Wasser**: spiegelt den Himmel, laufende Wellen, am Ufer flach und durchsichtig mit Schaumsaum, zur Tiefe dunkel.
- **Ego-Ansicht**: Waffe und Arme werden vom Himmel der Karte beleuchtet und sind im Schatten von Häusern, Bäumen und Hängen dunkler.
- **Waffenoberflächen** (`combat/guns/kit.js`, `gtex.js`): Holzteile tragen eine Foto-Holzmaserung mit Relief (Poly Haven, CC0). Metall und Kunststoff haben Gebrauchsspuren – fleckige Brünierung, Griff- und Ölspuren, feine Kratzer, an gefasten Kanten blankes Metall –, im Koordinatensystem der Waffe projiziert, sodass alle zwölf Modelle sie ohne eigene Texturkoordinaten bekommen. Die Formen der Modelle sind weiterhin berechnet und an Referenzfotos vermessen; alle extrudierten Teile (Gehäuse, Griffe, Abzugsbügel, Visierträger) haben gerundete statt nur angefaste Kanten – nach innen gerundet, sodass die vermessene Seitenkontur unverändert bleibt.
- **Nachbearbeitung** (`core/post.js`): Umgebungsverdeckung (GTAO), Bloom mit weicher Schwelle, filmische Abbildung (AgX) und Farbkorrektur in einem Durchgang, angepasste Schärfung, minimale Farbquerfehler zum Bildrand, Filmkorn, Vignette. An Wänden zusätzlich Schmutz und Regenspuren.

Einstellbar unter **Esc → Einstellungen → Grafikqualität**:

| Stufe | Inhalt |
|---|---|
| Niedrig | ohne Nachbearbeitung, kein Gras |
| Mittel | Bloom, Farbkorrektur, FXAA, Gras |
| Hoch (Standard) | + Kantenglättung per SMAA, 3072er-Schatten, dichtere Wiese, Umgebungsverdeckung in halber Auflösung, 1024er-Texturen |
| Ultra | + echte 4× Kantenglättung (MSAA), 4K-Schatten, Umgebungsverdeckung in voller Auflösung, volle Retina-Auflösung, dichteste Wiese |

**Flüssiges Bild** (`main.js`):

- **Automatische Auflösung** (`dynRes`, abschaltbar unter Esc → Einstellungen → „Auflösung automatisch anpassen“): Liegt die mittlere Bildzeit über 17,5 ms, sinkt die interne Auflösung in kleinen Schritten (höchstens bis 55 %), bei Reserve steigt sie wieder. Schlägt ein Anheben fehl, wird es immer seltener versucht. Der bewährte Wert gilt auch beim nächsten Start. Bringt Senken nichts (Prozessor oder feste 30-FPS-Grenze im Stromsparmodus), kommt die volle Auflösung zurück.
- **Automatische Qualitätsstufe** (`autoQuality`): erst wenn die Auflösung ausgereizt ist und das Spiel unter ~38 FPS bleibt, sinkt die Stufe (bis zu zweimal, nicht nach manueller Wahl). Ohne messbaren Gewinn wird sie zurückgenommen; gespeichert wird nur ein bestätigter Gewinn.
- **Vorwärmen** (`prewarm`): Blut, Wunden, Ragdolls, Explosionen und Detailstufen werden hinter dem Ladebildschirm einmal gezeichnet, damit kein Shader mitten im Gefecht übersetzt wird (vorher bis zu 565 ms Standbild).
- Ruhende Gefallene werden zu wenigen Netzen verschmolzen, Soldaten und Bäume haben mehrere Detailstufen, Himmel und Berge werden zuletzt gezeichnet.

Messung (Apple M4, sichtbares Vorschaufenster mit 1512 × 982 Punkten bei 2× Pixeldichte, 60 Hz, „Hoch“, 24 Soldaten bzw. 100 Spieler auf der Insel): nach dem Einpendeln 60 FPS auf allen fünf Karten, interne Auflösung je nach Karte 70–100 % der Stufe. Beim Einpendeln einzelne Bilder bis etwa 70 ms, danach meist unter 35 ms. Die Simulation kostet ca. 0,5 ms (24 Soldaten) bzw. 1,4 ms (100 Spieler) pro Bild. Ein verdecktes Vorschaufenster wird vom System gedrosselt und taugt nicht zum Messen.

Diese 60-FPS-Messung stammt von vor der Grafiküberarbeitung. Danach nachgemessen: Hügeldorf 60 FPS (Auflösung 91 %), Hafen 60 FPS (87 %). Für den Vergleich alt gegen neu zählt die Grafikzeit je Bild bei fester Auflösung (`tools/gpuzeit.js`, Mittel über vier Ansichten): Wald 14,2 → 14,1 ms, Wüste 10,7 → 10,1 ms, Insel 22,6 → 16,5 ms, Dorf 11,8 → 11,4 ms.
Weitere Effekte: weicher Rauch und Feuerbälle, Druckwelle und Brandflecken, Einschusslöcher je Material, leuchtende Leuchtspur, Treffer- und Unterdrückungseffekt.

## Projektstruktur

```
Stahlregen/
├── index.html, style.css     Seite, HUD und Menüs
├── start.py                  Lokaler Webserver + Browserstart
├── assets/textures/          Foto-Texturen (Poly Haven, CC0) mit Quellenliste
├── assets/sky/               Himmelsfotos (Poly Haven, CC0) mit Quellenliste
├── assets/menu/              Menübilder (eigene Aufnahmen aus dem Spiel)
├── tools/                    Entwickler-Werkzeuge: vergleich.js (Waffe gegen Foto), trefferstudio.js (Treffer und Laufzyklen),
│                             trefferformen.js (Trefferform gegen sichtbare Form), geschlossen.js (Modelle auf Löcher prüfen), aufsatzstudio.js (Nahaufnahmen von Aufsätzen und Visierbild), gpuzeit.js und fpsmessung.js (Leistung),
│                             rundblick.js (Kartenansichten), menubilder.js (Menübilder aufnehmen)
└── src/
    ├── main.js               Spielschleife, Menüs, Rendering
    ├── core/                 Eingabe, Sound, Hilfsfunktionen
    ├── world/                Kollisionswelt, Terrain, Baukasten, Karten, zerstörbare Objekte, Oberflächen (surface.js),
    │                         Himmel/Dunst (sky.js), Bäume und Büsche (flora.js), Gras (grass.js)
    ├── combat/               Ballistik, Waffen, Granaten, Effekte, Partikel
    │   └── guns/             Waffenmodelle: kit.js (Baukasten), gtex.js (Holz/Metall), ar.js (M4, M110),
    │                         hk.js (G3, MP5), long.js (M249, AWM, M82, AUG), extra.js (AK), others.js (870, Glock, 686)
    ├── actors/               Soldat, Körper und Gesichter (body.js), Wunden (wounds.js), Spieler, Ego-Waffe (Animationen), Ragdoll
    ├── ai/                   Bot-KI und Wegfindung (A*)
    ├── game/                 Spielmodi (match.js), Battle Royale: Kisten & Zone (br.js); Inselkarte: world/maps/island.js
    └── ui/                   HUD, Minimap, Punktestand, Inventar, Waffenbilder
```

**Eigene Waffe:** Eintrag in `src/combat/weapons.js` (`WEAPONS`) ergänzen, die ID in `PRIMARIES` bzw. `SECONDARIES` aufnehmen und ein Modell in `src/combat/guns/` bauen (oder ein vorhandenes `model` verwenden).
**Eigene Karte:** Datei in `src/world/maps/` anlegen (Vorlage: `village.js`) und in `maps/index.js` eintragen.

Zum Testen ohne Menü: `index.html?test&map=forest&bots=10` (weitere Parameter: `mode=conquest|tdm|br|range`, `w=<Waffen-ID>`).

Häuser: Türen werden beim Bau freigehalten (keine Innenwand und keine Requisiten im Durchgang), Häuser am Hang bekommen ein tieferes Fundament und Stufen vor erhöhten Türen.
