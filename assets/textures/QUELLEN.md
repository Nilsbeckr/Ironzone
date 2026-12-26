# Texturen

Alle Texturen in diesem Ordner stammen von [Poly Haven](https://polyhaven.com) und stehen unter **CC0** (gemeinfrei, keine Namensnennung nötig).
Je Oberfläche: Farbe (`_diff`), Normal-Map im OpenGL-Format (`_nor`) und Rauheit (`_rough`), jeweils 1024 × 1024 JPG.

| Oberfläche im Spiel | Poly-Haven-Name | Seite |
|---|---|---|
| plaster | white_rough_plaster | https://polyhaven.com/a/white_rough_plaster |
| brick | red_brick_03 | https://polyhaven.com/a/red_brick_03 |
| planks | weathered_brown_planks | https://polyhaven.com/a/weathered_brown_planks |
| adobe | clay_plaster | https://polyhaven.com/a/clay_plaster |
| concrete | concrete_wall_008 | https://polyhaven.com/a/concrete_wall_008 |
| roof | clay_roof_tiles_02 | https://polyhaven.com/a/clay_roof_tiles_02 |
| corrugated | corrugated_iron_02 | https://polyhaven.com/a/corrugated_iron_02 |
| rock | rock_boulder_dry | https://polyhaven.com/a/rock_boulder_dry |
| grass | leafy_grass | https://polyhaven.com/a/leafy_grass |
| dirt | park_dirt | https://polyhaven.com/a/park_dirt |
| sand | sand_01 | https://polyhaven.com/a/sand_01 |
| bark | pine_bark | https://polyhaven.com/a/pine_bark |
| gravel | gravel_floor_02 | https://polyhaven.com/a/gravel_floor_02 |
| paving | cobblestone_floor_08 | https://polyhaven.com/a/cobblestone_floor_08 |
| asphalt | asphalt_02 | https://polyhaven.com/a/asphalt_02 |
| forest | forest_ground_04 | https://polyhaven.com/a/forest_ground_04 |
| gunwood | wood_table_worn | https://polyhaven.com/a/wood_table_worn |

## Selbst gerechnet

`kies`, `erde`, `wald`, `wiese`, `schutt` und `fels` stammen aus `tools/blender/boden.py`: Jeder Stein, jede Nadel, jedes Blatt und jeder Halm ist einzeln in ein Höhenfeld gelegt, Farbe, Normale und Rauheit kommen aus demselben Feld. Neu rechnen: `bash tools/blender/rechne.sh boden.py kies assets/textures`.
