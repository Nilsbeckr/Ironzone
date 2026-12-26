// Bilder aller Waffen, Granaten und Aufsätze für assets/waffen neu aufnehmen (nach Änderungen an den Modellen). Mit laufendem Testserver:
//   python3 tools/kartentest.py --warte --ziel /tmp/bilder     Seite öffnen, dann in der Konsole: (await import('/tools/waffenbilder.js')).alle()
// Die Dateien landen im Ordner --ziel als waffen__<Name>.webp und gehören ohne den Vorsatz nach assets/waffen.
import { aufnahme, aufsatz, nade, waffe } from '../src/ui/icons.js';
import { WEAPONS } from '../src/combat/weapons.js';
import { ATT, SLOTS } from '../src/combat/attachments.js';

const schick = async (n, c, q) => { const b = await new Promise((r) => c.toBlob(r, 'image/webp', q)); await fetch('/__pruefung/waffen__' + n + '.webp', { method: 'POST', body: b }); return [n, b.size]; };
export async function alle(q = 0.88) {
  const L = [], B = {}; for (const id of Object.keys(WEAPONS)) L.push(await schick(id, B[id] = aufnahme(waffe(id), { fein: 2 }), q));
  for (const id of ['frag', 'smoke']) L.push(await schick(id, B[id] = aufnahme(nade(id), { fein: 2, nade: true }), q));
  for (const s of SLOTS) for (const id of Object.keys(ATT[s])) L.push(await schick(`${s}_${id}`, B[`${s}_${id}`] = aufsatz(s, id, 2), q));
  // Übersicht zum Ansehen
  const N = Object.keys(B), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 1600; c.height = Math.ceil(N.length / 5) * 136; x.fillStyle = '#14181d'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#9ab';
  N.forEach((n, i) => { const k = Math.min(300 / B[n].width, 118 / B[n].height); x.drawImage(B[n], (i % 5) * 320 + 10, Math.floor(i / 5) * 136 + 12, B[n].width * k, B[n].height * k); x.fillText(n, (i % 5) * 320 + 12, Math.floor(i / 5) * 136 + 12); });
  await fetch('/__pruefung/waffen_uebersicht.jpg', { method: 'POST', body: await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)) }); return L;
}
