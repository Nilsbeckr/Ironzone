import { buildVillage } from './village.js';
import { buildForest } from './forest.js';
import { buildHarbor } from './harbor.js';
import { buildDesert } from './desert.js';
import { buildRange } from './range.js';
import { buildIsland } from './island.js';
import { buildProvinz } from './provinz.js';
import { buildHerbsttal } from './herbsttal.js';
import { buildIndustrie } from './industrie.js';
import { buildPass } from './pass.js';
import { buildHorror } from './horror.js';
import { buildBuero } from './buero.js';

/** Kartenverzeichnis. himmel: Foto aus assets/sky, berge: Rundbild aus assets/berge (sonst 'alpen') – beide werden nur für die gewählte Karte geladen */
export const MAPS = [
  { id: 'village', himmel: 'kloofendal_48d_partly_cloudy', name: 'Hügeldorf', desc: 'Dorf im Tal, Hügel & Wälder', build: buildVillage, thumb: 'linear-gradient(160deg,#8fbce8 0%,#cfe3ff 35%,#6f9a42 36%,#4f7a32 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'forest', himmel: 'kloofendal_38d_partly_cloudy', name: 'Waldfront', desc: 'Dichter Wald, Bach, Schützengräben', build: buildForest, thumb: 'linear-gradient(160deg,#7fa7c9 0%,#c9d6d8 30%,#3f6b2c 31%,#2a4a1e 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'harbor', himmel: 'kloofendal_38d_partly_cloudy', name: 'Hafen', desc: 'Container, Lagerhalle, Kran, Pier', build: buildHarbor, thumb: 'linear-gradient(160deg,#86b2dc 0%,#d6e2ea 35%,#8d8d86 36%,#2f6f8f 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'desert', himmel: 'kloofendal_43d_clear', berge: 'wueste', name: 'Wüstenstadt', desc: 'Lehmhäuser, Oase, offene Wüste', build: buildDesert, thumb: 'linear-gradient(160deg,#7fb3e0 0%,#f0dfc0 35%,#e0c48e 36%,#c29a68 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'industrie', himmel: 'kloofendal_38d_partly_cloudy', name: 'Industriepark', desc: 'Werkshallen, Gleise, Tanklager, Schornstein', build: buildIndustrie, thumb: 'linear-gradient(160deg,#8aa6c0 0%,#d2d8dc 35%,#7e7058 36%,#5e5a4e 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'pass', himmel: 'kloofendal_48d_partly_cloudy', name: 'Gebirgspass', desc: 'Passstraße, Grenzposten, Kapelle, Burgruine', build: buildPass, thumb: 'linear-gradient(160deg,#86b4e2 0%,#dce8f2 30%,#8d8981 31%,#648a3c 100%)', modes: ['conquest', 'tdm', 'ffa', 'monster'] },
  { id: 'insel', himmel: 'sunflowers', name: 'Insel Sturmhaken', desc: 'Große Insel für Battle Royale: Stadt, Kaserne, Flugfeld, Hafen, Wälder', build: buildIsland, thumb: 'radial-gradient(ellipse 60% 70% at 52% 56%,#4a7330 0 40%,#6f9a42 40% 52%,#d9c896 52% 60%,#3a86a8 60% 72%,#2f6f8f 72%)', modes: ['br', 'monster'] },
  { id: 'provinz', himmel: 'kloofendal_43d_clear', berge: 'wueste', name: 'Wüstenprovinz', desc: 'Oasenstadt, Ölfeld, Raffinerie, Flugplatz, Tempelruine, Wadi und Tafelberge', build: buildProvinz, thumb: 'radial-gradient(ellipse 70% 60% at 48% 56%,#c4aa84 0 14%,#7e9444 14% 18%,#e0c48e 18% 60%,#c29a68 60% 80%,#9e6c42 80%)', modes: ['br', 'monster'] },
  { id: 'herbsttal', himmel: 'kloofendal_48d_partly_cloudy', name: 'Herbsttal', desc: 'Flusstal im Herbst: Kleinstadt, Staumauer, Burg, Bahnhof, Kloster, Bergdorf', build: buildHerbsttal, thumb: 'linear-gradient(160deg,#86a8cc 0%,#e6dcc8 30%,#b5622a 31%,#c8962e 55%,#7c923e 56%,#37606a 100%)', modes: ['br', 'monster'] },
  { id: 'horror', name: 'Horrorwald', desc: 'Toter Wald bei Nacht: Friedhof, Kapellenruine, Sumpf', build: buildHorror, thumb: 'linear-gradient(160deg,#0b0f16 0%,#1a2230 38%,#2b2a1d 39%,#12140d 100%)', modes: ['monster'] },
  { id: 'buero', himmel: 'kloofendal_43d_clear', name: 'Bürohochhaus', innen: true, desc: 'Zwölfte Etage: Großraumbüros, Glaswände, Atrium, Dachterrasse über der Stadt', build: buildBuero, thumb: 'linear-gradient(160deg,#a9bccb 0%,#e6ebee 40%,#7c8488 41%,#4a5156 100%)', modes: ['conquest', 'tdm', 'ffa'] },
  { id: 'range', himmel: 'kloofendal_43d_clear', name: 'Schießhalle', innen: true, desc: 'Elf Bahnen bis 300 m mit Trefferanzeige, Materialproben, Fallplatten', build: buildRange, thumb: 'linear-gradient(160deg,#86b8e6 0%,#e2ecf2 35%,#77a048 36%,#9a8a62 100%)', modes: ['range'] },
];
