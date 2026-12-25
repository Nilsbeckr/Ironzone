// Die zehn Missionen der Kampagne. Ablauf und Zielarten: kampagne.js.
// wachen: x, z, yaw (Posten) oder weg [[x, z], …] (Streife), n = Trupp, r = Streuung, waffe, att, fest (verlässt den Posten nie), figur null = Uniform
// personen: { geisel: true, haltung, … } = Geisel, sonst Zielperson (flucht: [x, z] = läuft bei Alarm dorthin)
// bau(b, map): Dinge, die nur in dieser Mission stehen (Map-Builder, vor dem Zusammenfassen der Karte)
// Blickrichtung: N = nach −z, S = nach +z, W = nach −x, O = nach +x
const N = 0, W = Math.PI / 2, S = Math.PI, O = -Math.PI / 2;
const LEISE = { muzzle: 'sd', optic: 'holo' };

export const MISSIONEN = [
  {
    id: 'kontakt', n: 'Erster Kontakt', map: 'village', art: 'Zielperson',
    text: 'Eine Miliz hat Hügeldorf besetzt. Ihr Kommandeur hält sich am Dorfplatz auf. Schalte ihn aus und verschwinde durch den Steinbruch.',
    start: { x: -100, z: 4, yaw: O }, ausruestung: { waffe: 'sturmgewehr', att: { sturmgewehr: LEISE } },
    funk: ['Hier Zentrale. Der Kommandeur ist im Dorf, irgendwo am Platz.', 'Solange dich niemand sieht, wissen sie nicht, dass du da bist. Lass dir Zeit.'],
    alarmFunk: ['Sie haben dich bemerkt. Bleib in Bewegung und such dir Deckung!'],
    personen: { chef: { name: 'Kommandeur', figur: 'offizier', v: 0, weg: [[-7, 10], [12, -1], [-9, -5]], waffe: 'mp' } },
    wachen: [
      { x: -64, z: 32, yaw: W, n: 2 }, { weg: [[-52, 22], [-38, 6], [-44, -8], [-56, 8]] }, { weg: [[-22, 14], [-8, -8], [10, -14], [20, 14], [-2, 22]], n: 2 },
      { x: 13, z: -1, yaw: O }, { x: -6, z: 6, yaw: W }, { x: 0, z: -26, yaw: N }, { x: 30, z: 2, yaw: O, waffe: 'dmr' }, { weg: [[44, -4], [54, -28], [28, -40], [22, -20]] }, { x: -40, z: -44, yaw: S }, { x: 44, z: 46, yaw: N },
    ],
    ziele: [
      { art: 'ort', text: 'Nähere dich dem Bauernhof', x: -80, z: 26, r: 9 },
      { art: 'person', text: 'Schalte den Kommandeur aus', wer: ['chef'], suche: [0, 2], funk: ['Von hier an wird es ernst. Der Kommandeur trägt Uniform und ein Barett.'] },
      { art: 'ort', text: 'Verlasse das Dorf durch den Steinbruch', x: 54, z: 67, r: 8, funk: ['Bestätigt, Ziel ausgeschaltet. Raus da, Richtung Steinbruch!'] },
    ],
  },
  {
    id: 'gaslager', n: 'Gaslager', map: 'industrie', art: 'Sabotage',
    text: 'Im Industriepark lagert die Miliz ihren gesamten Treibstoff. Finde heraus, was dort ankommt, und jage das Gaslager in die Luft.',
    start: { x: 72, z: 108, yaw: N }, ausruestung: { waffe: 'mp', att: { mp: { muzzle: 'sd', optic: 'mikro' } } },
    funk: ['Zentrale hier. Das Lager liegt im Norden, hinter den Gleisen.', 'Hol dir vorher die Lieferpapiere vom Tisch am Kesselhaus. Wir wollen wissen, wer sie beliefert.'],
    alarmFunk: ['Alarm im Werk! Schieß nicht auf die Tanks, solange du danebenstehst.'],
    bau: (b) => { b.moebel('tisch', 57, 43.4, 0.1, 0x6a5238); b.gastank(62, -63, 0); b.gasgestell(56, -55, 0.2, 5); b.gasgestell(68, -57, 1.6, 5); },
    wachen: [
      { x: 50, z: 34, yaw: S }, { x: 59, z: 44, yaw: S }, { weg: [[30, 60], [44, 64], [66, 62], [72, 44], [40, 40]] }, { x: 6, z: 20, yaw: O }, { weg: [[-4, 2], [30, 4], [54, 6], [24, -12]], n: 2 },
      { x: 38, z: -59, yaw: W, n: 2 }, { x: 62, z: -34, yaw: S }, { x: 84, z: -38, yaw: S }, { weg: [[56, -58], [64, -44], [84, -56], [64, -58]] }, { x: 24, z: -48, yaw: S, waffe: 'dmr' }, { x: 92, z: 2, yaw: W }, { weg: [[90, -30], [74, -8], [96, 10]] },
    ],
    ziele: [
      { art: 'daten', text: 'Hol die Lieferpapiere am Kesselhaus', ding: 'akte', x: 57, z: 43.4, yaw: 0.5, tun: 'Papiere einstecken', dauer: 1.2 },
      { art: 'sprengen', text: 'Bring Sprengladungen am Gaslager an', stellen: [{ x: 66, z: -14.4 }, { x: 83.4, z: -42 }, { x: 62, z: -60.6, r: 14 }], frist: 25, funk: ['Papiere bestätigt. Drei Ladungen: am Kesselwagen, am Tor und zwischen den großen Tanks.'] },
      { art: 'ort', text: 'Verlasse das Werk nach Osten', x: 106, z: 16, r: 9, still: true, funk: ['Das war bis hierher zu sehen! Jetzt raus, bevor sie sich sammeln.'] },
    ],
  },
  {
    id: 'geiselnahme', n: 'Geiselnahme', map: 'harbor', art: 'Befreiung',
    text: 'Im Hafen werden drei Besatzungsmitglieder festgehalten. Befreie sie und bring sie zum Hubschrauber. Keine von ihnen darf sterben.',
    start: { x: 100, z: -97, yaw: W }, ausruestung: { waffe: 'mp', att: { mp: { muzzle: 'sd', optic: 'mikro' } } },
    funk: ['Drei Geiseln: eine im Büro am Nordrand, zwei in der großen Lagerhalle.', 'Pass auf, wohin du schießt. Und wenn es laut wird, gehen sie in Deckung.'],
    alarmFunk: ['Sie wissen Bescheid. Beeil dich, bevor sie den Geiseln etwas antun!'],
    personen: { g1: { geisel: true, figur: 'geisel', v: 1, x: -20, z: -79, yaw: S, haltung: 'sitz' }, g2: { geisel: true, figur: 'geisel', v: 2, x: -74, z: -43, yaw: O, haltung: 'knien' }, g3: { geisel: true, figur: 'geisel', v: 4, x: -74, z: -40.5, yaw: O, haltung: 'knien' } },
    wachen: [
      { x: 34, z: -84, yaw: N }, { weg: [[26, -92], [30, -62], [0, -62], [-4, -84]] }, { x: -23, z: -80, yaw: O }, { x: -21, z: -71.5, yaw: S }, { weg: [[-34, -66], [-30, -92], [-54, -88], [-50, -62]] },
      { x: -66, z: -36, yaw: O }, { x: -72, z: -45, yaw: O }, { x: -60, z: -44, yaw: O }, { x: -56, z: -26, yaw: S }, { x: -84, z: -26, yaw: W }, { weg: [[-88, -14], [-60, -8], [-34, -20], [-46, 8]], n: 2 }, { x: -12, z: -30, yaw: W, waffe: 'dmr' }, { weg: [[-28, 20], [-30, -10], [26, -8], [28, 14]] },
    ],
    ziele: [
      { art: 'befreien', text: 'Befreie die Geisel im Büro', wer: ['g1'], danke: 'Gott sei Dank. Die anderen sind in der Lagerhalle!' },
      { art: 'befreien', text: 'Befreie die Geiseln in der Lagerhalle', wer: ['g2', 'g3'], danke: 'Danke! Wir folgen dir.' },
      { art: 'abholung', text: 'Bring alle zum Landeplatz', x: -66, z: 14, yaw: 0.2, funk: ['Alle drei leben. Der Hubschrauber ist unterwegs, Landeplatz südlich der Halle.', ['pilot', 'Fünfzehn Sekunden. Haltet mir den Platz frei!']] },
    ],
  },
  {
    id: 'schuss', n: 'Weiter Schuss', map: 'pass', art: 'Scharfschütze', sniper: true,
    text: 'Ein General inspiziert den Grenzposten am Pass. Du liegst auf dem Hang darüber und hast einen Schuss, bevor er im Bunker verschwindet.',
    start: { x: -4, z: -73, yaw: S }, ausruestung: { waffe: 'sniper', att: { sniper: { optic: 'zf2', muzzle: 'sd', under: 'zweibein' } } },
    funk: ['Der General ist bei den Leuten am Grenzposten. Such ihn mit dem Zielfernrohr und halte drauf, bis wir ihn bestätigen.', 'Danach gehört er dir. Wird er gewarnt, läuft er zum Bunker.'],
    personen: { chef: { name: 'General', figur: 'offizier', v: 1, weg: [[-8, 4], [4, 4], [12, 2], [2, 10]], waffe: 'pistole', flucht: [44, 36] } },
    wachen: [
      { x: -10, z: 9, yaw: W }, { x: 20, z: 4, yaw: O }, { x: 1, z: -2, yaw: N }, { weg: [[-4, 6], [8, 3], [18, 12], [4, 12]] }, { weg: [[-30, -6], [-14, 2], [24, 14], [46, 14]], n: 2 }, { x: 40, z: 26, yaw: N }, { x: 52, z: 34, yaw: O },
      { x: -38, z: -24, yaw: S, waffe: 'dmr' }, { weg: [[-46, -26], [-30, -24], [-24, -14]] }, { x: 70, z: -20, yaw: W, waffe: 'sniper' }, { weg: [[24, -14], [40, -10], [30, -18]] },
    ],
    ziele: [
      { art: 'erkennen', text: 'Finde den General', wer: ['chef'], suche: [2, 6] },
      { art: 'person', text: 'Schalte den General aus', wer: ['chef'], keinPunkt: true, funk: ['Das ist er. Feuer frei.'] },
      { art: 'ort', text: 'Zieh dich über den Grat zurück', x: -84, z: -104, r: 9, funk: ['Sauberer Treffer. Jetzt suchen sie den Hang ab. Setz dich ab!'] },
    ],
  },
  {
    id: 'raffinerie', n: 'Raffinerie', map: 'provinz', art: 'Sabotage',
    text: 'Die Raffinerie in der Wüste bezahlt den Krieg der Miliz. Lege drei Ladungen und lass dich hinter der Anlage abholen.',
    start: { x: 184, z: -74, yaw: O }, ausruestung: { att: {} },
    funk: ['Ladungen an die Kolonne, an den Rohöltank und an die Gastanks.', 'Die Westseite ist offen, dort stehen die wenigsten.'],
    alarmFunk: ['Sie rufen Verstärkung vom Ölfeld. Zieh das Tempo an!'],
    wachen: [
      { x: 224, z: -72, yaw: W }, { x: 224, z: -50, yaw: W }, { weg: [[230, -80], [230, -64], [250, -68], [252, -92]], n: 2 }, { weg: [[262, -80], [290, -66], [286, -56], [262, -56]] }, { x: 268, z: -84, yaw: N, waffe: 'schrot' }, { x: 262, z: -100, yaw: N, n: 2 },
      { x: 246, z: -46, yaw: S, r: 3 }, { x: 278, z: -44, yaw: W }, { weg: [[300, -56], [302, -82], [286, -74], [290, -60]] }, { x: 313, z: -62, yaw: O }, { x: 262, z: -30, yaw: S, n: 2 }, { x: 288, z: -84, yaw: S, waffe: 'dmr' },
    ],
    ziele: [
      { art: 'sprengen', text: 'Bring drei Sprengladungen an', stellen: [{ x: 246.6, z: -84.2 }, { x: 281, z: -83.6 }, { x: 271.4, z: -50.6, r: 14 }], frist: 28 },
      { art: 'abholung', text: 'Lauf zum Landeplatz östlich der Raffinerie', x: 338, z: -66, yaw: 0.5, still: true, funk: ['Die Anlage brennt bis zum Horizont. Dein Abholer ist im Anflug, Ostseite, hinter der Mauer.'] },
    ],
  },
  {
    id: 'schutzengel', n: 'Schutzengel', map: 'desert', art: 'Scharfschütze', sniper: true,
    text: 'Trupp Falke muss durch die Wüstenstadt zum Wasserturm. Du gibst ihm vom Hang aus Deckung. Fällt der ganze Trupp, ist der Einsatz vorbei.',
    start: { x: 95, z: -30, yaw: W }, ausruestung: { waffe: 'dmr', att: { dmr: { optic: 'zf', under: 'zweibein' } } },
    funk: [['falke', 'Falke 1 an Schutzengel. Wir sind an der Tankstelle und warten auf dein Feuer.'], 'Räum ihnen den Weg frei. Sie rücken vor, sobald der nächste Abschnitt sauber ist.'],
    trupp: [{ x: 82, z: 62, yaw: W }, { x: 84, z: 59, yaw: W, waffe: 'mg' }, { x: 85, z: 64, yaw: W }, { x: 87, z: 61, yaw: W, waffe: 'dmr' }],
    wachen: [
      { x: 64, z: 46, yaw: O }, { x: 58, z: 54, yaw: O }, { x: 56, z: 28, yaw: S, n: 2 }, { x: 62, z: 14, yaw: S }, { weg: [[52, 20], [54, 4], [66, 8]] }, { x: 52, z: -10, yaw: S, n: 2 }, { x: 60, z: -22, yaw: S, waffe: 'dmr' }, { x: 40, z: -30, yaw: O }, { x: 34, z: -28, yaw: O, waffe: 'mg' }, { weg: [[44, -40], [50, -28], [30, -26]] },
    ],
    ziele: [
      { art: 'decken', text: 'Gib Trupp Falke Deckung', weg: [[82, 60], [64, 34], [60, 10], [58, -12], [44, -30]], geduld: 40, sagt: [null, 'Tankstelle ist sauber, wir rücken vor!', 'Weiter zur Straße, haltet uns den Rücken frei!', 'Nächster Abschnitt. Achte auf die Dächer!', 'Der Wasserturm ist in Sicht, letzter Sprung!'] },
      { art: 'halten', text: 'Halte den Trupp am Leben, bis das Funkgerät steht', x: 44, z: -30, zeit: 75, wellen: [{ t: 3, n: 2, x: 10, z: -56 }, { t: 22, n: 3, x: 18, z: -2 }, { t: 44, n: 3, x: 60, z: -70 }, { t: 60, n: 2, x: 14, z: -31 }], funk: [['falke', 'Wir sind am Turm und bauen das Funkgerät auf. Da kommen noch welche aus der Stadt!']] },
      { art: 'ort', text: 'Triff Falke am Wasserturm', x: 46, z: -31, r: 8, funk: [['falke', 'Verbindung steht. Du hast was gut bei uns, Schutzengel. Komm runter!']] },
    ],
  },
  {
    id: 'nacht', n: 'Nachtschatten', map: 'forest', art: 'Nachteinsatz', nacht: true,
    text: 'Ein Pilot ist über dem Wald abgeschossen worden. Hol ihn nachts aus dem Holzfällerlager und nimm am Bunker die Codes mit.',
    start: { x: 78, z: 66, yaw: W }, ausruestung: { waffe: 'leisegewehr', att: { leisegewehr: { optic: 'holo' } } },
    funk: ['Funkstille ab jetzt, so gut es geht. Der Pilot ist im Holzfällerlager jenseits des Bachs.', 'Lampe aus (L), dann sehen sie dich viel schlechter.'],
    alarmFunk: ['Die Nacht ist vorbei, sie suchen dich. Lampe aus und weg vom Licht!'],
    personen: { pilot: { geisel: true, name: 'Pilot', figur: 'geisel', v: 3, x: -12, z: 65, yaw: O, haltung: 'knien' } },
    wachen: [
      { x: 24, z: 62, yaw: O }, { x: 5, z: 58, yaw: O }, { x: -10, z: 66.5, yaw: W }, { weg: [[-20, 66], [-9, 56], [2, 70], [-8, 70]] }, { x: -24, z: 68, yaw: W }, { weg: [[-28, 50], [-10, 44], [2, 48], [-14, 54]] }, { x: 0, z: 6, yaw: O },
      { weg: [[-30, 20], [-44, 4], [-36, -10], [-18, 4]], n: 2 }, { x: -60, z: -6, yaw: S }, { x: -68, z: -15, yaw: S }, { x: -50, z: -16, yaw: O }, { x: -74, z: -10, yaw: W }, { x: -86, z: 2, yaw: O },
    ],
    bau: (b) => { b.moebel('tisch', -71, -15, 0.2, 0x4a4f44); b.crate(-72.6, -16.2, 0.9, 0.4); b.crate(-69.3, -16.4, 0.7, 1.1); },
    ziele: [
      { art: 'befreien', text: 'Befreie den Piloten im Holzfällerlager', wer: ['pilot'], danke: 'Ich dachte schon, keiner kommt. Die Codes liegen beim Funkplatz am Bunker!' },
      { art: 'daten', text: 'Kopiere die Codes am Bunker', x: -71, z: -15, yaw: 3.3, dauer: 4 },
      { art: 'geleit', text: 'Bring den Piloten zur Straße im Westen', wer: ['pilot'], x: -106, z: 6, r: 8, funk: ['Codes sind angekommen. Bring ihn nach Hause, Abholung an der Weststraße.'] },
    ],
  },
  {
    id: 'staumauer', n: 'Staumauer', map: 'herbsttal', art: 'Gegen die Zeit',
    text: 'Die Miliz hat drei Bomben an der Staumauer versteckt. Geht sie hoch, steht das ganze Tal unter Wasser. Du hast fünf Minuten.',
    start: { x: -92, z: -200, yaw: O }, ausruestung: { att: {} },
    funk: ['Eine Bombe liegt oben auf der Mauer, zwei im Kraftwerk darunter.', 'Der schnellste Weg führt über die Mauerkrone. Los!'],
    alarmFunk: ['Sie haben dich gesehen, aber dafür ist keine Zeit. Weiter!'],
    bomben: [{ x: -14, z: -226.4, y: 'oben', yaw: 0.4 }, { x: 14, z: -184, yaw: 1.2 }, { x: 35, z: -184, yaw: 0.2 }],
    wachen: [
      { x: -54, z: -223, yaw: W, n: 2 }, { weg: [[-34, -226], [-6, -227], [20, -226]] }, { x: -10, z: -225, yaw: W }, { x: 30, z: -223, yaw: O }, { x: 56, z: -212, yaw: O }, { weg: [[46, -212], [52, -206], [44, -214]] },
      { x: 32, z: -186, yaw: N }, { x: 10, z: -181, yaw: O }, { x: 22, z: -186, yaw: W }, { weg: [[34, -178], [26, -164], [8, -170], [30, -174]], n: 2 }, { x: 42, z: -176, yaw: W, waffe: 'schrot' }, { x: 50, z: -172, yaw: O }, { x: 6, z: -166, yaw: S, waffe: 'dmr' },
    ],
    ziele: [
      { art: 'entschaerfen', text: 'Entschärfe die Bomben', zeit: 300 },
      { art: 'halten', text: 'Halte das Kraftwerk, bis die Pioniere da sind', x: 26, z: -172, r: 26, zeit: 70, wellen: [{ t: 4, n: 4, x: 62, z: -150 }, { t: 26, n: 4, x: 20, z: -130 }, { t: 46, n: 4, x: 74, z: -176 }], funk: ['Alle drei sind tot. Gute Arbeit! Jetzt wollen sie das Kraftwerk zurück, halt es noch gut eine Minute.'] },
    ],
  },
  {
    id: 'hochhaus', n: 'Etage 12', map: 'buero', art: 'Häuserkampf',
    text: 'Eine Firma im zwölften Stock wäscht das Geld der Miliz. Sichere die Konten vom Server, hol die Buchhalterin heraus und entschärfe, was sie im Atrium hinterlassen haben.',
    start: { x: 39.5, z: 6, yaw: W }, ausruestung: { waffe: 'mp', att: { mp: { muzzle: 'sd', optic: 'mikro' } } },
    funk: ['Du bist im Ostaufzug. Die Etage gehört ihnen, aber sie rechnen nicht mit Besuch.', 'Der Server steht am anderen Ende des Flurs, die Buchhalterin halten sie in der Bibliothek fest.'],
    alarmFunk: ['Jetzt wissen sie es. Glas hält keine Kugel auf, bleib nicht hinter den Scheiben stehen!'],
    personen: { g1: { geisel: true, figur: 'geisel', v: 1, x: -39.4, z: -24.6, yaw: S, haltung: 'knien' } },
    bomben: [{ x: 1.2, z: 3.4, yaw: 0.6 }],
    wachen: [
      { x: 36, z: -10.7, yaw: N }, { weg: [[28, -10.5], [14, -10.5], [2, -10.5], [14, -10.5]] }, { x: 24, z: -20.4, yaw: O }, { x: 14, z: -17, yaw: S }, { x: 4, z: -24.6, yaw: O }, { weg: [[-4, -4], [4, -4], [4, 4], [-4, 4]], n: 2 }, { x: 24, z: 20, yaw: O, waffe: 'schrot' },
      { weg: [[28, 10.5], [4, 10.5], [-26, 10.5], [4, 10.5]] }, { x: -14.5, z: 0, yaw: O }, { x: -5, z: 24.6, yaw: O }, { x: -17, z: -20.3, yaw: O, n: 2 }, { x: -29.5, z: -14, yaw: O, waffe: 'schrot' }, { x: -22.4, z: -5.4, yaw: N }, { x: -36, z: -15.6, yaw: O }, { x: -35, z: 4.5, yaw: O },
    ],
    ziele: [
      { art: 'daten', text: 'Kopiere die Konten im Serverraum', x: -20.6, z: -3.6, yaw: W, dauer: 5 },
      { art: 'befreien', text: 'Befreie die Buchhalterin in der Bibliothek', wer: ['g1'], danke: 'Sie haben etwas im Atrium abgestellt. Mit einer Uhr daran!', funk: ['Daten sind da, und zwar mehr als genug. Jetzt die Buchhalterin, Eckraum im Nordwesten.'] },
      { art: 'entschaerfen', text: 'Entschärfe die Bombe im Atrium', zeit: 120, funk: ['Eine Bombe im Atrium. Zwei Minuten, los!'] },
      { art: 'halten', text: 'Halte das Atrium', x: 0, z: 0, r: 13, zeit: 60, wellen: [{ t: 3, n: 4, x: 37, z: -4 }, { t: 22, n: 4, x: -37, z: 4 }, { t: 40, n: 4, x: 37, z: 6 }], funk: ['Bombe ist aus. Aber die Aufzüge fahren wieder: Sie schicken alles hoch, was sie haben.'] },
      { art: 'geleit', text: 'Bring die Buchhalterin zum Westaufzug', wer: ['g1'], x: -34.5, z: 2, r: 5, funk: ['Das war der Letzte. Ein Aufzug wartet im Westen auf euch.'] },
    ],
  },
  {
    id: 'burg', n: 'Die Burg', map: 'herbsttal', art: 'Finale',
    text: 'Der Anführer der Miliz hat sich in der Burg verschanzt. Sein Hubschrauber steht auf der Wiese dahinter. Lass ihn nicht entkommen.',
    start: { x: -214, z: 46, yaw: 0.5 }, ausruestung: { att: {} },
    funk: ['Das ist er, der Mann hinter allem. Er sitzt im großen Haus der Burg.', 'Bei Alarm läuft er durch das Westtor zu seinem Hubschrauber. Vielleicht willst du den Weg vorher zumachen.'],
    alarmFunk: ['Er rennt zum Hubschrauber! Halt ihn auf!'],
    bau: (b) => { b.heli(-306, -118, 0.5, 0x23262a); b.sandbags(-262, -44, 5, 0.2, 1); b.sandbags(-250, -46, 4, -0.4, 1); },
    personen: { chef: { name: 'Anführer', figur: 'haendler', v: 0, weg: [[-276, -76], [-264, -84], [-258, -70]], waffe: 'pistole', flucht: [-303, -113], frist: 35 } },
    wachen: [
      { x: -242, z: -14, yaw: S }, { x: -262, z: -48, yaw: S }, { x: -250, z: -49, yaw: S, waffe: 'mg' }, { weg: [[-236, -20], [-256, -38], [-284, -36], [-262, -26]], n: 2 }, { x: -262, z: -62, yaw: S, n: 2 }, { weg: [[-248, -66], [-244, -84], [-262, -94], [-272, -72]], n: 2 }, { x: -278, z: -88, yaw: S, waffe: 'schrot' },
      { x: -290, z: -72, yaw: O }, { x: -299, z: -66, yaw: W }, { x: -300, z: -110, yaw: S }, { weg: [[-312, -110], [-296, -124], [-304, -104]] }, { x: -250, z: -96, yaw: N }, { x: -242, z: -72, yaw: W, waffe: 'dmr' },
    ],
    ziele: [
      { art: 'person', text: 'Schalte den Anführer aus', wer: ['chef'], suche: [-266, -78] },
      { art: 'halten', text: 'Halte den Burghof, bis der Hubschrauber kommt', x: -262, z: -72, r: 24, zeit: 90, wellen: [{ t: 4, n: 4, x: -250, z: -14 }, { t: 24, n: 4, x: -318, z: -70 }, { t: 46, n: 5, x: -254, z: -20 }, { t: 68, n: 4, x: -270, z: -134 }], funk: ['Er ist tot. Es ist vorbei, zumindest fast: Der Rest will dich nicht gehen lassen.', 'Halt durch, dein Abholer braucht noch anderthalb Minuten.'] },
      { art: 'abholung', text: 'Zum Hubschrauber auf der Nordwiese', x: -262, z: -136, yaw: -0.4, funk: [['pilot', 'Ich sehe die Burg. Komm auf die Wiese im Norden, ich warte nicht ewig!']] },
    ],
  },
];
export const missionVon = (id) => MISSIONEN.find((m) => m.id === id) || MISSIONEN[0];
