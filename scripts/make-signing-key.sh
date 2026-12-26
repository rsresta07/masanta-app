#!/usr/bin/env bash
# Makes the private key every APK you share is signed with. Run it once, ever.
# Phones only accept an update signed with the same key, so losing it means everyone has to remove the app
# (and its data) and start over. Keep a copy of the folder somewhere safe. It never goes into git.
set -euo pipefail
folder="${SIGNING_DIR:-$HOME/.budget-predictor-signing}"
if [ -e "$folder/release.jks" ]; then
  echo "There is a key already: $folder. Nothing was changed."
  exit 0
fi
export JAVA_HOME="${JAVA_HOME:-$HOME/Android/jdk-17}"
umask 077
mkdir -p "$folder"
head -c 32 /dev/urandom | base64 | tr -d '/+=\n' > "$folder/password.txt"
"$JAVA_HOME/bin/keytool" -genkeypair -keystore "$folder/release.jks" -storetype PKCS12 -alias budget-predictor \
  -keyalg RSA -keysize 4096 -validity 10950 -dname "CN=Budget Predictor" -storepass:file "$folder/password.txt"
echo "Made the key in $folder"
echo "Copy that whole folder to a safe place now, such as a USB stick. Never share it."
