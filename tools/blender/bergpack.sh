#!/bin/bash
# Bergbilder fürs Spiel packen (ImageMagick): bash tools/blender/bergpack.sh <alpen|wueste> <Ordner mit den gerechneten Bildern>
# <art>_farbe.webp = Farbe mit Deckung; <art>_licht.webp = drei Streifen übereinander: Sonne (Wurzel), Himmel (Wurzel), Entfernung (Wurzel, 0…8 km), je mal Deckung
cd "$(dirname "$0")/../.." || exit 1; a=$1; O=$2; Z=assets/berge; mkdir -p $Z
magick $O/${a}_a.png -quality 88 -define webp:alpha-quality=95 -define webp:method=6 $Z/${a}_farbe.webp
magick $O/${a}_a.png -alpha extract $O/m.png
for t in s h; do magick $O/${a}_$t.png -alpha off -colorspace Gray -set colorspace sRGB -evaluate Pow 0.5 $O/m.png -compose multiply -composite $O/$t.png; done
magick $O/${a}_d.png -alpha off -set colorspace sRGB -colorspace Gray $O/m.png -compose multiply -composite $O/d.png
magick $O/s.png $O/h.png $O/d.png -append -quality 90 -define webp:method=6 $Z/${a}_licht.webp
ls -la $Z; magick $O/s.png $O/h.png $O/d.png -append -format "%wx%h Mittel %[fx:mean] Max %[fx:maxima]\n" info:
