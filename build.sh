#!/bin/bash
# 新店收銀機：從原始碼重建 APK
#
# 用法：
#   ./build.sh <keystore.jks> [輸出的 APK 檔名]
#
#   不加第二個參數時輸出 xindian-cashregister.apk。
#   簽名時 apksigner 會互動問密碼；也可以用環境變數 KS_PASS / KEY_PASS 傳入。
#   注意：不要把 keystore 密碼寫進檔案或傳進任何共用位置。
#
# 工具鏈：預設用 ~/workspace/apk-build 底下的 JDK 17 與 Android SDK，
#   可用 APK_BUILD_HOME / JDK_HOME / ANDROID_HOME 環境變數改位置。
#
# 步驟說明：
#   1-2 步（javac、d8）是 2026-12-22 前幾次建置實際走過的流程。
#   3-6 步（aapt2 compile、aapt2 link、zip 打包 dex、zipalign）是標準流程，
#   與前幾次建置的結果一致（同樣的 intermediates：app/compiled.zip、
#   app-unsigned.apk、app-aligned.apk），但原始指令沒有逐字留檔，
#   所以這裡寫的是標準等價寫法，尚未逐字對過原始建置紀錄。
#   第 7 步 apksigner：前次建置的經驗是 --ks-pass 與 --key-pass
#   不能用同一個密碼檔（會失敗），所以要分開傳；用 env: 傳入時
#   KS_PASS 與 KEY_PASS 是兩個不同變數名，不會踩到這個問題。
#   若省略密碼參數，apksigner 會互動問密碼。
#
set -euo pipefail

cd "$(dirname "$0")"
REPO_ROOT="$(pwd)"

KEYSTORE="${1:-}"
OUTPUT="${2:-xindian-cashregister.apk}"
if [ -z "$KEYSTORE" ]; then
  echo "用法：$0 <keystore.jks> [輸出的 APK 檔名]" >&2
  exit 1
fi
if [ ! -f "$KEYSTORE" ]; then
  echo "找不到 keystore：$KEYSTORE" >&2
  exit 1
fi

APK_BUILD_HOME="${APK_BUILD_HOME:-$HOME/workspace/apk-build}"
JDK_HOME="${JDK_HOME:-$APK_BUILD_HOME/jdk17}"
ANDROID_HOME="${ANDROID_HOME:-$APK_BUILD_HOME/android-sdk}"
# d8、apksigner 是 shell 包裝腳本，內部直接叫 java，必須把 JDK 放進 PATH
export PATH="$JDK_HOME/bin:$PATH"
BT="$ANDROID_HOME/build-tools/34.0.0"
ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"

for tool in "$JDK_HOME/bin/javac" "$BT/d8" "$BT/aapt2" "$BT/zipalign" "$BT/apksigner"; do
  if [ ! -x "$tool" ]; then
    echo "找不到工具：$tool（請檢查 JDK_HOME / ANDROID_HOME）" >&2
    exit 1
  fi
done
if [ ! -f "$ANDROID_JAR" ]; then
  echo "找不到 android.jar：$ANDROID_JAR" >&2
  exit 1
fi
command -v zip >/dev/null 2>&1 || { echo "需要 zip 指令" >&2; exit 1; }

echo "== 1. javac：編譯 MainActivity =="
mkdir -p app/classes
"$JDK_HOME/bin/javac" -cp "$ANDROID_JAR" -d app/classes \
  app/src/com/t3e3c/cashregister/MainActivity.java

echo "== 2. d8：轉成 classes.dex =="
mkdir -p app/dex-out
"$BT/d8" --output app/dex-out \
  app/classes/com/t3e3c/cashregister/MainActivity.class

echo "== 3. aapt2 compile：編譯資源 =="
"$BT/aapt2" compile --dir app/res -o app/compiled.zip

echo "== 4. aapt2 link：連結未簽名 APK（含 assets/index.html） =="
"$BT/aapt2" link -o app-unsigned.apk -I "$ANDROID_JAR" \
  --manifest app/AndroidManifest.xml \
  -A app/assets \
  app/compiled.zip

echo "== 5. 打包 classes.dex 進 APK =="
(cd app/dex-out && zip -q "$REPO_ROOT/app-unsigned.apk" classes.dex)

echo "== 6. zipalign 對齊 =="
"$BT/zipalign" -f 4 app-unsigned.apk app-aligned.apk

echo "== 7. apksigner sign：簽名 =="
if [ -n "${KS_PASS:-}" ] && [ -n "${KEY_PASS:-}" ]; then
  "$BT/apksigner" sign --ks "$KEYSTORE" \
    --ks-pass env:KS_PASS --key-pass env:KEY_PASS \
    --out "$OUTPUT" app-aligned.apk
else
  "$BT/apksigner" sign --ks "$KEYSTORE" \
    --out "$OUTPUT" app-aligned.apk
fi

echo "== 8. 驗證成品 =="
"$BT/apksigner" verify "$OUTPUT"
"$BT/aapt2" dump badging "$OUTPUT" | grep -E "package:|application-label:|launchable-activity:"

echo "完成：$OUTPUT"
