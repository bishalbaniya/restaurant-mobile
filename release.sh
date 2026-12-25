#!/usr/bin/env bash
set -eu
: "${BARESTO_SIGNING_STORE:?Absolute path to production keystore required}"
: "${BARESTO_STORE_PASSWORD:?Required}" "${BARESTO_KEY_ALIAS:?Required}" "${BARESTO_KEY_PASSWORD:?Required}"
[[ "$BARESTO_SIGNING_STORE" = /* && -f "$BARESTO_SIGNING_STORE" ]] || exit 1
bun -e 'const u=new URL(process.env.EXPO_PUBLIC_API_ORIGIN);if(u.protocol!=="https:"||u.origin!==process.env.EXPO_PUBLIC_API_ORIGIN)throw Error("Set a public HTTPS origin")'
bunx expo prebuild --platform android --no-install
cd android
grep -q 'signingConfig signingConfigs.release' app/build.gradle
./gradlew assembleRelease --no-daemon
