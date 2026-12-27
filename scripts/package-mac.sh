#!/usr/bin/env bash
# Run after `tauri build --bundles app,dmg` on macOS.
# Packages standardized .dmg and native .pkg installers into ./dist/.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET_TRIPLE=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)
      TARGET_TRIPLE="${2:-}"
      shift 2
      ;;
    *)
      echo "Unbekannte Option: $1" >&2
      exit 1
      ;;
  esac
done

CONFIG_PATH="$ROOT/src-tauri/tauri.conf.json"
PRODUCT_NAME="$(node -e "const c = require(process.argv[1]); console.log(c.productName)" "$CONFIG_PATH")"
VERSION="$(node -e "const c = require(process.argv[1]); console.log(c.version)" "$CONFIG_PATH")"
IDENTIFIER="$(node -e "const c = require(process.argv[1]); console.log(c.identifier)" "$CONFIG_PATH")"
MIN_MACOS="$(node -e "const c = require(process.argv[1]); console.log(c.bundle?.macOS?.minimumSystemVersion || '11.0')" "$CONFIG_PATH")"

TARGET_DIR="$(cargo metadata --manifest-path "$ROOT/src-tauri/Cargo.toml" --offline --locked --format-version 1 --no-deps | node -e "const d = JSON.parse(require('fs').readFileSync(0, 'utf8')); console.log(d.target_directory)")"

if [[ -n "$TARGET_TRIPLE" ]]; then
  BUNDLE_ROOT="$TARGET_DIR/$TARGET_TRIPLE/release/bundle"
  case "$TARGET_TRIPLE" in
    aarch64-apple-darwin) ARCH_LABEL="arm64" ;;
    x86_64-apple-darwin) ARCH_LABEL="x64" ;;
    universal-apple-darwin) ARCH_LABEL="universal" ;;
    *) ARCH_LABEL="$TARGET_TRIPLE" ;;
  esac
else
  BUNDLE_ROOT="$TARGET_DIR/release/bundle"
  HOST_ARCH="$(uname -m)"
  if [[ "$HOST_ARCH" == "arm64" ]]; then
    ARCH_LABEL="arm64"
  else
    ARCH_LABEL="x64"
  fi
fi

APP_BUNDLE="$BUNDLE_ROOT/macos/$PRODUCT_NAME.app"
DMG_DIR="$BUNDLE_ROOT/dmg"

if [[ ! -d "$APP_BUNDLE" ]]; then
  echo "Fehler: .app-Bundle nicht gefunden unter: $APP_BUNDLE" >&2
  exit 1
fi

DMG_SOURCE="$(find "$DMG_DIR" -maxdepth 1 -name '*.dmg' -print -quit 2>/dev/null || true)"
if [[ -z "$DMG_SOURCE" || ! -f "$DMG_SOURCE" ]]; then
  echo "Fehler: .dmg-Bundle nicht gefunden unter: $DMG_DIR" >&2
  exit 1
fi

