#!/bin/bash
# Baut Häkchen.app. Braucht nur die Xcode-Kommandozeilentools: xcode-select --install
#   ./build.sh            baut nach macos/build/Häkchen.app
#   ./build.sh --install  kopiert die App zusätzlich nach /Programme
set -euo pipefail
cd "$(dirname "$0")"
APP="build/Häkchen.app"
rm -rf build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" build/obj

# Für Apple-Chips und Intel-Macs
for arch in arm64 x86_64; do
  swiftc -O -target "$arch-apple-macos12.0" -o "build/obj/Haekchen-$arch" main.swift \
    -framework Cocoa -framework WebKit -framework Carbon -framework ServiceManagement -framework UserNotifications
done
lipo -create build/obj/Haekchen-arm64 build/obj/Haekchen-x86_64 -output "$APP/Contents/MacOS/Haekchen"
cp Info.plist "$APP/Contents/Info.plist"

# App-Symbol aus AppIcon.png (1024 × 1024)
ICONSET=build/AppIcon.iconset
mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s AppIcon.png --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) AppIcon.png --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$APP/Contents/Resources/AppIcon.icns"

# Ad-hoc signieren, damit macOS die App auf diesem Mac startet
codesign --force --sign - "$APP"
echo "Fertig: macos/$APP"

if [ "${1:-}" = "--install" ]; then
  pkill -x Haekchen 2>/dev/null || true
  rm -rf "/Applications/Häkchen.app"
  ditto "$APP" "/Applications/Häkchen.app"
  open "/Applications/Häkchen.app"
  echo "Installiert in /Programme und gestartet."
fi
