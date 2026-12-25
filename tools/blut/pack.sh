#!/bin/bash
# baut assets/blut/<art>.webp:  bash tools/blut/pack.sh spritzer|flecken <Arbeitsordner>
set -e; cd "$(dirname "$0")/../.."; PY=/Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13; A=$1; T=$2/blut_$A
PYTHONDONTWRITEBYTECODE=1 nice -n 15 $PY tools/blut/blut.py $A $T
magick ${T}_r.pgm ${T}_g.pgm \( -size "$(magick identify -format '%wx%h' ${T}_r.pgm)" xc:black \) -set colorspace sRGB -combine ${T}_a.pgm -alpha off -compose CopyOpacity -composite -define webp:exact=true -define webp:alpha-quality=92 -quality 88 assets/blut/$A.webp; ls -la assets/blut/$A.webp
