#!/usr/bin/env bash
# Builds android/picky-studio.apk without Android Studio.
# Ubuntu: apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
set -euo pipefail
cd "$(dirname "$0")"
JAR=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; KEY=picky.keystore; PASS=${PICKY_KEY_PASS:-picky-studio}
rm -rf out && mkdir -p out/classes
[ -f $KEY ] || keytool -genkeypair -keystore $KEY -storepass "$PASS" -keypass "$PASS" -alias picky -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Picky Studio" 2>/dev/null
javac -nowarn -source 8 -target 8 -encoding UTF-8 -bootclasspath "$JAR" -d out/classes $(find src -name '*.java') 2>&1 | grep -vE "^(Picked up|warning|[0-9]+ warning|Note:)" || true
[ -f out/classes/studio/picky/app/Main.class ]
dalvik-exchange --dex --min-sdk-version=26 --output=out/classes.dex out/classes
aapt package -f -0 arsc -M AndroidManifest.xml -S res -I "$JAR" -F out/raw.apk
(cd out && zip -qj raw.apk classes.dex)
zipalign -f 4 out/raw.apk out/aligned.apk
apksigner sign --ks $KEY --ks-pass "pass:$PASS" --ks-key-alias picky --out picky-studio.apk out/aligned.apk
rm -rf out picky-studio.apk.idsig; ls -l picky-studio.apk
