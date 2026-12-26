#!/bin/bash
# Blender-Skripte schonend starten: immer nur EINE Rechnung gleichzeitig, niedrige Priorität.  bash tools/blender/rechne.sh berge.py alpen <Ziel> …
cd "$(dirname "$0")/../.." || exit 1
SPERRE=/tmp/ironzone-blender.sperre
if ! mkdir "$SPERRE" 2>/dev/null; then
  if [ -f "$SPERRE/pid" ] && kill -0 "$(cat "$SPERRE/pid")" 2>/dev/null; then echo "Blender rechnet schon – erst abwarten."; exit 1; fi
  mkdir -p "$SPERRE"
fi
echo $$ > "$SPERRE/pid"; trap 'rm -f "$SPERRE/pid"; rmdir "$SPERRE"' EXIT
F=$1; shift; nice -n 15 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup -t 5 --python "tools/blender/$F" -- "$@" 2>&1 | grep --line-buffered -v "^Fra\|^$\|Saved\|Time:\|^Blender \|quit"
