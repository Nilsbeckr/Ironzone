# Fremde Programmteile

| Ordner | Was | Version | Lizenz | Herkunft |
|---|---|---|---|---|
| `three/` | Three.js: `three.module.js` und die benutzten Zusatzmodule (`addons/`, unverändert aus `examples/jsm`) | 0.170.0 | MIT (`three/LICENSE`) | npm-Paket `three@0.170.0` |

Früher kamen diese Dateien bei jedem Start von einem CDN. Jetzt liegen sie bei: Das Spiel startet ohne Internet und kann nicht mehr
an einem Ausfall des CDN hängen bleiben. Neue Zusatzmodule müssen hier samt den Dateien, die sie selbst einbinden, dazugelegt werden
(`python3 tools/pruefen.py` meldet fehlende).
