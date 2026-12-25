import INDEX from './forms/index.js';
import { loadForms } from '../../core/forms.js';

// Verschmolzene Waffenkörper (Gehäuse, Griffe, Schäfte): Definitionen in tools/formen/*.mjs, Maße in mm, z = Abstand von der Mündung, y = Höhe über der Laufachse
const F = await loadForms(INDEX, new URL('./forms/', import.meta.url), 1000);
/** Geometrie einer Form in Metern; lod = grobe Stufe für entfernte Waffen */
export const formGeo = F.geo;
