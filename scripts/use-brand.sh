#!/usr/bin/env bash
# Makes the app one church's app: copies brands/<brand> to brand/ (the graphics the app shows), its icons to
# src-tauri/icons, and puts its name and id in src-tauri/tauri.conf.json.
#   bash scripts/use-brand.sh anz     (or mgs)
# GitHub runs this before each build (see .github/workflows/build.yml).
set -euo pipefail
b="${1:?brand: anz or mgs}"
cd "$(dirname "$0")/.."
[ -f "brands/$b/brand.json" ] || { echo "no brands/$b"; exit 1; }
rm -rf brand src-tauri/icons
mkdir -p brand src-tauri/icons
cp -R "brands/$b/gfx" brand/gfx
cp "brands/$b/brand.json" brand/brand.json
cp brands/"$b"/icons/* src-tauri/icons/
val() { perl -ne 'print $1 if /"'"$1"'"\s*:\s*"([^"]*)"/' "brands/$b/brand.json"; }
app="$(val app)"; id="$(val identifier)"; pub="$(val publisher)"
perl -pi -e 's/("productName"\s*:\s*")[^"]*/${1}'"$app"'/; s/("identifier"\s*:\s*")[^"]*/${1}'"$id"'/; s/("publisher"\s*:\s*")[^"]*/${1}'"$pub"'/' src-tauri/tauri.conf.json
echo "brand: $app ($id)"
