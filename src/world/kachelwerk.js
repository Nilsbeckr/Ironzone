// Hintergrundfaden für die berechneten Oberflächen: [Auftrag, Nummer der Oberfläche] hinein, [Auftrag, fertige Kachel] heraus
import { kachel } from './kacheln.js';
onmessage = (e) => { const k = kachel(e.data[1]); postMessage([e.data[0], k], [k.a.buffer, k.b.buffer]); };
