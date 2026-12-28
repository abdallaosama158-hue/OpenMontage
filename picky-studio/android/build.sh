#!/usr/bin/env bash
# Builds android/picky-studio.apk without Android Studio. The studio itself goes inside, so run "npm install" first.
# Ubuntu: apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
set -euo pipefail
cd "$(dirname "$0")"
RES=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; KEY=picky.keystore; PASS=${PICKY_KEY_PASS:-picky-studio}
# Code is compiled against the whole of Android 14, which Maven Central hosts; it is only read, never shipped.
API=${ANDROID_API_JAR:-cache/android-all-14.jar}
[ -f "$API" ] || { mkdir -p cache; curl -fsSLo cache/part https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar; mv cache/part "$API"; }
[ -n "${SKIP_WEB:-}" ] || (cd .. && npm run -s build:phone)
rm -rf out && mkdir -p out/classes out/gen out/assets
cp -r ../dist/phone out/assets/web; cp -r ../seed-assets out/assets/web/seed-assets; rm -f out/assets/web/sw.js
[ -f $KEY ] || keytool -genkeypair -keystore $KEY -storepass "$PASS" -keypass "$PASS" -alias picky -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Picky Studio" 2>/dev/null
aapt package -f -m -0 arsc -J out/gen -M AndroidManifest.xml -S res -A out/assets -I "$RES" -F out/raw.apk
javac -nowarn -source 8 -target 8 -encoding UTF-8 -classpath "$API" -d out/classes $(find src out/gen -name '*.java') 2>&1 | grep -vE "^(Picked up|warning|[0-9]+ warning|Note:)" || true
[ -f out/classes/studio/picky/app/Main.class ]
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/classes
(cd out && zip -qj raw.apk classes.dex)
zipalign -f 4 out/raw.apk out/aligned.apk
apksigner sign --ks $KEY --ks-pass "pass:$PASS" --ks-key-alias picky --out picky-studio.apk out/aligned.apk
rm -rf out picky-studio.apk.idsig; ls -l picky-studio.apk
