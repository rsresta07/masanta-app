#!/usr/bin/env bash
# Builds the app you install on an Android phone: dist/masanta.apk
# Needs a JDK 17 and the Android SDK; set JAVA_HOME and ANDROID_HOME when yours are elsewhere.
set -euo pipefail
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-$HOME/Android/jdk-17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"

# android/ is made from app.json and the packages. It is not kept in git and never edited by hand.
# prebuild also rewrites the "android" and "ios" scripts in package.json, so that file is put back.
kept="$(mktemp)"
cp package.json "$kept"
trap 'cp "$kept" package.json; rm -f "$kept"' EXIT
CI=1 npx expo prebuild --platform android --no-install
cp "$kept" package.json
# Gradle, Kotlin and the C++ compiler take every core they see, which freezes the computer.
# Show them half, at low priority. "BUILD_CORES=8" gives them more.
cores="${BUILD_CORES:-$(( ($(getconf _NPROCESSORS_ONLN) + 1) / 2 ))}"
limit=(nice -n 10)
if command -v taskset >/dev/null; then limit+=(taskset -c "0-$((cores - 1))"); fi
# Only the kind of processor phones have; "ARCH=x86_64" is for an emulator.
(cd android && "${limit[@]}" ./gradlew --no-daemon assembleRelease -PreactNativeArchitectures="${ARCH:-arm64-v8a}")
mkdir -p dist
built=android/app/build/outputs/apk/release/app-release.apk
apk=dist/masanta.apk
keys="${SIGNING_DIR:-$HOME/.budget-predictor-signing}"
if [ -e "$keys/release.jks" ]; then
  tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
  "$tools/apksigner" sign --ks "$keys/release.jks" --ks-pass "file:$keys/password.txt" --out "$apk" "$built"
  rm -f "$apk.idsig"
  echo "Signed with your own key."
else
  cp "$built" "$apk"
  echo "Signed with the public test key: only for your own phone. Before sharing it, run: npm run signing-key"
fi
echo "Ready: $PWD/dist/masanta.apk"
