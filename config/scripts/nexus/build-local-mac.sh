#!/usr/bin/env bash
# Corner (formerly NeXus): local macOS build signed with the Mac's Apple Development certificate.
# Why: macOS remembers keychain access ("orca Safe Storage") and folder permissions by Team ID.
# A self-signed or ad-hoc build changes identity on every build, so macOS asks for the password again.
# Usage: config/scripts/nexus/build-local-mac.sh [output-dir]   (default: dist/nexus-local)
set -euo pipefail
cd "$(dirname "$0")/../../.."

OUT_DIR="${1:-dist/nexus-local}"
IDENTITY="${NEXUS_SIGN_IDENTITY:-$(security find-identity -v -p codesigning | sed -n 's/^ *[0-9]*) [0-9A-F]\{40\} "\(Apple Development: [^"]*\)"$/\1/p' | head -1)}"
if [ -z "$IDENTITY" ]; then
  echo "No 'Apple Development' signing certificate found. Sign in to Xcode with your Apple ID once to create it." >&2
  exit 1
fi
echo "Signing with: $IDENTITY"

export CSC_NAME="$IDENTITY"
export CARGO_PROFILE_RELEASE_BUILD_OVERRIDE_STRIP=none
pnpm run build
pnpm run ensure:electron-runtime
node config/scripts/native-build/macos/build-freefall-macos.mjs --with-brain
pnpm exec electron-builder --config config/electron-builder.config.cjs --mac dir --arm64 \
  --config.directories.output="$OUT_DIR"

APP="$OUT_DIR/mac-arm64/Corner.app"
codesign --verify --deep --strict "$APP"
codesign -dv "$APP" 2>&1 | grep -E '^(Authority|TeamIdentifier)=' | head -2
