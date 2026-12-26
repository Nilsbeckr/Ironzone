# IRONZONE

*English: [How the enemy AI works](README_AI.md)*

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
| F | Aufheben, was man ansieht (Waffe, Aufsatz, Verbandtasche, Weste, Munition); Geiseln befreien, Bomben entschärfen, Monitor im Schießstand bedienen |
| Leertaste (Anflug) | Absetz-Animation im Battle Royale überspringen |
| V | Verbandskasten anlegen (Battle Royale) |
| L | Waffenlampe an/aus (Monster-Modus) |
| 1 / 2 / 3 / Mausrad | Waffe wechseln (3 = schwere Waffe) |
| 5–9 (Inventar) | Aufsatz aus der Tasche anbringen (Battle Royale) |
| I | Inventar (Waffen mit Bild und Kennwerten) |
| Tab | Punktestand |
| Esc | Pausenmenü (Weiterspielen, Einstellungen, Steuerung, Neu starten, Zum Hauptmenü) |

**Tasten frei belegen:** Einstellungen → Steuerung. Jede Aktion hat zwei Plätze; anklicken, dann die neue Taste oder Maustaste drücken (auch Maustaste 4/5), Esc bricht ab. Ist die Taste schon vergeben, tauschen die beiden Aktionen. „Grundbelegung“ setzt alles zurück. Die Belegung wird gespeichert, Hinweise im Spiel (z. B. „F – Aufheben“) zeigen die eigene Taste (`core/input.js`).

## Spielmodi

- **Kampagne** – zehn Missionen: Kommandeur ausschalten, Gaslager sprengen, Geiseln befreien, zwei Scharfschützen-Einsätze, Bomben an der Staumauer entschärfen, Etage 12 im Hochhaus, Sturm auf die Burg. Die Wachen gehen Streife und wissen nichts von dir, bis sie dich sehen oder hören. Je Mission bis zu drei Sterne (geschafft, ohne Alarm, ohne Neuversuch), Kontrollpunkte nach jedem Ziel.
- **Eroberung** – 5 Punkte pro Karte einnehmen. Jeder Tod kostet ein Ticket, wer mehr Punkte hält, lässt die Tickets des Gegners zusätzlich schrumpfen. Einsetzen an der Basis oder an eigenen Punkten. **Auf eigenen Flaggenpunkten füllt sich die Munition** nach und nach auf (alle 12 s auch eine Granate); Bots mit wenig Munition laufen dafür eigene Punkte an.
- **Team-Deathmatch** – Abschusslimit oder 15 Minuten.
- **Alle gegen alle** – keine Teams, 4–24 Spieler; wer zuerst das Abschusslimit erreicht oder nach 10 Minuten vorn liegt, gewinnt.
- **Battle Royale** – auf drei eigens gebauten großen Karten: **Insel Sturmhaken**, **Wüstenprovinz** und **Herbsttal**. Jeder gegen jeden, **keine Teams** (jeder Spieler trägt ein eigenes Tarnmuster, keine Armbinden, keine Teamfarben im Killfeed). Man wählt auf der Karte (mit Ortsnamen) den Zielpunkt und springt dort aus dem Hubschrauber ab (kurze Animation) – nur mit dem Messer, ohne Schusswaffe und ohne Granaten; Klicks ins Wasser rasten am Ufer ein. **Waffen und Aufsätze liegen offen herum** (in Häusern und an den Orten der Karte; ansehen und mit **F** aufheben), dazu Verbandtaschen (**V**, +45 Leben in 3 s), Schutzwesten und Munition. Ein Aufsatz kommt sofort an die passende Waffe; was nirgends passt oder ausgetauscht wird, landet in der Tasche (bis zu fünf Teile, im Inventar mit **5–9** anbringen) und wird bei der nächsten passenden Waffe automatisch angebaut. Eine **Zone** zieht sich in sechs Phasen zusammen (mit längeren Phasen als auf kleinen Karten), außerhalb gibt es steigenden Schaden. **Bis zu 100 Spieler** (Regler im Menü). In der Nähe deines Startpunkts landet kein Gegner (70–130 m je nach Spielerzahl), und die ersten **10 Sekunden sind eine Schutzphase**: Niemand kann verletzt werden, niemand schießt. Bots reservieren Fundstellen (nicht alle laufen zur selben) und kämpfen in der Plünderphase nur auf kurze Distanz. **Oben rechts steht nur die Zahl der übrigen Spieler** – wo sie sind, zeigt niemand an (Gegner erscheinen in keinem Modus auf der Minikarte). Bots landen verteilt an Land, plündern, ziehen zu Orten im nächsten Kreis und halten dort Stellung; sie kennen keine Positionen, sondern reagieren nur auf das, was sie sehen und hören (Schüsse), Wald verdeckt sie; wer noch keine Waffe hat, sucht erst eine und weicht Bewaffneten aus. Kein Wiedereinstieg – am Ende steht die Platzierung.
- **Monster-Modus** – auf allen Gefechtskarten und im eigens gebauten **Horrorwald**, immer bei Nacht und nur mit der Lampe an der Waffe. In der Kartenmitte brennt ein **Lagerfeuer, das du beschützen musst**: Zombies versuchen, es auszutreten; ist es aus, hast du verloren. Die Gegner kommen in Wellen: Schlurfer, schnelle Geher, Kriecher, ab Welle 3 Renner und ab Welle 2 vereinzelt große, mehrbeinige Monster. Zwischen den Wellen gibt es 14 s Pause, neue Munition und volles Feuer. Leben (1, 3, 5 oder unbegrenzt) und Wellenzahl (5, 10, 20 oder endlos) stellst du im Menü ein.
- **Schießstand** – eine Schießhalle mit elf Bahnen bis 300 m, Fallplatten und Durchschuss-Station (Holz, Blech, Beton, Erde). Ein Monitor an jeder Bahn zeigt, wo die Scheibe getroffen wurde; mit **F** wird umgeschaltet und geleert.

**Leben je Soldat** (Regeln im Menü): unbegrenzt, ein Leben (wer zuletzt steht, gewinnt), drei Leben oder „Best of 3“ (drei Runden mit einem Leben). Wählt man für ein Team keine Waffen aus, hat es nur Messer. Man kann auch allein gegen ein ganzes Team antreten.

### Gegner (Bots)