DIST_DIR="$ROOT/dist"
WORK_DIR="$DIST_DIR/macos-pkg"
mkdir -p "$DIST_DIR" "$WORK_DIR"
rm -rf "$WORK_DIR"/*

SAFE_NAME="${PRODUCT_NAME// /-}"
OUT_DMG="$DIST_DIR/${SAFE_NAME}-${VERSION}-${ARCH_LABEL}.dmg"
OUT_PKG="$DIST_DIR/${SAFE_NAME}-${VERSION}-${ARCH_LABEL}.pkg"

cp -f "$DMG_SOURCE" "$OUT_DMG"
echo "DMG erstellt: $OUT_DMG"

# Build component .pkg installing the .app into /Applications
COMPONENT_PKG="$WORK_DIR/component.pkg"
COMPONENT_PLIST="$WORK_DIR/component.plist"
PAYLOAD_DIR="$WORK_DIR/payload"
mkdir -p "$PAYLOAD_DIR"
cp -a "$APP_BUNDLE" "$PAYLOAD_DIR/"

pkgbuild --analyze --root "$PAYLOAD_DIR" "$COMPONENT_PLIST" >/dev/null
# Prevent Installer.app from relocating the bundle to an arbitrary existing copy
/usr/libexec/PlistBuddy -c "Set :0:BundleIsRelocatable false" "$COMPONENT_PLIST" >/dev/null 2>&1 || true

pkgbuild \
  --root "$PAYLOAD_DIR" \
  --component-plist "$COMPONENT_PLIST" \
  --install-location "/Applications" \
  --identifier "$IDENTIFIER" \
  --version "$VERSION" \
  "$COMPONENT_PKG" >/dev/null

# Prepare welcome and license resources for productbuild
RES_DIR="$WORK_DIR/resources"
mkdir -p "$RES_DIR"
cp "$ROOT/LICENSE.txt" "$RES_DIR/LICENSE.txt"

cat > "$RES_DIR/welcome.html" <<EOF
<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif; font-size: 13px; line-height: 1.5; color: #1d1d1f; margin: 16px; }
    h1 { font-size: 18px; margin-bottom: 8px; }
    p { margin: 8px 0; }
    .meta { color: #515154; font-size: 12px; }
  </style>
</head>
<body>
  <h1>${PRODUCT_NAME} ${VERSION}</h1>
  <p>Dieser Installer installiert <strong>${PRODUCT_NAME}</strong> im Ordner <code>/Programme</code> (<code>/Applications</code>).</p>
  <p>DB Studio Pro ist ein lokales Open-Source Visual Full-Stack Development Studio für relationale Datenbanken, Formulare, Berichte, Access-/Excel-Migration und Quellcode-Generierung.</p>
  <p class="meta">Architektur: ${ARCH_LABEL} · macOS ${MIN_MACOS}+ · Lizenz: Apache-2.0</p>
</body>
</html>
EOF

DIST_XML="$WORK_DIR/distribution.xml"
HOST_ARCH_ATTR=""
if [[ "$ARCH_LABEL" == "arm64" ]]; then
  HOST_ARCH_ATTR=' hostArchitectures="arm64"'
elif [[ "$ARCH_LABEL" == "x64" ]]; then
  HOST_ARCH_ATTR=' hostArchitectures="x86_64"'
elif [[ "$ARCH_LABEL" == "universal" ]]; then
  HOST_ARCH_ATTR=' hostArchitectures="arm64,x86_64"'
fi

cat > "$DIST_XML" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<installer-gui-script minSpecVersion="2">
  <title>${PRODUCT_NAME} ${VERSION}</title>
  <welcome file="welcome.html" mime-type="text/html" />
  <license file="LICENSE.txt" mime-type="text/plain" />
  <options customize="never" require-scripts="false"${HOST_ARCH_ATTR} />
  <domains enable_localSystem="true" enable_currentUserHome="false" enable_anywhere="false" />
  <volume-check>
    <allowed-os-versions>
      <os-version min="${MIN_MACOS}" />
    </allowed-os-versions>
  </volume-check>
  <choices-outline>
    <line choice="default">
      <line choice="${IDENTIFIER}" />
    </line>
  </choices-outline>
  <choice id="default" />
  <choice id="${IDENTIFIER}" visible="false">
    <pkg-ref id="${IDENTIFIER}" />
  </choice>
  <pkg-ref id="${IDENTIFIER}" version="${VERSION}" onConclusion="none">component.pkg</pkg-ref>
</installer-gui-script>
EOF

PRODUCTBUILD_ARGS=(
  --distribution "$DIST_XML"
  --resources "$RES_DIR"
  --package-path "$WORK_DIR"
)

if [[ -n "${APPLE_INSTALLER_IDENTITY:-}" ]]; then
  PRODUCTBUILD_ARGS+=(--sign "$APPLE_INSTALLER_IDENTITY")
fi

productbuild "${PRODUCTBUILD_ARGS[@]}" "$OUT_PKG" >/dev/null
echo "PKG erstellt: $OUT_PKG"

# Clean up intermediate staging files
rm -rf "$WORK_DIR"

# Verify outputs
hdiutil verify "$OUT_DMG" >/dev/null
echo "Verifiziert: $OUT_DMG ($(du -h "$OUT_DMG" | awk '{print $1}'))"
echo "Verifiziert: $OUT_PKG ($(du -h "$OUT_PKG" | awk '{print $1}'))"
