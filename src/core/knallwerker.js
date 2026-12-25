// Nebenprozess: rechnet alle Schuss- und Explosionsklänge aus knall.js, ohne dass das Bild stockt
import { synthKnall, KNALL, EXPLOSION } from './knall.js';
onmessage = ({ data: { sr } }) => {
  const senden = (prof, nr, weit) => { const [L, R] = synthKnall(sr, prof, nr, weit); postMessage({ prof, weit, L, R }, [L.buffer, R.buffer]); };
  for (const p of [...Object.keys(KNALL), ...Object.keys(EXPLOSION)]) { for (let i = 0; i < (EXPLOSION[p] ? 2 : 4); i++) senden(p, i, false); for (let i = 0; i < 2; i++) senden(p, i, true); }
  postMessage({ ende: true });
};
