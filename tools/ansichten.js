// Feste Kameras je Karte für Vergleichsbilder (tools/pruefung.js, tools/kartentest.py): immer derselbe Blick, damit man vorher und nachher nebeneinanderlegen kann.
//   [Name, [x, z, Augenhöhe über Grund], [x, z, Zielhöhe über Grund], Blickwinkel in Grad, Extras?]     Extras: { waffe: true } = Ego-Waffe sichtbar, { bots: [[x, z, Blick, Haltung?], …] }
export const ANSICHTEN = {
  village: [
    ['platz', [-15, -1.4, 1.65], [6, 2.6, 1.5], 70, { bots: [[-6.5, 3.2, 1.2], [-1.5, -5.5, -0.4], [6.8, 5.4, 2.4, 'crouch']] }],
    ['strasse', [-24, 0.6, 1.65], [-50, 1.6, 2.4], 66, { waffe: true, bots: [[-32, -2.4, 1.5], [-37, 4.6, 1.2]] }],
    ['huegel', [52, -39, 1.7], [0, 4, 3], 62],
    ['wand', [-30.9, -4.4, 1.6], [-33.6, -6.4, 1.35], 60],
    ['wiese', [-70, 20, 1.1], [-62, 46, 1.2], 66],
    ['steinbruch', [37, 47, 1.7], [57, 70, 2.5], 66],
    ['haus', [-43.6, -8.2, 1.6], [-41, -12.4, 1.1], 74],
  ],
};
