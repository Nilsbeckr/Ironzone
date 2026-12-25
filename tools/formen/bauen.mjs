// Aufruf über tools/formen.py: baut alle Formen einer Definitionsdatei, gibt sie als JSON nach stdout, Protokoll nach stderr.
import { build } from './sdf.mjs';
const { default: forms } = await import('./' + globalThis.ARGS[0] + '.mjs');
const [, teil = 0, von = 1, nur = ''] = globalThis.ARGS, out = {}, W = nur ? nur.split(',') : null; for (const [name, F] of Object.entries(forms).filter(([n]) => !W || W.includes(n)).filter((e, i) => i % von === teil)) { const r = build(name, F); printErr(r.log); out[name] = { hi: r.hi, lo: r.lo }; if (F.m) out[name].m = F.m; }
out._ = Object.keys(forms);
print('FORMEN' + JSON.stringify(out));
