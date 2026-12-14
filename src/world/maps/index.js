import { buildVillage } from './village.js';
import { buildForest } from './forest.js';
import { buildHarbor } from './harbor.js';
import { buildDesert } from './desert.js';
import { buildRange } from './range.js';
import { buildIsland } from './island.js';
import { buildIndustrie } from './industrie.js';
import { buildPass } from './pass.js';
import { buildHorror } from './horror.js';

/** Kartenverzeichnis */
export const MAPS = [
  { id: 'village', name: 'Hügeldorf', desc: 'Dorf im Tal, Hügel & Wälder', build: buildVillage, thumb: 'linear-gradient(160deg,#8fbce8 0%,#cfe3ff 35%,#6f9a42 36%,#4f7a32 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'forest', name: 'Waldfront', desc: 'Dichter Wald, Bach, Schützengräben', build: buildForest, thumb: 'linear-gradient(160deg,#7fa7c9 0%,#c9d6d8 30%,#3f6b2c 31%,#2a4a1e 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'harbor', name: 'Hafen', desc: 'Container, Lagerhalle, Kran, Pier', build: buildHarbor, thumb: 'linear-gradient(160deg,#86b2dc 0%,#d6e2ea 35%,#8d8d86 36%,#2f6f8f 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'desert', name: 'Wüstenstadt', desc: 'Lehmhäuser, Oase, offene Wüste', build: buildDesert, thumb: 'linear-gradient(160deg,#7fb3e0 0%,#f0dfc0 35%,#e0c48e 36%,#c29a68 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'industrie', name: 'Industriepark', desc: 'Werkshallen, Gleise, Tanklager, Schornstein', build: buildIndustrie, thumb: 'linear-gradient(160deg,#8aa6c0 0%,#d2d8dc 35%,#7e7058 36%,#5e5a4e 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'pass', name: 'Gebirgspass', desc: 'Passstraße, Grenzposten, Kapelle, Burgruine', build: buildPass, thumb: 'linear-gradient(160deg,#86b4e2 0%,#dce8f2 30%,#8d8981 31%,#648a3c 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'insel', name: 'Insel Sturmhaken', desc: 'Große Insel für Battle Royale: Stadt, Kaserne, Flugfeld, Hafen, Wälder', build: buildIsland, thumb: 'radial-gradient(ellipse 60% 70% at 52% 56%,#4a7330 0 40%,#6f9a42 40% 52%,#d9c896 52% 60%,#3a86a8 60% 72%,#2f6f8f 72%)', modes: ['br', 'monster'] },
  { id: 'horror', name: 'Horrorwald', desc: 'Toter Wald bei Nacht: Friedhof, Kapellenruine, Sumpf', build: buildHorror, thumb: 'linear-gradient(160deg,#0b0f16 0%,#1a2230 38%,#2b2a1d 39%,#12140d 100%)', modes: ['monster'] },
  { id: 'range', name: 'Schießstand', desc: 'Ballistik testen: 25–500 m, Durchschuss', build: buildRange, thumb: 'linear-gradient(160deg,#86b8e6 0%,#e2ecf2 35%,#77a048 36%,#9a8a62 100%)', modes: ['range'] },
];
