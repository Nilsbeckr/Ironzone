// Grundkörper der Figur (mm), je Baugruppe im Koordinatensystem ihres Gelenks: x rechts, y oben, -z vorn. Kleidung und Ausrüstung bauen darauf auf.
import { SU, U, cone, both, clamp } from '../sdf.mjs';
import { schlauch } from '../stoff.mjs';
/** Rumpf ab Taille (Ursprung = Taille) mit Schulteransatz und Trapezmuskel */
export const rumpf = SU(34, schlauch([[-110, 150, 104, 4], [-60, 166, 114, 3], [40, 170, 114, 0], [150, 182, 119, -3], [255, 194, 125, -5], [335, 196, 122, 0], [395, 176, 108, 7], [436, 140, 92, 11], [472, 96, 76, 12], [505, 72, 66, 9], [540, 64, 61, 4]], { p: 2.45, r: 14 }), both(cone([96, 420, 12], [180, 430, 17], 72, 64)));
/** Becken (Ursprung = Beckenmitte) mit Beinansätzen */
export const becken = SU(26, schlauch([[-96, 118, 88, 4], [-52, 168, 116, 8], [10, 180, 121, 7], [66, 173, 117, 3], [120, 166, 113, 2]], { p: 2.35, r: 16 }), both(cone([100, -30, 3], [103, -96, 2], 88, 84)));
export const oberschenkel = schlauch([[-486, 58, 62, 2], [-452, 66, 73, 0], [-400, 69, 77, 2], [-300, 76, 86, 5], [-180, 86, 97, 5], [-70, 92, 104, 4], [0, 92, 103, 4], [46, 82, 92, 4], [78, 56, 62, 4], [92, 24, 26, 4]], { p: 2.15, r: 12 });
export const unterschenkel = schlauch([[-318, 50, 56, 5], [-296, 63, 69, 6], [-268, 72, 79, 9], [-200, 73, 83, 13], [-120, 70, 81, 12], [-50, 67, 77, 5], [0, 68, 76, 0], [40, 60, 67, 0], [66, 40, 46, 0], [78, 16, 18, 0]], { p: 2.1, r: 10 });
export const oberarm = schlauch([[-326, 38, 40, 0], [-296, 51, 54, 1], [-210, 55, 58, 2], [-120, 60, 63, 1], [-40, 65, 69, 0], [6, 66, 70, 0], [36, 58, 61, 0], [58, 38, 40, 0], [68, 15, 15, 0]], { p: 2.1, r: 10 });
/** schlanke Arme der Soldaten (gleiche Gelenke): erst der Stoff trägt auf */
export const oberarmS = schlauch([[-326, 34, 36, 0], [-296, 45, 48, 1], [-210, 48, 52, 2], [-120, 53, 57, 1], [-40, 58, 62, 0], [6, 59, 63, 0], [36, 52, 55, 0], [58, 36, 38, 0], [68, 15, 15, 0]], { p: 2.1, r: 10 });
export const unterarmS = schlauch([[-262, 35, 32, 0], [-232, 37, 35, 0], [-160, 41, 41, 1], [-80, 47, 48, 2], [-10, 47, 49, 1], [28, 41, 42, 0], [48, 25, 27, 0], [55, 10, 10, 0]], { p: 2.15, r: 8 });
export const unterarm = schlauch([[-262, 37, 33, 0], [-232, 41, 38, 0], [-160, 47, 47, 1], [-80, 53, 54, 2], [-10, 53, 55, 1], [28, 45, 47, 0], [48, 26, 28, 0], [55, 10, 10, 0]], { p: 2.15, r: 8 });
