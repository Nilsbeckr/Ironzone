#!/bin/bash
# Schreibfehler in allen Spiel- und Werkzeugdateien suchen (ohne Node, mit dem JavaScriptCore von macOS):  bash tools/pruefen.sh
cd "$(dirname "$0")/.." || exit 1
J=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
"$J" -e 'for (const f of arguments) { try { checkModuleSyntax(readFile(f)); } catch (e) { print(f + ": " + e + " (Zeile " + (e.line || "?") + ")"); } } print("geprüft: " + arguments.length);' -- $(find src tools -name "*.js" -o -name "*.mjs")
