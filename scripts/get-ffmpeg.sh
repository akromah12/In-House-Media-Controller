#!/usr/bin/env bash
# Puts ffmpeg (used by Stream, to go live) in src-tauri/binaries, where the build puts it into the app, next to it.
#   Windows: the gyan.dev "essentials" release build.
#   Mac:     Martin Riedl's release builds for Apple Silicon and Intel, joined into one universal file.
# Each download is checked against the checksum its site gives. Run by the build (.github/workflows/build.yml);
# to build on your own computer, run it once first: bash scripts/get-ffmpeg.sh
set -euo pipefail
cd "$(dirname "$0")/.."
out=src-tauri/binaries
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

fetch() {  # url file: download, and check it against url.sha256
  curl -fsSL --retry 3 -o "$2" "$1"
  local want got
  want=$(curl -fsSL --retry 3 "$1.sha256" | tr -d '\r\n ' | cut -c1-64)
  got=$( (sha256sum "$2" 2>/dev/null || shasum -a 256 "$2") | cut -d' ' -f1)
  if [ "$want" != "$got" ]; then echo "ffmpeg: $1 does not match its checksum" >&2; exit 1; fi
}

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    fetch https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip "$tmp/ff.zip"
    7z x -y -o"$tmp/x" "$tmp/ff.zip" >/dev/null
    cp "$(find "$tmp/x" -name ffmpeg.exe | head -1)" "$out/ffmpeg-x86_64-pc-windows-msvc.exe"
    ;;
  Darwin)
    page=$(curl -fsSL --retry 3 https://ffmpeg.martin-riedl.de/)
    for arch in arm64 amd64; do
      p=$(printf '%s' "$page" | grep -oE "download/macos/$arch/[0-9]+_[0-9.]+/ffmpeg.zip" | sort -u -t/ -k4 -n | tail -1)
      if [ -z "$p" ]; then echo "ffmpeg: no Mac $arch release build found" >&2; exit 1; fi
      fetch "https://ffmpeg.martin-riedl.de/$p" "$tmp/$arch.zip"
      mkdir -p "$tmp/$arch" && unzip -q -o "$tmp/$arch.zip" -d "$tmp/$arch"
    done
    cp "$tmp/arm64/ffmpeg" "$out/ffmpeg-aarch64-apple-darwin"
    cp "$tmp/amd64/ffmpeg" "$out/ffmpeg-x86_64-apple-darwin"
    lipo -create -output "$out/ffmpeg-universal-apple-darwin" "$out/ffmpeg-aarch64-apple-darwin" "$out/ffmpeg-x86_64-apple-darwin"
    chmod +x "$out"/ffmpeg-*
    ;;
  *) echo "ffmpeg: this script is for the Windows and Mac builds" >&2; exit 1 ;;
esac
ls -l "$out"
