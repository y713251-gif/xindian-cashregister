# 新店收銀機

飲料店點餐收銀機，獨立 Android App，單機版，不用連線、不用帳號。

## 這是什麼

- 50嵐黃色風格，只收現金
- 完全離線，所有數字只存在手機的 localStorage 裡，不上傳、不同步
- 點飲料加入訂單，輸入金額自動算找零，結帳後記一筆銷售紀錄
- 今日營業額、杯數、筆數一列顯示，可按筆作廢，菜單可編輯（改名、改價、售完、新增、刪除）
- 杯數計算不含臭豆腐與加料

## 目前版本：1.2

- 15 項菜單（順序與價錢如下），分類整排拿掉，全部一起顯示
- 編輯菜單按「刪除」會先跳確認框，寫明品名與價錢，按「確定刪除」才刪；按「取消」、點框外面或按返回都不會刪

| 品項 | 價錢 | 品項 | 價錢 | 品項 | 價錢 |
| --- | --- | --- | --- | --- | --- |
| 紅茶 | 30 | 青茶 | 35 | 冬瓜青茶 | 30 |
| 冬瓜茶 | 30 | 海尼根 | 60 | 水果茶 | 60 |
| 鮮奶茶 | 60 | 可可鮮奶 | 60 | 寒天檸檬 | 60 |
| 檸檬茶 | 50 | 凍檸冬瓜 | 50 | 鮮奶茶 | 50 |
| 臭豆腐 | 60 | 臭豆腐 | 70 | 臭豆腐 | 100 |

（鮮奶茶有兩項，60 元與 50 元各一；臭豆腐有三項，60、70、100 元各一，同名不同價錢是分開的品項。）

## 安裝

1. 下載 `xindian-cashregister.apk`
2. 手機上允許「安裝不明來源的應用程式」後安裝即可
3. 更新版直接裝上去就是更新，不用先刪舊版；第一次用先點一筆測試單再作廢，確認沒問題再正式用

## 從原始碼重建

需要：JDK 17、Android SDK（platform android-34、build-tools 34.0.0）。

```sh
./build.sh <你的 keystore.jks> [輸出的 APK 檔名]
```

不加第二個參數時輸出 `xindian-cashregister.apk`。腳本會依序做：

1. `javac` 編譯 `MainActivity.java`（對 `android.jar`）
2. `d8` 把 `.class` 轉成 `classes.dex`
3. `aapt2 compile` 編譯 `app/res` 資源
4. `aapt2 link` 連結出未簽名的 APK（含 `app/assets/index.html`）
5. 把 `classes.dex` 打進 APK
6. `zipalign` 對齊
7. `apksigner sign` 用你給的 keystore 簽名（簽名時會問密碼；也可以用環境變數 `KS_PASS`、`KEY_PASS` 傳入）
8. `apksigner verify` 與 `aapt2 dump badging` 驗證成品

工具鏈位置預設用 `~/workspace/apk-build` 底下的 JDK 17 與 Android SDK，可用環境變數改：

```sh
APK_BUILD_HOME=/path/to/toolchain JDK_HOME=/path/to/jdk17 ANDROID_HOME=/path/to/android-sdk ./build.sh my.keystore
```

## ⚠️ 金鑰警告

**更新版一定要用同一把 keystore 簽名，否則手機會拒絕安裝。**

keystore（`.jks`）與它的密碼刻意不在這個 repo 裡，也絕對不要放進來。遺失 keystore 的後果：舊版無法直接升級，只能先解除安裝再裝新版，手機裡的營業數字會全部消失。

## 測試

```sh
node test-register.js
```

用 Node 的最小 DOM stub 跑 `index.html` 裡的收銀邏輯：菜單、合計、結帳找零、作廢、localStorage 持久化、刪除確認流程。

注意：`test-register.js` 目前讀的是絕對路徑 `/home/hatch/workspace/apk-build/cashregister/index.html`（原始開發機上的位置）。在這份 repo 裡跑測試時，請先把檔頭那行的路徑改成 repo 內的 `app/assets/index.html`。

## 檔案說明

| 檔案 | 說明 |
| --- | --- |
| `xindian-cashregister.apk` | 1.2 版成品，可直接安裝 |
| `app/AndroidManifest.xml` | 套件名 `com.t3e3c.cashregister`，版本 1.2（versionCode 3），minSdk 24、targetSdk 34，無權限 |
| `app/src/com/t3e3c/cashregister/MainActivity.java` | 極簡 WebView 包殼：開 JavaScript 與 DOM storage，載入 `file:///android_asset/index.html`，返回鍵走 WebView 歷史 |
| `app/assets/index.html` | 全部介面與邏輯都在這一個檔裡 |
| `app/res/mipmap-*/ic_launcher.png` | 黃色珍奶杯啟動圖示 |
| `test-register.js` | 收銀邏輯測試（Node） |
| `build.sh` | 重建 APK 的腳本 |
