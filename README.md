# 新店收銀機

飲料店點餐收銀機，獨立 Android App，單機版，不用連線、不用帳號。

## 這是什麼

- 50嵐黃色風格，只收現金
- 完全離線，所有數字只存在手機的 localStorage 裡，不上傳、不同步
- 點飲料加入訂單，輸入金額自動算找零，結帳後記一筆銷售紀錄
- 今日營業額、杯數、筆數一列顯示，可按筆作廢，菜單可編輯（改名、改價、售完、新增、刪除）
- 杯數計算不含臭豆腐與加料

## 目前版本：1.3（v13 分支版）

- 15 項菜單（順序與價錢如下），分類整排拿掉，全部一起顯示
- 一個畫面看完合計、15 項品項、今日營業額；品項磚只顯示品名跟價格，點了變黃、磚上直接加減數量；目前訂單在合計下面一行，點一下才展開明細
- 銷售紀錄收成一行「今日」，點開才看明細
- 結帳畫面：應收跟找零在上面、面額按鈕、下面大顆確認結帳鈕；結帳完成後找零大字置中顯示，自動拆面額（例如 10×3、5×1）
- 結帳完成畫面：合計、收到那行放大加粗，合計綠色、收到藍色；品項那行放大藍色，太長換行不截斷；找零維持大紅字
- 作廢可取消、可恢復：按作廢後有「取消作廢」可以反悔；真的作廢後底部跳出「取消作廢 · 恢復」；銷售紀錄裡已作廢的那筆展開有「恢復這筆」按鈕，確認恢復後營業額、筆數、杯數都加回來
- 刪除品項可取消、可恢復：刪除先跳確認；真的刪掉後底部跳出「取消刪除 · 恢復」；編輯菜單最下面有「已刪除品項」區，可以隨時恢復，品項回到原來位置、價格分類不變
- 沒有「再來一單」按鈕
- 白天風格：淡藍底、白底品項磚、深藍字、太陽黃收款鈕，固定亮色，手機開深色模式也不會變暗
- localStorage key 改成 `xindian_cashregister_v3`，從 1.2 版升級會載入新菜單、紀錄歸零（舊的 v2 資料不會帶過來）

跟 1.2 版的差別：白天固定亮色（1.2 會跟手機深色模式變暗）、品項磚上直接加減（1.2 只有數量角標）、訂單與銷售紀錄預設收合（1.2 全部攤開）、確認結帳鈕改到結帳畫面底部（1.2 在上面）、結帳完成畫面加大字加顏色加找零拆面額（1.2 是三格小字）、作廢與刪除都可以取消與恢復（1.2 作廢不能恢復、刪除不能恢復）、拿掉再來一單。

| 品項 | 價錢 | 品項 | 價錢 | 品項 | 價錢 |
| --- | --- | --- | --- | --- | --- |
| 紅茶 | 30 | 青茶 | 35 | 冬瓜青茶 | 30 |
| 冬瓜茶 | 30 | 海尼根 | 60 | 水果茶 | 60 |
| 鮮奶茶 | 60 | 可可鮮奶 | 60 | 寒天檸檬 | 60 |
| 檸檬茶 | 50 | 凍檸冬瓜 | 50 | 鮮奶茶 | 50 |
| 臭豆腐 | 60 | 臭豆腐 | 70 | 臭豆腐 | 100 |

（鮮奶茶有兩項，60 元與 50 元各一；臭豆腐有三項，60、70、100 元各一，同名不同價錢是分開的品項。）

## 安裝

1. 下載 `xindian-cashregister-v1.3.apk`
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

用 Node 的最小 DOM stub 跑 `app/assets/index.html` 裡的收銀邏輯：菜單、合計、結帳找零、找零拆面額、作廢與刪除的取消與恢復、localStorage 持久化、白天固定亮色、升級後舊資料歸零。共 123 項測試，全部通過才算數。

## 檔案說明

| 檔案 | 說明 |
| --- | --- |
| `xindian-cashregister-v1.3.apk` | 1.3 版成品，可直接安裝 |
| `app/AndroidManifest.xml` | 套件名 `com.t3e3c.cashregister`，版本 1.3（versionCode 4），minSdk 24、targetSdk 34，無權限 |
| `app/src/com/t3e3c/cashregister/MainActivity.java` | 極簡 WebView 包殼：開 JavaScript 與 DOM storage，載入 `file:///android_asset/index.html`，返回鍵走 WebView 歷史 |
| `app/assets/index.html` | 全部介面與邏輯都在這一個檔裡 |
| `app/res/mipmap-*/ic_launcher.png` | 黃色珍奶杯啟動圖示 |
| `test-register.js` | 收銀邏輯測試（Node） |
| `build.sh` | 重建 APK 的腳本 |