Die Bots spielen mit denselben Regeln wie du: gleicher Körper, gleiche Waffen, echte Ballistik, Rückstoß, Sichtlinien. Sie schießen nur, wenn sie dich wirklich sehen und du nah genug für ihre Waffe bist; Geräusche und Treffer verraten ihnen nur ungefähr, wo du bist. Wie das im Einzelnen funktioniert, steht im Kapitel **[So funktioniert die Gegner-KI](#so-funktioniert-die-gegner-ki)**.

## So funktioniert die Gegner-KI

*Ausführlich und mit allen Formeln auf Englisch: **[README_AI.md](README_AI.md)***

**Kurz gesagt:** Ein Bot ist ein Soldat mit demselben Körper, denselben Waffen und derselben Ballistik wie du. Die KI drückt nur die Tasten. Sie besteht aus lesbaren Regeln, nicht aus einem neuronalen Netz. Die wichtigste Regel lautet: **Ein Bot schießt nur auf jemanden, den er gerade wirklich sieht.** Nach jedem Tod zeigt die Killcam, warum er dich gesehen hat, zum Beispiel „Sah dich seit 1,3 s · 100 % von dir sichtbar · du warst in seinem Blickfeld“.

```
          alle 0,2–0,32 s                            jedes Bild
 ┌────────────────────┐   ┌─────────────────┐   ┌────────────────────────┐
 │ 1. Wahrnehmen      │ → │ 2. Entscheiden  │ → │ 3. Handeln             │
 │ sehen, hören,      │   │ kämpfen,        │   │ laufen, umsehen,       │
 │ Treffer spüren     │   │ nachsehen oder  │   │ zielen – und schießen, │
 │                    │   │ Auftrag?        │   │ wenn alles passt       │
 └────────────────────┘   └─────────────────┘   └────────────────────────┘
```

Jeder Bot denkt zu einem leicht anderen Zeitpunkt. Nur die Frage „Sehe ich mein Ziel noch?“ prüft er öfter, alle 0,08 s. Deshalb endet sein Feuer sofort, wenn du in Deckung gehst.

### 1. Sehen

**Wie viel ist von dir zu sehen?** (`src/ai/vision.js`) Der Bot zieht Sehstrahlen von seinem Auge zu neun Punkten deines Körpers: Kopf, Brust, Bauch, Schultern, Knie und Schienbeine. Wände, Gelände, Baumstämme, Rauch und die Wasseroberfläche verdecken ganz. Laub, hohes Gras und Dunst schwächen die Sicht. Die Laubdichte stammt aus den gezeichneten Bäumen und das Gras aus derselben Regel, nach der es wächst: **Was dich auf dem Bildschirm verdeckt, verdeckt dich auch für die Bots.** Heraus kommt der sichtbare Anteil deines Körpers:

- unter 8 %: Er kann dich nicht bemerken.
- ab 20 %: Es reicht, um das Feuer zu eröffnen (12 %, solange ein Feuerstoß läuft).

**Bemerken braucht Zeit.** Für jeden Gegner füllt sich eine Anzeige von 0 bis 1, erst bei 1 hat er dich bemerkt. Nah, aufrecht und rennend geht das sofort. Fern, geduckt oder halb verdeckt dauert es Sekunden oder klappt nie. Bestenfalls braucht er (Stufe „normal“, freie Sicht, er schaut in deine Richtung):

| Entfernung | stehend | rennend | geduckt | liegend (ohne Gras) |
|---|---|---|---|---|
| 10 m | 0,2 s | 0,1 s | 0,2 s | 0,3 s |
| 25 m | 0,4 s | 0,2 s | 0,5 s | 0,8 s |
| 50 m | 1,2 s | 0,5 s | 1,5 s | 2,7 s |
| 75 m | 2,4 s | 1,1 s | 3,2 s | nie |
| 100 m | 4,2 s | 1,9 s | nie | nie |

Im Gelände dauert es länger: Im Wald gemessen bemerkte ein Bot einen stehenden Spieler auf 50 m nach etwa 2 s und schoss nach etwa 4 s. Einen liegenden bemerkte dort nur die Hälfte der Bots innerhalb von 14 s.

- **Blickfeld:** voll bis ±35°, aus dem Augenwinkel bis ±78° (40 % Tempo), dahinter nichts, außer du bist näher als 1,8 m.
- **Schießen verrät dich** (2,5-mal so schnell bemerkt, mit Schalldämpfer nicht), Bewegung und Rennen ebenfalls (× 1,6 und × 2,2).
- **Sichtgrenze:** 100 m, mit Präzisionsgewehr 130 m, mit Scharfschützengewehr 160 m; im Wald für alle höchstens 120 m.

### 2. Hören und spüren – nur ein Verdacht

| Hinweis | Reichweite |
|---|---|
| Schuss / mit Schalldämpfer | 110 m / 25 m |
| rennende / gehende Schritte | 15 m / 7 m (geduckt und liegend lautlos) |
| Kugel zischt vorbei, eigener Treffer | – |
| Zuruf eines Kameraden | bis 30 m, kommt nach 0,8–1,8 s an |

Ein Hinweis verrät ihm nur **ungefähr**, wo jemand ist. Er schaut hin, geht in Deckung oder sucht, **aber er schießt nie auf einen Verdacht.** Beim Nachsehen geht er so vor: unter Beschuss erst in Deckung, dann kurz abwarten und hinzielen, vorsichtig hingehen (die letzten 13 m geduckt), dort nach beiden Seiten suchen und schließlich aufgeben. Weit entfernte Schüsse sind ihm nur einen kurzen Blick wert.

### 3. Entscheiden

| Zustand | Wann | Was er tut |
|---|---|---|
| `combat` | sieht einen Gegner in Reichweite | Deckung, schießen, Stellung wechseln |
| `hunt` | hat nur einen Verdacht | nachsehen |
| `objective` | keins von beiden | Auftrag des Spielmodus: Punkte einnehmen, Karte absuchen, in die Zone laufen, plündern |
| `melee` | hat nur noch ein Messer | im Zickzack anlaufen und zustechen |

**Im Gefecht:** Näher als 14 m schießt er in Bewegung. Weiter weg verhält er sich wie ein geübter Schütze: anhalten, 1,6–3,4 s schießen, ein paar Schritte wechseln, wieder anhalten. Er sucht Deckung im Umkreis von 16 m und lädt möglichst dahinter nach. Schwer verletzt (unter 35) bleibt er 3–6 s unten. Granaten wirft er nur dorthin, wo er dich sieht oder zuletzt gesehen hat, und nie in die Nähe eines Kameraden. Sieht er einen Schützen, der für seine Waffe zu weit weg ist, verlässt er die Schusslinie, statt sinnlos zurückzuschießen.

**Battle Royale:** Jeder kämpft für sich. 60 % der Bots sind zurückhaltend, in den ersten 100 s gibt es nur Nahbegegnungen. Wer noch keine Waffe hat, sucht zuerst eine, weicht Bewaffneten aus und sticht nur aus nächster Nähe zu.

### 4. Wann er schießen darf

`mayFire()` prüft vor jedem Schuss diese Liste. **Alles muss zutreffen:**

- Er sieht dich **jetzt**, und zwar mindestens 20 % von dir.
- Seine Reaktionszeit ist vorbei.
- Du bist nah genug für seine Waffe (siehe Tabelle).
- Die Waffe ist bereit, er sprintet nicht und liegt nicht am Boden.
- Über 14 m Entfernung steht er (fast) still.
- Er duckt sich nicht gerade hinter seine eigene Deckung.
- Die Schussbahn ist von Auge und Mündung aus frei (Glas darf dazwischen sein).
- Kein Kamerad steht in der Schusslinie.

| Waffe | schießt höchstens bis | Waffe | schießt höchstens bis |
|---|---|---|---|
| Schrotflinte | 20 m | Sturmgewehr, Bullpup | 75 m |
| Pistole | 25 m | Maschinengewehr | 80 m |
| Revolver | 30 m | Kampfgewehr | 90 m |
| Maschinenpistole | 40 m | Präzisionsgewehr | 110 m |
| Sturmgewehr 39 | 70 m | Scharfschützen- und Anti-Material-Gewehr | 150 m |

### 5. Zielen – wie ein Mensch, nicht wie ein Aimbot

Er zielt auf die Mitte dessen, was er von dir sieht. Sein Zielfehler setzt sich zusammen aus:

1. **Reaktionszeit:** 0,4–1,3 s je nach Stufe, unter Beschuss länger.
2. **Anfangsfehler:** 28–90 mrad daneben (1,5–4,5 m auf 50 m), mehr auf Distanz und wenn wenig von dir zu sehen ist.
3. **Einschwingen:** Der Fehler wird beim Nachführen kleiner.
4. **Bleibendes Zittern:** verschwindet nie. Es wächst in Bewegung, im Stehen, ohne Visier, unter Beschuss und bei schnellen Zielen.
5. **Mehrere Schützen:** Schießen schon andere auf dasselbe Ziel, zittert jeder mehr (auf „normal“ 40 % je weiterem Schützen, höchstens drei zählen). Sonst wäre eine Gruppe sofort tödlich.
6. **Rückstoß und Zusammenzucken:** Jeder Schuss reißt die Waffe hoch, jeder Treffer verreißt sie.

Für Vorhalt und Höherhalten nutzt er dieselbe Ballistik-Tabelle wie das Spiel, auf leichteren Stufen nur zum Teil. Automatikwaffen schießen kurze Feuerstöße (nah 2–8 Schuss, weit 2–4) mit Pausen dazwischen; je leichter die Stufe, desto kürzer der Feuerstoß und desto länger die Pause. Drehungen beschleunigen und laufen aus, statt einzurasten.

### 6. Laufen und Wege finden

Ohne Gefahr wechseln Bots zwischen Laufen und Gehen, halten ab und zu kurz an und sehen sich um. Nach Feindkontakt gehen sie mit schussbereiter Waffe. `src/ai/navgrid.js` legt ein Raster aus 1-m-Feldern über die Karte und sucht Wege mit **A\***; danach werden sie geglättet und Ecken ausgerundet. Jede Tür bekommt ein eigenes Feld auf der Türachse, so kommen Bots auch durch schmale Türen in die Häuser. Wird eine Wand zerstört, rechnet das Raster dort neu. Höchstens drei Wegsuchen pro Bild halten das Spiel flüssig. Wer hängen bleibt, macht erst einen Schritt zur Seite, springt dann und plant zuletzt neu.

### 7. So lernen die Bots

`src/ai/learn.js` ist ein kleines Gedächtnis für alle Bots einer Runde. Es beobachtet nur dich, ist eng begrenzt und beginnt in jeder Runde leer.

- **Stellungen – „von dort schießt er gern“:** Die Karte ist in Felder von 12 × 12 m geteilt. Ein Treffer von dir gibt deinem Feld +0,35, ein Abschuss +1, höchstens 4. Der Wert halbiert sich alle **2 Minuten**, gemerkt werden höchstens 24 Stellungen. Dort bemerken dich Bots bis zu 40 % schneller, und Bots ohne Aufgabe schauen manchmal hin.
- **Form – „er dominiert uns“:** ein Wert zwischen −20 % und +12 %, der Reaktion und Zielfehler gegen dich leicht verändert. Deine Abschüsse heben ihn immer weniger (`form + 0,008 · (1 − form / 0,12)`, nach 10 Abschüssen etwa die Hälfte der Grenze). Schaltet dich ein Bot aus, sinkt er um 5 Prozentpunkte. Er halbiert sich alle **3 Minuten**.

**Warum so wenig?** Die Gegner sollen auf dich reagieren, aber schlagbar bleiben.

### 8. Schwierigkeitsstufen

Alle Werte stehen in `DIFF` in `src/ai/bot.js`:

| Stufe | Reaktion | Anfangsfehler | Einschwingen | Drehrate | Vorhalt | Fallkorrektur | Granaten | Bemerken | Zittern | Zittern je weiterem Schützen | Feuertempo | zielt bewusst auf den Kopf |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| leicht | 1,3 s | 90 mrad | 0,8 /s | 2,6 rad/s | 30 % | 50 % | 3 % | × 0,6 | 34 mrad | +50 % | × 0,65 | 0 % |
| normal | 0,9 s | 65 mrad | 1,1 /s | 3,8 rad/s | 50 % | 70 % | 6 % | × 0,8 | 24 mrad | +40 % | × 0,8 | 0 % |
| schwer | 0,6 s | 42 mrad | 1,6 /s | 5,0 rad/s | 70 % | 85 % | 12 % | × 1,0 | 16 mrad | +25 % | × 0,9 | 2 % |
| elite | 0,4 s | 28 mrad | 2,2 /s | 6,5 rad/s | 90 % | 100 % | 20 % | × 1,3 | 9,5 mrad | +10 % | × 1,1 | 5 % |

### 9. Zombies und Monster

Im Monster-Modus steuern einfachere Instinkte die Gegner.

- **Zombies** wollen entweder zum **Lagerfeuer** (in der ersten Welle etwa 45 %, später bis 70 %) oder zu **dir**. Im Dunkeln bemerken sie dich auf 13 m, im Sprint auf 14 m, mit eingeschalteter Lampe auf 18 m und direkt angeleuchtet auf 48 m. Auch sie müssen dich sehen können. Wer auf dem Weg zum Feuer ist, achtet nur auf 7 m. Ein Biss trifft eine halbe Sekunde nach dem Ansetzen: Wer rechtzeitig zurückweicht, entgeht ihm. Schwachpunkt ist der Kopf. Mit zerschossenen Beinen kriechen sie weiter.
- **Das große Monster** kommt ab Welle 2 und streift um das Lager in der Kartenmitte. Es sieht dich auf 28 m, mit Lampe auf 55 m, brüllt 1,6 s lang und stürmt dann mit 5,7 m/s los. Im Sprint (6,4 m/s) bist du etwas schneller. Ein Treffer ist tödlich. Schwachpunkt ist der Kopf, und jedes abgeschossene Bein macht es 17 % langsamer.

### 10. Wo das Spiel der KI noch hilft

Ehrlicherweise gibt es ein paar Hilfen. **Keine davon erlaubt einem Bot, auf dich zu schießen.**

- **Team-Deathmatch und Alle gegen alle:** Hat ein Team 45 s lang keinen Kontakt, kann ein Bot als nächstes Laufziel eine Stelle 15–45 m neben einem echten Gegner bekommen. Sonst schlafen Runden auf großen Karten ein.
- **Battle Royale:** Bewaffnete Bots können als Laufziel die Gegend (etwa 18 m genau) eines Gegners wählen, der gerade auf sie oder in 70 m Umkreis geschossen hat.
- **Zombies** kennen grob die Gegend, in der du bist.

Was Bots **nie** haben: Blick durch Wände, mehr Leben, Extraschaden oder Raketenwerfer in ihrer Ausrüstung. Ein Messer bekommen sie nur, wenn im Menü für ihr Team keine Waffen ausgewählt sind, oder wenn alles leergeschossen ist.

**Nachprüfen:** `tools/duell.js` protokolliert jeden Schuss der Bots, `tools/sichttest.js` vergleicht ihre Sicht mit echten Bildpunkten. Letzte Messung (Waldfront, 10 Bots, 240 s): Schüsse auf völlig verdeckte Ziele früher 34 %, jetzt 0 %.

## Karten

Hügeldorf · Waldfront · Hafen · Wüstenstadt · Industriepark · Gebirgspass · **Bürohochhaus** · Battle Royale: **Insel Sturmhaken**, **Wüstenprovinz**, **Herbsttal** · Monster-Modus: **Horrorwald** (und alle Gefechtskarten außer dem Bürohochhaus) · **Schießhalle**

Alle Karten sind aus denselben Bausteinen gebaut (`world/builder.js`, `aufbauten.js`, `grossbauten.js`, `leben.js`, `moebel.js`): zweistöckige, eingerichtete Häuser mit Fenstern, Treppen und Balkonen, Hallen, Kräne, Fahrzeuge, Marktstände. Türen bleiben beim Bau frei, die Wegfindung führt Bots durch jede Tür (Bots bleiben im Erdgeschoss).

**Bürohochhaus** (84 × 54 m, zwölfte Etage): zwei Großraumbüros, Konferenz- und Schulungsraum, Serverraum, Küche, Chefbüros, zwei Lobbys mit Aufzügen, ein Atrium mit Glasdach und eine Dachterrasse über der Stadt. Glaswände zerspringen und geben die Sicht frei. Das Raumlicht ist vorausberechnet (siehe Grafik).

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

Die Modelle sind realen Waffen von Hand nachgebaut – Maße aus technischen Daten und Fotos, Einzelheiten nach 3D-Modellen, die nur angesehen wurden (im Spiel mit neutralen Namen; Vorlagen, Urheber und Lizenzen: `tools/formen/QUELLEN.md`):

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
| Automatische Flinte | AA-12 | Kaliber 12, Trommelmagazin |
| Pistole | SIG P320/M17 | 9 mm, 17 Schuss |
| Revolver | Colt Python (4") | .357 Magnum, 6 Schuss |
| Modulgewehr 7,62 | SCAR | Schienen rundum, Spannhebel vorn links, Klappschaft, 20 Schuss 7,62×51 mm |
| Polymergewehr | G36C | 5,56 mm, durchsichtiges Magazin, Klappschaft |
| Schalldämpfergewehr | AS Val | 9×39 mm, Unterschall, fester Dämpfer |
| Kompakte PDW | P90 | 5,7 mm, 50 Schuss im liegenden Magazin |
| Schwere Pistole .50 | Desert Eagle | 267 mm, Edelstahl, 7 Schuss .50 AE – ein Treffer in den Oberkörper ist tödlich (ab 900 J Restenergie, also nicht nach Durchschuss durch Deckung) |
| Reihenfeuerpistole | Glock 18C | Kompensator im Schlitten, Feuerwahlhebel, 33er-Magazin, 1100 Schuss/min |
| Minigun (schwer) | M134 | sechs Läufe, muss erst anlaufen |
| Raketenwerfer 40, Einwegwerfer 84, Vierfachwerfer 66 (schwer) | RPG-7, AT4, M202 | gegen Fahrzeuge, Wände und Bäume; der Vierfachwerfer schießt einzeln oder alle vier |
| Kampfmesser | Ka-Bar | immer dabei, wenn keine Schusswaffe gewählt ist |

Die Schrotflinten verschießen **Flintenlaufgeschosse** (Slugs): ein schweres Geschoss mit viel Wucht statt vieler kleiner Kugeln.

Alle Waffen kommen **ohne Optik** – nur mit Kimme und Korn bzw. Klappvisieren, die sich beim Aufsetzen einer Optik umlegen. Beim Zielen zoomt die Ansicht auch über Kimme und Korn heran (Gewehre ca. 1,6–1,8-fach, Kurzwaffen etwas weniger).

**Aufsätze** (`combat/attachments.js`, Modelle in `combat/guns/attach.js`) werden in der **Waffenkammer** und im Einsatzbildschirm je Waffe als Bild ausgewählt und gespeichert. Was passt, folgt dem Vorbild: Picatinny-Schienen (M4, M110, AWM, M82, AUG A3, M249-Deckel), HK-Klauenmontage (G3, MP5), Seitenmontage (AK), Sattelschiene (870), Schlitten (Pistolen); der Revolver nimmt nichts auf.

| Platz | Aufsätze | Wirkung |
|---|---|---|
| Visier | Rotpunkt, Holo, Mikro-Rotpunkt, Reflexvisier, Kompaktoptik 4× (Winkel mit Fallmarken), Zielfernrohr 3,5–10× (Mil-Dot), 5–25× (Mil-Teilung), Pistolen-Rotpunkt | Zoom, Absehen maßstabsgetreu in Milliradiant |
| Mündung | Schalldämpfer, Mündungsbremse | Dämpfer: leiser, kein Mündungsfeuer, schwerer zu orten · Bremse: weniger Hochschlag |
| Unterlauf | Senkrechtgriff, Winkelgriff, Zweibein | weniger Rückstoß / schneller im Anschlag / im Liegen kaum Rückstoß |
| Seite | Laser-Licht-Modul (kompakt, ca. 17 × 21 × 70 mm) | präziser aus der Hüfte |
| Magazin | verlängertes Magazin, Trommel | mehr Schuss; die Trommel ist schwer und wechselt sich etwas langsamer (Bots bekommen keine) |

Jeder Aufsatz bringt sein Gewicht mit (Anschlagzeit, Bewegung, Rückstoß ändern sich). Bots tragen je Waffe eine von wenigen festen Ausstattungen, Scharfschützen fast immer ein Zielfernrohr; deren Modelle werden beim Laden gebaut, damit im Spiel nichts ruckelt.

- **Durchschauen** (`combat/guns/sights.js`, `actors/viewmodel.js`): Das Absehen von Rotpunkt, Holo, Mikro- und Pistolen-Rotpunkt liegt wie beim echten Reflexvisier optisch im Unendlichen. Es zeigt immer in Visierrichtung, ist nur durch das Fenster zu sehen und wandert beim Schwanken nicht mit dem Gehäuse. Aus der Hüfte verschwindet es. Die Punkte leuchten über das Bloom, das Holo hat einen 65-MOA-Ring mit Mittelpunkt. Die Gläser sind vergütet (klar in der Mitte, leicht farbig zum Rand, schwacher Reflex). Beim Zielen rückt das Auge je nach Optik passend dicht heran.
- **Zielfernrohr:** Das Okularbild entsteht im letzten Schritt der Bildkette (`core/bild.js`): Rohrrand mit Lichtkante, leichte Tonnenverzeichnung und Farbsaum zum Rand. Sitzt das Auge nicht genau hinter dem Okular (Schwanken, Rückstoß), wandert ein Schattenrand ins Bild. Schwanken und Schattenrand sind beim Blick durchs Zielfernrohr halb so stark wie aus Kimme und Korn. Bei niedrigster Qualitätsstufe bleibt die alte Maske.
- **Visiermodelle überarbeitet:** Holo mit offener Haube aus Front- und Heckrahmen, querliegendem Batteriefach, Tastenfeld, Justierschrauben und Rändelmutter. Röhren-Rotpunkt mit echter Wandstärke (man blickt hindurch), Turmsattel, Helligkeitsschalter, Batteriefach, Ringmontage und aufgeklappter Gummikappe. Mikro-Rotpunkt und Pistolen-Rotpunkt mit Rändeln, Rastmarken, Tasten, LED-Sender und Befestigungsschrauben. Kompaktoptik mit schmalem Lichtleiter in einer Rinne mit Haltern. Linsen der Vergrößerungsoptiken sind gewölbt und mehrschichtvergütet (grün-violetter Schimmer).
- **Laser-Licht-Modul:** Klemmplatte, angefastes Gehäuse mit Kühlrippen, Lampenkopf mit Rändelring, Hohlspiegel, LED und Schutzglas, zwei Laseröffnungen (rot und IR) mit Schutzlippe, Justierschrauben für Höhe und Seite, Wahlschalter, Wipptaster, Kabelanschluss und gelber Warnaufkleber.
- **Klappvisiere (Kimme und Korn):** Hinten mit Schutzohren, erhabener Lochscheibe (Ghost-Ring), Rillen und Erleichterungsfenster; vorn mit Schutzohren, Rasttrommel und schlankem Kornpfosten.
- **Aufsatzmodelle:** Die Zweibeine von Aufsatz und 12,7-mm-Gewehr klappen nach vorn, mit Rastringen und Gummifüßen; das MG-Zweibein klappt wie beim Vorbild nach hinten. Im Liegen stehen die Füße auf dem Boden. Der Winkelgriff sitzt so, dass die Hand ihn am Handschutz greift. Zielfernrohre haben einen Klemmring am Objektiv und eine aufgeklappte Schutzkappe.
**Ausrüstung:** 2 Handgranaten, 1 Rauchgranate

- **Verschmolzene Körper statt Bauklötze** (`tools/formen/*.mjs` → `combat/guns/forms/*.bin`): Gehäuse, Griffe, Schäfte und Magazine werden als Abstandsfelder modelliert, mit weichen Übergängen und gerundeten Kanten verschmolzen und einmal zu Netzen gerechnet. Kleinteile (Schrauben, Hebel, Schienen, Verschluss im Auswurffenster) entstehen beim Laden.
- **Keine durchsichtigen Stellen mehr:** Drehteile (Mündungsfeuerdämpfer, Schalldämpfer, Zielfernrohre) werden automatisch richtig herum orientiert, Profilkanten nur noch nach außen gerundet; `tools/vergleich.js` enthält `flipCheck()`, das alle Waffen auf umgedrehte Flächen prüft. **Geschlossene Modelle:** Offene Drehteile bekommen automatisch Deckel (`kit.js`); `tools/geschlossen.js` rendert jede Waffe und jeden Aufsatz aus 26 Richtungen einmal einseitig und einmal doppelseitig und meldet jede durchsichtige Stelle mit Datei und Zeile. Gefunden und geschlossen: Mikro-Rotpunkt, Kompaktoptik, Schalldämpfer, Mündungsbremsen, Abzugsbügel des 12,7-mm-Gewehrs. Die festen Teile jeder Waffe werden pro Material zusammengefasst (wenige Draw-Calls).
- **Modelle nach Fotos vermessen:** Die Waffen wurden aus freien Fotos/Silhouetten (Wikimedia Commons) vermessen – Umriss je 2,5 mm Länge relativ zur Laufachse, schräg fotografierte Waffen automatisch waagerecht gedreht, Schlagschatten herausgefiltert – und danach in Weltmaßen gebaut (gerundete Kanten, Holzmaserung, Bakelit, Brünierung, Polymer). Das Werkzeug liegt in `tools/vergleich.js` (Foto mit Messkontur, Modell mit Fotokontur, Studioansicht).
- **Visiere im Spiel geprüft:** Kimme und Korn liegen exakt auf der Visierlinie – U-Kimme mit Korn und Schutzohren (AK), Trommel-Diopter mit Ringkorn (G3, MP5), Perlkorn (870), Punkte auf Kimme und Korn (Pistolen), rote Rampe (Revolver), Klappvisiere (M4, M110, AUG).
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
- **Zerreißen:** Eine Handgranate dicht am Körper (unter ca. 2,3 m) reißt Glieder ab; 12,7 mm trennt das getroffene Glied ab, .338 am Oberschenkel und sehr viele Treffer an derselben Stelle ebenfalls. Der Stumpf zeigt Knochen, Muskel, Fett und Haut mit ausgefranstem Rand (`actors/stumpf.js`). Arme und Beine können brechen. Abgetrennte Teile behalten Kleidung und Wunden. Köpfe verschwinden bei Kopftreffern nicht.
- Nur leichte Erholung (bis 65 %), schwere Treffer bleiben.
- Gefallene und verletzte Soldaten lassen ihre Waffe fallen – mit **F** aufheben. Bots ohne Hauptwaffe holen sich selbst eine.
- **Schaden nach Kaliber** (`actors/wounds.js`): Für jede Munition ist hinterlegt, wie viel Energie sie pro Zentimeter Gewebe abgibt (Wundprofile nach Fackler) und ab welcher Geschwindigkeit das Geschoss kippt oder sich zerlegt. Daraus folgen Einschuss, Ausschuss, Durchschuss mit Restenergie, Blutmenge und Wucht. 9 mm macht kleine Löcher, 5,56 mm aus der Nähe große Ausschüsse, aus der Ferne kleine. **Kopf in vier Stufen:** 1 Durchschuss (9 mm), 2 Knochenbruch (.357, 7,62×39), 3 aufgerissen (5,56 nah, 7,62×51, .338), 4 zerstört (12,7 mm). Der Helm bekommt eigene Löcher, löst sich und kullert davon.
- **Wunden am Körper:** Je nach Oberfläche verschieden: Stoff saugt sich mit einem dunklen, langsam wachsenden Fleck voll (ca. 30 s) und hat einen dunkleren Saugrand, Haut zeigt kleine Löcher mit kurzen Rinnsalen, Weste, Rucksack und Helm bekommen ausgefranste Löcher mit Fasern und kaum Fleck. Einschüsse sind klein, Spritzer gibt es nur am Ausschuss, große Ausschüsse am Körper sind echte Öffnungen. Blut färbt den Stoff dunkel statt rot ein. Sie sitzen schon am lebenden Soldaten, wandern beim Tod mit und entstehen auch beim Beschuss Liegender. In der Schutzphase und bei eigenen Leuten gibt es weder Schaden noch Blut.
- **Ragdolls** (`actors/ragdoll.js`): 21 Massepunkte mit echten Gelenkgrenzen (Knie und Ellbogen knicken nur in eine Richtung; Hals, Hüfte, Wirbelsäule und Knöchel begrenzt), Rucksack und Weste stoßen an den Boden, einknickende Beine bremsen den Fall. **Kopf:** alle Muskeln sofort schlaff, selten kurze Streckstarre. **Wirbelsäule:** Beine fallen sofort aus. **Rumpf:** Taumeln, Krümmen, Hand zur Wunde, dann geben die Knie nach; hohe Energie verkürzt das. Manchmal letzte Bewegungen. Ruhende Körper werden zu wenigen Objekten zusammengefasst.
- **Treffer an Lebenden:** Der Körper wird an der getroffenen Stelle weggestoßen (Schulter dreht, Rumpf zuckt und krümmt sich, Bein sackt ein), Bots kommen kurz aus dem Tritt.
- **Blut** (`combat/blood.js`, Bilder aus `tools/blut/`): einzelne Tropfen mit Flugbahn – wo einer auftrifft, entsteht sein eigener Fleck (rund bei senkrechtem, länglich bei flachem Aufprall). Menge, Tempo und Feinheit folgen der Energie. Dazu Rinnsale an der Wand, pulsierende Blutungen und Lachen, die wachsen und dem Gefälle folgen. Flecken werden auf die tatsächliche Oberfläche zugeschnitten (`combat/halt.js`), damit nichts über Kanten hinaus in der Luft hängt.

## Einschläge und Zerstörung

- **Mauern:** Geschosse reißen einzelne, unregelmäßig ausgebrochene Löcher (`world/mauerloch.js`), erst schwere Explosionen nehmen ganze Wandstücke mit. Hauspfeiler tragen das Dach, bis auch sie fallen.
- **Bäume** (`world/baumfall.js`): Granaten und Raketen fällen sie bei direkten Treffern.
- **Gas und Treibstoff:** Gasflaschen, kleine Flüssiggastanks, Kesselwagen und rote Benzinfässer explodieren; die Druckwelle der größeren wirft auch dich um. Die großen weißen Lagertanks bekommen nur Löcher.
- **Explosionen und Feuer** (`combat/feuer.js`): Bilder aus einer Strömungsrechnung, kurz und ohne grellen Blitz. Zündet etwas in der Luft, entsteht ein grauschwarzer, zerfasernder Rauchballen statt einer Erdgarbe.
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
- **Startbildschirm** (`ui/startmenu.js`, `gefecht.js`, `feldzug.js`): Titelbild, dann das Hauptmenü mit **Schnellstart** (letzte Auswahl), **Kampagne**, **Gefecht** (Modus, Karte, Teams, Waffen, Regeln), **Battle Royale**, **Monster**, **Schießstand**, **Waffenkammer** (Waffe auf dem Drehteller mit Kennwerten), Einstellungen und Steuerung. Ruhige Farben: Weiß und Grau, Bernstein nur als Signal. Maus oder Tastatur. Beim Laden erscheinen Kartenbild und Tipps. 3D wird im Menü nur in der Waffenkammer gerechnet.
- **Pausenmenü** (Esc): „Zum Hauptmenü“ braucht einen zweiten Klick zur Bestätigung. Weiter geht es per Klick, weil der Browser die Maus nur nach einem Klick wieder einfängt.

## Animationen

Alles prozedural (keine vorgefertigten Animationen): Federsystem für Rückstoß, Waffenträgheit und Landung; Verschluss/Schlitten bewegen sich bei jedem Schuss und bleiben bei leerem Magazin offen; sichtbare Hülsen.

- **Rückstoß in der Hand:** drei Anteile mit eigenen Federn. Ein harter, kurzer Stoß nach hinten und oben (klingt in etwa 60 ms ab), eine langsamere Körperbewegung, mit der Schulter oder Handgelenk den Schuss auffangen, und ein feines Nachzittern je Waffe. Die Waffe dreht dabei um Schulter (Gewehre) bzw. Handgelenk (Pistole, Revolver), nicht um ihre Mitte. Im Anschlag ist der Stoß kleiner.
- **Hülsen je Kaliber** (`combat/casings.js`): Drehkörper nach den echten Maßen mit Zündhütchen (mit Schlagbolzeneindruck), Rand, Auszieherrille, Schulter und Hals; innen hohl, an der Mündung angerußt. 5,56, 7,62×51, .338, 12,7, 9 mm und .357 (vernickelt, mit Rand) sind aus Messing, 7,62×39 aus lackiertem Stahl, die Schrotpatrone hat einen roten Kunststoffmantel auf Messingboden. Jede Waffe wirft in ihre Richtung und mit ihrer Wucht aus: das MG nach unten, das AK steil nach vorn rechts, die Pistole hoch nach rechts, der Repetierer schwach. Die Hülse taumelt um ihre Querachse, springt am Boden zwei-, dreimal auf, rollt quer zu ihrer Achse aus und bleibt 20 s liegen (bis zu 220, ein InstancedMesh je Kaliber). Bots werfen dieselben Hülsen aus ihrem Auswurffenster aus (bis 45 m Entfernung zur Kamera).
- **Mündungsfeuer** (`combat/muzzle.js`): kleine Flamme an der Mündung und eine kurze, helle Gaswolke davor, je nach Mündung verschieden (Feuerdämpfer, Bremse mit Seitenstrahlen, Kurzwaffe, Flinte, Schalldämpfer nur mit Gas). Kein Schuss gleicht dem anderen. Bots haben dasselbe Mündungsfeuer.
- **Rauch:** Pulvergas schießt nach vorn (bei der Bremse zur Seite), bremst ab und bleibt als hellgraue Wolke stehen. Nach langen Feuerstößen steigt ein dünner Rauchfaden vom heißen Lauf auf. Rauch- und Staubteilchen haben eine Wolkentextur aus Rauschen mit ausgefranstem Rand und werden von der Sonne seitlich beleuchtet (hell zur Sonne, dunkler auf der abgewandten Seite, Gegenlicht scheint durch).
**Nachladen** (`actors/nachladen.js`): je Bauart ein eigener Ablauf nach dem echten Handgriff, in kurzer Zeit (die Dauern sind bewusst halbiert). Die linke Hand verlässt den Handschutz, holt das Magazin, setzt es an, schlägt es fest und bedient Verschlussfang, Spannhebel, Zuführdeckel, Trommel oder Kammerstängel. Bei leerer Waffe kommt der Verschluss dazu.
Dazu: Waffe wegstecken/ziehen, Granatwurf mit der Hand, Sprinthaltung, Waffe vor Wänden hochnehmen, Zweibein klappt im Liegen aus. Die Arme folgen der Waffe per Gelenk-Berechnung (IK).

**Hände mit Fingern** (`actors/griff.js`, `griffe.js`, `handstoff.js`): Handschuhhände mit allen Fingergliedern. Zu jeder Waffe ist hinterlegt, wo Griff, Handschutz und Abzug liegen; Finger und Daumen legen sich an die gemessene Oberfläche. Die Stützhand greift von unten, damit die Visierlinie frei bleibt. Dieselben Hände sieht man bei den Figuren und in der Killcam.

**Schritte in der Ego-Ansicht** (`actors/player.js`, `_gait`): Ein gemeinsamer Schritttakt steuert Geräusch, Kamera und Waffe. Der Blick sinkt bei jedem Auftritt ein und verlagert sich auf das Standbein, die Waffe folgt mit leichter Verzögerung, beim Sprint deutlich kräftiger. Im Anschlag ist das fast ganz gedämpft, Kimme und Korn bleiben zentriert.

**Haltung der Soldaten:** Beide Arme greifen die Waffe per Gelenk-Berechnung, im Stand bleiben die Füße stehen und setzen beim Drehen um, außer Gefecht wird die Waffe gesenkt und der Kopf schaut sich um.

**Laufen der Soldaten** (`actors/soldier.js`): Fußbahnen mit Stand- und Schwungphase für Gehen, Laufen und Sprint (der Standfuß bleibt am Boden stehen), Beine per Gelenk-Berechnung, Füße passen sich Hang und Stufen an; Becken federt und dreht, der Oberkörper lehnt sich in die Beschleunigung; seitwärts und rückwärts dreht die Hüfte mit. Im Hocken kniet ein Bein. Prüfwerkzeug: `tools/trefferstudio.js` (Bildreihen von Treffern und Laufzyklen).

## Sound

- **Schüsse aus echten Aufnahmen** (The Free Firearm Sound Library, CC0), je Kaliber mehrere Fassungen, trocken geschnitten. Unter **Einstellungen → Klang** umschaltbar: *Echte Aufnahmen*, *mit Echo der Umgebung*, *Gerechnet* und *Klassisch* (alle Geräusche wie früher). „Anhören“ spielt eine Probe.
- **Schalldämpfer:** rund 15 dB leiser, dumpfer Gasstoß und Mechanik; bei Überschallmunition bleibt der Geschossknall. Das 9×39-Gewehr ist Unterschall und deshalb am leisesten.
- **Hülsen, Abpraller, Vorbeiflüge, Glas, Einschläge, Schritte, Mechanik** (`core/geraeusche.js`): aus freien Aufnahmen geschnitten (CC0 und ein Paket CC BY 4.0). Hülsen klingen je nach Boden (Beton, Blech, Holz, Gras). Für Abpraller, knappe Vorbeischüsse und gedämpfte Schüsse gab es keine freien Aufnahmen; sie sind aus anderen Aufnahmen und eigener Rechnung zusammengesetzt. Quellen und Lizenzen: `assets/klang/QUELLEN.md`, Werkzeuge: `tools/klang/`.
- **Entfernung:** Schalllaufzeit (343 m/s) und Luftdämpfung – ferne Schüsse kommen verzögert, leiser und dumpfer an.
- **Wächter** (`core/audio.js`): Friert die Tonausgabe des Browsers ein, wird sie von selbst neu aufgebaut.

## Grafik

Das Spiel zielt auf ein möglichst fotorealistisches Bild statt Low-Poly-Optik:

- **Licht und Himmel** (`world/sky.js`): vier **Himmelsfotos von Poly Haven (CC0)** aus `assets/sky/` (Quellen: `assets/sky/QUELLEN.md`), passend zum Sonnenstand der Karte ausgerichtet, dazu ferne Bergketten mit Relief in Dunstschichten. Der Dunst wird mit der Entfernung dichter, nimmt mit der Höhe ab und hellt zur Sonne hin auf – ferne Geländeteile gehen nahtlos in den Horizont über. Aus dem Himmel entsteht das Umgebungslicht (IBL) für alle Materialien; die Sonne ist deutlich heller als der Himmel (harte Schatten wie an einem klaren Tag).
- **Materialien** (`world/surface.js`): alle Oberflächen sind physikalisch basiert (Farbe, Normal-Map, Rauheit, Metall). Putz, Ziegel, Holz, Lehm, Beton, Dachziegel, Wellblech, Fels, Gras, Erde, Sand, Rinde, Kies, Pflaster, Asphalt und Waldboden nutzen **Foto-Texturen von Poly Haven (CC0)** aus `assets/textures/` (Quellen: `assets/textures/QUELLEN.md`); Lack, Stahl und Sackleinen werden berechnet. Die Texturen werden in Weltkoordinaten projiziert (bei gedrehten Gebäuden im Gebäude-Koordinatensystem), die gemalte Grundfarbe der Karte tönt sie. Fehlt der Ordner, fällt das Spiel auf berechnete Oberflächen zurück.
- **Vegetation** (`world/flora.js`, `world/grass.js`): Fichten mit Astquirlen und hängenden Zweigen, Laubbäume mit Ästen und Blattwerk, Palmen, Büsche – jeweils aus texturierten Blattflächen mit Kronen-Schattierung, Durchlicht und Windbewegung, in zwei Detailstufen. Dichte Wiese aus Grasbüscheln mit Rispen und Blüten in Bodenfarbe.
- **Figuren** (`actors/body.js`, `haut.js`, `gesicht.js`, Kleidung in `actors/forms/`): ein durchgehender Körper, der sich über Gelenke weich verformt, mit in Blender gerechnetem Stoff (Falten aus einer Stoffsimulation). Gesichter und Haare gehen auf die Human Base Meshes (Blender Studio, CC0) zurück. Wunden und abtrennbare Glieder bleiben möglich, weil Schnittflächen erst beim Abtrennen eingesetzt werden.
- **Zombies und Monster** (`actors/zombiekoerper.js`, `monster.js`, Köpfe aus `tools/blender/zombiekopf.py`): vier Köpfe mit offenen Wunden, Zähnen und verfilztem Haar, zerrissene Kleidung.
- **Innenräume** (`world/lichtraum.js`): Schießhalle und Hochhaus haben ein vorausberechnetes Lichtgitter (`assets/licht/`, erzeugt mit `tools/lichtbacken.js`): Lampen, Himmel und Rückstrahlung der Wände, im Spiel fast ohne Kosten. Im Hochhaus kommt die echte Sonne durch die Fenster dazu.
- **Berge, Felsen, Pflanzen** (`tools/blender/`): Gebirgspanorama, Felsen, Fichten, Gras, Farn und Blumen sind in Blender erzeugt und als kleine Netze und Bilder gespeichert.
- **Wasser**: spiegelt den Himmel, laufende Wellen, am Ufer flach und durchsichtig mit Schaumsaum, zur Tiefe dunkel.
- **Ego-Ansicht**: Waffe und Arme werden vom Himmel der Karte beleuchtet und sind im Schatten von Häusern, Bäumen und Hängen dunkler.
- **Waffenoberflächen** (`combat/guns/kit.js`, `gtex.js`): Holzteile tragen eine Foto-Holzmaserung mit Relief (Poly Haven, CC0). Metall und Kunststoff haben Gebrauchsspuren – fleckige Brünierung, Griff- und Ölspuren, feine Kratzer, an gefasten Kanten blankes Metall –, im Koordinatensystem der Waffe projiziert, sodass alle Modelle sie ohne eigene Texturkoordinaten bekommen.
- **Bildkette** (`core/bild.js`, gemeinsame Bausteine in `core/geteilt.js`): Die Szene wird je Bild um Bruchteile eines Bildpunkts versetzt gezeichnet und über mehrere Bilder zusammengesetzt (zeitliche Hochskalierung). Dadurch ist das fertige Bild feiner als das einzeln gezeichnete, Kanten und dünne Gitter flimmern nicht. Umgebungsverdeckung (GTAO) und Kontaktschatten kommen aus der Tiefe und dämpfen nur das indirekte Licht, nicht nachträglich das ganze Bild. Danach Bloom, automatische Blende (misst die Bildmitte stärker, nachts eng begrenzt), filmische Abbildung (AgX), Farbkorrektur und Schärfung (RCAS) in einem Durchgang.
- **Sonnenschatten** (`core/schatten.js`): vier Stufen (13, 42, 135 und 420 m) in einem Texturstapel, Halbschatten werden mit dem Abstand zum Hindernis breiter, Wolken ziehen als Schatten über die Karte. Der eigene Körper und die Waffe werfen Schatten, die Waffe auch auf sich selbst.

Einstellbar unter **Esc → Einstellungen → Grafikqualität**:

| Stufe | Inhalt |
|---|---|
| Niedrig | ohne Nachbearbeitung, kein Gras |
| Mittel | neue Bildkette mit niedriger interner Auflösung, 1024er-Schatten in drei Stufen, Gras |
| Hoch (Standard) | + Umgebungsverdeckung, Kontaktschatten, 2048er-Schatten in vier Stufen, dichtere Wiese |
| Ultra | + höhere interne Auflösung, mehr Abtastungen für Schatten und Verdeckung, dichteste Wiese |

**Flüssiges Bild** (`main.js`):

- **Automatische Auflösung** (`dynRes`, abschaltbar unter Esc → Einstellungen → „Auflösung automatisch anpassen“): Liegt die mittlere Bildzeit über 17,5 ms, sinkt die interne Auflösung in kleinen Schritten (höchstens bis 55 %), bei Reserve steigt sie wieder. Schlägt ein Anheben fehl, wird es immer seltener versucht. Der bewährte Wert gilt auch beim nächsten Start. Bringt Senken nichts (Prozessor oder feste 30-FPS-Grenze im Stromsparmodus), kommt die volle Auflösung zurück.
- **Automatische Qualitätsstufe** (`autoQuality`): erst wenn die Auflösung ausgereizt ist und das Spiel unter ~38 FPS bleibt, sinkt die Stufe (bis zu zweimal, nicht nach manueller Wahl). Ohne messbaren Gewinn wird sie zurückgenommen; gespeichert wird nur ein bestätigter Gewinn.
- **Vorwärmen** (`prewarm`): Blut, Wunden, Ragdolls, Explosionen und Detailstufen werden hinter dem Ladebildschirm einmal gezeichnet, damit kein Shader mitten im Gefecht übersetzt wird (vorher bis zu 565 ms Standbild).
- Ruhende Gefallene werden zu wenigen Netzen verschmolzen, Soldaten und Bäume haben mehrere Detailstufen, Himmel und Berge werden zuletzt gezeichnet.

Messung vom 25.12.2026 (MacBook Air M4 ohne Lüfter, 1600 × 900 Punkte bei 2× Pixeldichte, Stufe „Hoch“):

- **Live, 24 Soldaten, automatische Auflösung** (sichtbares Fenster, 60-Hz-Takt): Wald 59 FPS und Bürohochhaus 60 FPS bei 78 % der Stufe, Hügeldorf 55 FPS bei 101 % (während der Messung wurde im Fenster geklickt).
- **Zeichenzeit je Bild bei fester Auflösung** (intern 2000 × 1125, Ausgabe 3200 × 1800, kühles Gerät, ohne Simulation und Waffe, Mittel über 5–6 Blicke, `tools/bildzeit.js` `rund()`): Büro 9,2 ms · Industrie 9,9 · Wüstenprovinz 10,3 · Hafen 10,3 · Wüste 12,1 · Dorf 12,3 · Insel 12,8 · Herbsttal 13,5 · Horrorwald mit Zombies am Lager 14,0 · Wald 14,6 · Pass 14,7.
- Der Boden wird seitdem nach Gras, Laub und Häusern gezeichnet (`world/sicht.js`): 0,6–1,5 ms weniger je Bild bei gleichem Bild. Außer beim Wald stammen die Werte von vor dieser Änderung.
- Simulation: rund 1–1,5 ms je Bild mit 24 Soldaten oder 40 Spielern, im Bürohochhaus mit 48 Soldaten rund 5 ms.

Unter Dauerlast wird das Gerät warm und langsamer; dann senkt die automatische Auflösung die Schärfe etwas, statt das Bild ruckeln zu lassen. Ein verdecktes Vorschaufenster wird gedrosselt und taugt nicht zum Messen.

Weitere Effekte: weicher Rauch und Feuerbälle, Druckwelle und Brandflecken, Einschusslöcher je Material, leuchtende Leuchtspur, Treffer- und Unterdrückungseffekt.

## Projektstruktur

```
Stahlregen/
├── README_AI.md              Die Gegner-KI im Detail (Englisch)
├── index.html, style.css     Seite, HUD und Menüs
├── start.py                  Lokaler Webserver + Browserstart
├── assets/                   textures, sky (Poly Haven, CC0), klang (Klangbänke), licht (Innenlicht), figur, menu – Quellen jeweils in QUELLEN.md
├── tools/                    Entwickler-Werkzeuge, im Browser per import() benutzt; jede Datei erklärt sich im Kopf
│   ├── formen/, formen.py    Formen der Waffen, Figuren und Kartenteile (Abstandsfelder → .bin), Vorlagen in formen/QUELLEN.md
│   ├── blender/              Stoff, Köpfe, Haare, Zombieköpfe, Berge, Felsen, Pflanzen, Feuer – immer nur über rechne.sh (Prozessor, ein Auftrag zur Zeit)
│   ├── klang/, blut/         Klangbänke und Blutbilder erzeugen
│   ├── *bild.js, *studio.js  Aufnahmen aus dem Spiel (Karte, Figur, Waffe, Mission, Menü); bildempfang.py nimmt sie entgegen
│   ├── *test.js              Prüfungen: Missionen, Türen, Treppen, Schweben von Löchern, Gegnersicht, Zweibein, Bäume, Gas …
│   ├── bildzeit.js           Bildzeiten messen (abwechselnd alt/neu)
│   ├── lichtbacken.js        Lichtgitter der Innenräume rechnen
│   └── pruefen.sh            Schreibfehler in allen Modulen finden
└── src/
    ├── main.js               Spielschleife, Menüs, Rendering
    ├── core/                 Eingabe, Netze (netz.js), Bildkette (bild.js, geteilt.js, schatten.js), Klang (audio, sfx, knall, geraeusche)
    ├── world/                Kollision, Gelände, Baukasten (builder, aufbauten, grossbauten, anlagen, leben, haus, modelle, moebel),
    │                         Oberflächen, Himmel, Pflanzen, Wasser, Zerstörung (mauerloch, baumfall, destructibles), Innenlicht (lichtraum), Stadt, Hubschrauber, Fallschirm
    │   └── maps/             eine Datei je Karte, gemeinsame Teile in common.js und gross.js
    ├── combat/               Ballistik, Waffen, Aufsätze, Raketen, Effekte (feuer, muzzle, blood, halt)
    │   └── guns/             Waffenmodelle: Baukasten kit.js, je Familie eine Datei, fertige Körper in forms/
    ├── actors/               Figuren (body, haut, gesicht, zivil, geisel), Hände (griff, griffe, nachladen), Wunden, Stümpfe, Ragdoll,
    │                         Zombies und Monster
    ├── ai/                   Gegner-KI: Verhalten (bot.js), Sehen (vision.js), Lernen (learn.js), Wegfindung (navgrid.js)
    ├── game/                 Spielmodi (match, br, horde), Absprung, Kampagne (kampagne, missionen, einsatzgut), Schießhalle, Nacht und Lampe
    └── ui/                   HUD, Minikarte, Menüs, Inventar, Waffenbilder
```

**Eigene Waffe:** Eintrag in `src/combat/weapons.js` (`WEAPONS`) ergänzen, die ID in `PRIMARIES` bzw. `SECONDARIES` aufnehmen und ein Modell in `src/combat/guns/` bauen (oder ein vorhandenes `model` verwenden). Nach der ID der vorhandenen Waffen suchen: Griffpunkte, Nachladen, Rückstoß, Klang, Mündungsfeuer, Aufsätze und Waffenbilder haben je eine Tabelle.
**Eigene Karte:** Datei in `src/world/maps/` anlegen (Vorlage: `village.js`) und in `maps/index.js` eintragen.

Zum Testen ohne Menü: `index.html?test&map=forest&bots=10` (weitere Parameter: `mode=conquest|tdm|ffa|br|monster|range|kampagne`, `mission=<id>`, `w=<Waffen-ID>`).

Häuser: Türen werden beim Bau freigehalten (keine Innenwand und keine Requisiten im Durchgang), Häuser am Hang bekommen ein tieferes Fundament und Stufen vor erhöhten Türen.
