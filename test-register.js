// Node test: load github-repo/app/assets/index.html's first <script> in a minimal DOM
// stub (vm) and exercise the real register logic: v14 single-column layout, menu,
// totals, discount, checkout sheet, change breakdown, void/restore, delete/restore,
// edit menu, persistence, v1.3 upgrade compat, v14 blue unification, export/import,
// v27 port (one-char labels, no $, green cash box, 鍵/收, done screen, 合/編,
// font-black + bigger numbers, bigger records).
// v2.2 port of the 點收找 v87 copy (voice MIME fix: pre-recorded MP3 data URIs
// are data:audio/mpeg, NOT data:application/octet-stream — Chrome/WebView refuses
// octet-stream audio data URIs and plays nothing, silently; sw.js cache v11;
// SPEECH_RATE 1.5; confirm button is 好; done second row label is just -;
// themes: --ink text, --cash-ink #bfff00, --change #ff2e8f; STORAGE_KEY v3;
// repeat-speech buttons on sheet + done screen).
// v2.3 port: native Android TTS bridge (AndroidTTS) for custom items with no
// pre-recorded audio — WebView has no usable speechSynthesis; sw.js cache v12;
// versionCode 14, versionName 2.3; STORAGE_KEY still v3.
// v2.5 port of the 點收找 live copy (built Taipei 2026-12-23 07:33): 20 themes
// (6 old + 6 ultra + van-gogh + 5 night + 2 jun- designs; 老街收據/故宮金/
// 多巴胺/最強模式/超級省電 removed); 強介面 default on, 更強選單 default off,
// music + Spotify default off and mutually exclusive, 全支付掃碼 default on
// (demo only, no real charge); today row wraps (44,935/119筆/712杯 fits);
// speechQueueAudio element added (47 inlined MP3 blobs, all distinct ID3,
// 48 <audio> tags total); 1.3 deletedMenu migration kept OUTSIDE the sales
// forEach (v2.4 caught it inside: it ran once per sale and duplicated the
// deleted item); sw.js cache v14; versionCode 16, versionName 2.5.
// v2.6 port of the 點收找 live copy (2026-12-24 00:30, v130): PX Pay real QR
// (scan + done screens, demo QR removed); settings button 設; done button 好;
// 收你／總共／找你 speech (收你+元、找你+元，找 0 不念，兩邊 0 安靜；找你格只念找你)；
// items row shows 單價加 ×杯數 (1 杯也寫 ×1杯), tap / checkout press / change
// auto-speak items+total with 總共加元；sheet 重 button removed (done 重 stays)；
// AndroidTTS bridge + 1.3 deletedMenu migration kept verbatim; sw.js cache v15;
// versionCode 17, versionName 2.6.
// v2.4 port of the 點收找 v88 copy: checkout-sheet items row is a speak button
// (sheetItemsBtn, speakItemsQty shared with the done screen); the v2.2 MIME fix
// (data:audio/mpeg, 0 octet-stream) and the v2.3 AndroidTTS bridge are kept
// verbatim; sw.js cache v13; versionCode 15, versionName 2.4.
// v2.0 port of the 點收找 v49 copy (discount removed; main total 100px right-aligned,
// no 點 label; 好 button 110x110 font 70px; sheet numbers 64px, =找 label 24px;
// done sums numbers 110px, rows 2px gaps (first 12px); confirm 50px blue,
// next 50px blue, bills numbers blue; sw.js cache v8; backup app tag
// xin-dian-shou-yin-ji-v14-offline, filename 新店收銀機v14備份-).
// v5 port of the v14 offline-board v4 copy (main screen 點/清, done screen 點收 row
// on top, 找 below; changeBreakdown/chipsHTML removed; 1.3 deletedMenu migration kept).
// v1.7 port of the v4 copy v16-v23 (main button 收->好, min-width 108px; done screen
// 收 before -點, equation -點/=找; done 收/點 amounts have no thousands comma;
// main total number 44px->48px->52px).
// The app builds most UI with innerHTML strings, so the stub parses innerHTML into
// a small element tree and implements querySelector(All) over it.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const html = fs.readFileSync(path.join(__dirname, "app", "assets", "index.html"), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (!scripts.length) { console.error("NO SCRIPT"); process.exit(1); }
// v87: first <script> is a theme preload; the register logic is the script with STORAGE_KEY.
const mainScript = scripts.find((s) => s[1].includes("STORAGE_KEY")) || scripts[scripts.length - 1];
const code = mainScript[1];

// ---------- tiny HTML parser + DOM stub ----------
const VOID_TAGS = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, source: 1, track: 1, wbr: 1 };
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
function decodeEntities(s) {
  return String(s).replace(/&(?:amp|lt|gt|quot|nbsp|#39);/g, (m) => ENTITIES[m] || m);
}
function escAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

function parseHTML(htmlStr, ownerDoc) {
  const root = { children: [] };
  const stack = [root];
  const tagRe = /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+/g;
  let m;
  while ((m = tagRe.exec(htmlStr)) !== null) {
    const tok = m[0];
    if (tok.startsWith("<!--")) continue;
    if (tok.startsWith("</")) {
      const name = tok.slice(2, -1).trim().toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === name) { stack.length = i; break; }
      }
      continue;
    }
    if (tok.startsWith("<")) {
      const inner = tok.slice(1, -1).trim();
      const selfClose = inner.endsWith("/");
      const clean = selfClose ? inner.slice(0, -1).trim() : inner;
      const sp = clean.search(/\s/);
      const tag = (sp === -1 ? clean : clean.slice(0, sp)).toLowerCase();
      const attrStr = sp === -1 ? "" : clean.slice(sp + 1);
      const el = new El(tag, ownerDoc);
      const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let am;
      while ((am = attrRe.exec(attrStr)) !== null) {
        const name = am[1].toLowerCase();
        const val = am[2] !== undefined ? am[2] : am[3] !== undefined ? am[3] : am[4] !== undefined ? am[4] : "";
        el.setAttribute(name, decodeEntities(val));
      }
      if (tag === "input") {
        if (el.hasAttribute("value")) el.value = el.getAttribute("value");
        if (el.hasAttribute("checked")) el.checked = true;
      }
      if (tag === "option" && el.hasAttribute("selected")) el.selected = true;
      const parent = stack[stack.length - 1];
      parent.children.push(el);
      el.parent = parent;
      if (!VOID_TAGS[tag] && !selfClose) stack.push(el);
      continue;
    }
    const text = decodeEntities(tok);
    if (text) {
      const parent = stack[stack.length - 1];
      const tn = new El("#text", ownerDoc);
      tn._text = text;
      parent.children.push(tn);
      tn.parent = parent;
    }
  }
  return root.children;
}

function serialize(el) {
  if (el.tagName === "#text") return el._text;
  const attrs = Object.keys(el.attrs).filter((k) => k !== "class").map((k) => " " + k + '="' + escAttr(el.attrs[k]) + '"').join("");
  const cls = el._classes.size ? ' class="' + Array.from(el._classes).join(" ") + '"' : "";
  if (VOID_TAGS[el.tagName]) return "<" + el.tagName + attrs + cls + ">";
  return "<" + el.tagName + attrs + cls + ">" + el.children.map(serialize).join("") + "</" + el.tagName + ">";
}

function matches(el, sel) {
  sel = sel.trim();
  if (!sel || el.tagName === "#text") return false;
  if (sel.startsWith("[")) {
    const mm = sel.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
    if (!mm) return false;
    const v = el.getAttribute(mm[1]);
    if (v === null) return false;
    return mm[2] === undefined || v === mm[2];
  }
  if (sel.startsWith(".")) return sel.slice(1).split(".").every((c) => el._classes.has(c));
  if (sel.startsWith("#")) return el.getAttribute("id") === sel.slice(1);
  const dot = sel.indexOf(".");
  if (dot > 0) return el.tagName === sel.slice(0, dot).toLowerCase() && sel.slice(dot + 1).split(".").every((c) => el._classes.has(c));
  return el.tagName === sel.toLowerCase();
}

class El {
  constructor(tag, ownerDoc) {
    this.tagName = tag;
    this.ownerDoc = ownerDoc || null;
    this.children = [];
    this.parent = null;
    this.attrs = {};
    this.style = {};
    this._text = "";
    this.hidden = false;
    this.value = "";
    this.checked = false;
    this.disabled = false;
    this.selected = false;
    this.files = [];
    this.paused = true;
    this.playbackRate = 1;
    this.currentTime = 0;
    this.duration = 0;
    this.onended = null;
    this._classes = new Set();
    this.onclick = null;
    this.onchange = null;
    this.listeners = {};
  }
  get id() { return this.attrs.id || ""; }
  set id(v) { this.setAttribute("id", v); }
  get disabled() { return this.hasAttribute("disabled"); }
  set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get className() { return Array.from(this._classes).join(" "); }
  set className(v) { this._classes = new Set(String(v || "").split(/\s+/).filter(Boolean)); }
  get classList() {
    const self = this;
    return {
      add: (...cs) => cs.forEach((c) => self._classes.add(c)),
      remove: (...cs) => cs.forEach((c) => self._classes.delete(c)),
      contains: (c) => self._classes.has(c),
      toggle: (c, force) => {
        if (force === undefined) { if (self._classes.has(c)) self._classes.delete(c); else self._classes.add(c); }
        else if (force) self._classes.add(c); else self._classes.delete(c);
      },
    };
  }
  get textContent() {
    if (this.tagName === "#text") return this._text;
    return this.children.map((c) => c.textContent).join("");
  }
  set textContent(v) {
    this.children = [];
    const tn = new El("#text", this.ownerDoc);
    tn._text = String(v);
    tn.parent = this;
    this.children.push(tn);
  }
  get innerHTML() { return this.children.map(serialize).join(""); }
  set innerHTML(htmlStr) {
    this.children = [];
    const kids = parseHTML(String(htmlStr), this.ownerDoc);
    kids.forEach((k) => { k.parent = this; });
    this.children = kids;
    this._fixSelects();
  }
  _fixSelects() {
    const walk = (el) => {
      if (el.tagName === "select") {
        const opts = el.children.filter((c) => c.tagName === "option");
        const sel = opts.find((o) => o.selected) || opts[0];
        if (sel) el.value = sel.getAttribute("value") !== null ? sel.getAttribute("value") : sel.textContent;
      }
      el.children.forEach(walk);
    };
    walk(this);
  }
  setAttribute(n, v) {
    const key = n.toLowerCase();
    this.attrs[key] = String(v);
    if (key === "class") this._classes = new Set(String(v || "").split(/\s+/).filter(Boolean));
    if (key === "id" && this.ownerDoc) this.ownerDoc._byId[String(v)] = this;
  }
  getAttribute(n) { const v = this.attrs[n.toLowerCase()]; return v === undefined ? null : v; }
  hasAttribute(n) { return n.toLowerCase() in this.attrs; }
  removeAttribute(n) { const key = n.toLowerCase(); delete this.attrs[key]; if (key === "class") this._classes = new Set(); }
  appendChild(c) {
    if (c.parent) { const i = c.parent.children.indexOf(c); if (i >= 0) c.parent.children.splice(i, 1); }
    c.parent = this;
    this.children.push(c);
    return c;
  }
  remove() {
    if (this.parent) {
      const i = this.parent.children.indexOf(this);
      if (i >= 0) this.parent.children.splice(i, 1);
      this.parent = null;
    }
  }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  removeEventListener(t, f) {
    const l = this.listeners[t];
    if (l) { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); }
  }
  click() {
    if (this.onclick) this.onclick.call(this, { target: this });
    (this.listeners.click || []).forEach((f) => f.call(this, { target: this }));
  }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  closest(sel) {
    let el = this;
    while (el) { if (el.tagName !== "#text" && matches(el, sel)) return el; el = el.parent; }
    return null;
  }
  focus() { if (this.ownerDoc) this.ownerDoc.activeElement = this; }
  blur() { if (this.ownerDoc && this.ownerDoc.activeElement === this) this.ownerDoc.activeElement = null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = (el) => {
      el.children.forEach((c) => {
        if (c.tagName !== "#text" && matches(c, sel)) out.push(c);
        walk(c);
      });
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function makeDocument() {
  const doc = {
    _byId: {},
    activeElement: null,
    body: null,
    listeners: {},
    _onCreate: null,
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    createElement(tag) {
      const el = new El(tag, doc);
      if (doc._onCreate) doc._onCreate(el);
      return el;
    },
    createTextNode(t) { const el = new El("#text", doc); el._text = String(t); return el; },
    getElementById(id) {
      if (!doc._byId[id]) {
        const el = new El("div", doc);
        el.setAttribute("id", id);
        doc._byId[id] = el;
        doc.body.appendChild(el);
      }
      return doc._byId[id];
    },
    querySelectorAll(sel) { return doc.body.querySelectorAll(sel); },
    querySelector(sel) { return doc.body.querySelector(sel); },
  };
  doc.body = new El("body", doc);
  doc.documentElement = new El("html", doc);
  doc.documentElement.setAttribute("data-theme", "light");
  return doc;
}

function makeStore() {
  const map = {};
  return {
    getItem: (k) => (k in map ? map[k] : null),
    setItem: (k, v) => { map[k] = String(v); },
    removeItem: (k) => { delete map[k]; },
    _map: map,
  };
}

class FakeBlob {
  constructor(parts, opts) { this.parts = parts; this.type = (opts && opts.type) || ""; }
}
const FakeURL = {
  createObjectURL() { return "blob:fake"; },
  revokeObjectURL() {},
};
class FakeFileReader {
  constructor() { this.onload = null; this.onerror = null; this.result = null; }
  readAsText(file) {
    if (file && file.__error) { if (this.onerror) this.onerror(); return; }
    this.result = file && file.__text !== undefined ? file.__text : "";
    if (this.onload) this.onload();
  }
}

function loadFresh(store) {
  const doc = makeDocument();
  const timers = [];
  const sandbox = {
    console,
    localStorage: store,
    document: doc,
    window: {
      addEventListener() {},
      speechSynthesis: {
        getVoices() { return []; },
        cancel() {},
        speak() {},
        addEventListener() {},
        speaking: false,
        pending: false,
      },
      SpeechSynthesisUtterance: function () { this.lang = ""; this.rate = 1; this.pitch = 1; },
    },
    navigator: { vibrate() {} },
    setTimeout(fn, ms) { const t = { fn, ms, id: timers.length + 1 }; timers.push(t); return t.id; },
    setInterval() { return 0; },
    clearTimeout(id) {
      const i = timers.findIndex((t) => t.id === id);
      if (i >= 0) timers.splice(i, 1);
    },
    Blob: FakeBlob,
    URL: FakeURL,
    FileReader: FakeFileReader,
    Intl,
    Date,
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return {
    sb: sandbox,
    doc,
    timers,
    runTimers() {
      const copy = timers.splice(0);
      copy.forEach((t) => t.fn());
    },
  };
}

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("PASS:", name);
  else { failures++; console.log("FAIL:", name, extra === undefined ? "" : JSON.stringify(extra)); }
}
function click(el) {
  if (!el) throw new Error("click(null)");
  el.click();
}
function fire(el, type) {
  (el.listeners[type] || []).forEach((f) => f.call(el, { target: el }));
  if (type === "change" && el.onchange) el.onchange.call(el, { target: el });
}
function setInput(el, value) {
  el.value = String(value);
  fire(el, "input");
}
function setSelect(el, value) {
  el.value = String(value);
  fire(el, "change");
}
function $(id, doc) { return doc.getElementById(id); }
function todayRevenue(sb) {
  const stats = sb.todayStats();
  return { rev: stats.revenue, cups: stats.cups, count: stats.orders };
}
function openRecords(doc) {
  const btn = doc.getElementById("todayBtn");
  if (btn) click(btn);
}
function openSaleRow(doc, saleId) {
  const sec = doc.getElementById("todaySection");
  const btn = sec.querySelectorAll("[data-sale-toggle]").find((b) => Number(b.getAttribute("data-sale-toggle")) === saleId);
  if (btn) click(btn);
}
function saleAction(doc, attr, saleId) {
  const sec = doc.getElementById("todaySection");
  const btn = sec.querySelectorAll("[" + attr + "]").find((b) => Number(b.getAttribute(attr)) === saleId);
  if (btn) click(btn);
  return !!btn;
}
function checkoutWith(sb, doc, receivedAmount) {
  sb.openSheet();
  sb.receivedText = String(receivedAmount);
  sb.syncReceivedUI();
  click(doc.getElementById("confirmBtn"));
}

// ---- Test 1: fresh start is empty, menu is the 15 items in order ----
const store = makeStore();
let ctx = loadFresh(store);
let sb = ctx.sb;
let doc = ctx.doc;
check("menu has 15 items", sb.state.menu.length === 15, sb.state.menu.length);
const names = sb.liveMenu().map((i) => i.name + " $" + i.price);
check("menu order/prices", JSON.stringify(names) === JSON.stringify([
  "紅茶 $30", "青茶 $35", "冬瓜青茶 $30", "冬瓜茶 $30", "海尼根 $60",
  "水果茶 $60", "鮮奶茶 $60", "可可鮮奶 $60", "寒天檸檬 $60",
  "檸檬茶 $50", "凍檸冬瓜 $50", "鮮奶茶 $50",
  "臭豆腐 $60", "臭豆腐 $70", "臭豆腐 $100",
]), names);
const milkTea = sb.liveMenu().filter((i) => i.name === "鮮奶茶");
check("鮮奶茶 appears twice ($60 and $50)", milkTea.length === 2 &&
  milkTea.map((i) => i.price).sort().join(",") === "50,60", milkTea);
const stinky = sb.liveMenu().filter((i) => i.name === "臭豆腐");
check("臭豆腐 appears 3 times ($60/$70/$100)", stinky.length === 3 &&
  stinky.map((i) => i.price).sort((a, b) => a - b).join(",") === "60,70,100", stinky);
check("starts empty: no sales", sb.state.sales.length === 0);
check("starts empty: revenue $0 / 0杯 / 0筆",
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 0, cups: 0, count: 0 }), todayRevenue(sb));
check("checkout button disabled when order empty", $("checkoutBtn", doc).disabled === true);
check("no category filter UI on main screen", !html.includes('id="catRow"') && !html.includes('class="cats"'));
check("no 再來一單 button anywhere", !html.includes("再來一單"));
check("no average shown", !html.includes("平均"));

// ---- Test 2: v14 structure — single column, sticky total bar, no yellow header/revenue bar ----
const styleText = html.match(/<style>([\s\S]*?)<\/style>/)[1];
check("sticky topbar", /\.topbar\{position:sticky;top:0/.test(styleText));
check("topbar uses theme background var(--bg)", /\.topbar\{[^}]*background:var\(--bg\)/.test(styleText));
check("main is single flex column", /main\.wrap\{display:flex;flex-direction:column/.test(styleText));
check("menu grid 3 cols mobile", /\.grid\{display:grid;grid-template-columns:repeat\(3,1fr\)/.test(styleText));
check("menu grid 5 cols desktop", /@media\(min-width:640px\)\{\.grid\{grid-template-columns:repeat\(5,1fr\)/.test(styleText));
check("tile height 92px", /\.tile\{[^}]*height:92px/.test(styleText));
check("menu section comes before today section in DOM",
  html.indexOf('id="menuSection"') < html.indexOf('id="todaySection"'));
check("no yellow revenue bar class", !html.includes("rev-bar") && !html.includes("revBar"));

// ---- Test 3: tile stepper — tap turns yellow, − / ＋ on the tile ----
check("tile starts unselected", $("menuSection", doc).querySelectorAll(".tile.selected").length === 0);
sb.addToCart(1); // 紅茶 $30
check("tap adds 1 紅茶, total $30", sb.total() === 30 && sb.itemCount() === 1, sb.total());
check("tile becomes selected (yellow)", $("menuSection", doc).querySelectorAll(".tile.selected").length === 1);
check("stepper shows qty 1", $("menuSection", doc).querySelector(".step-qty").textContent === "1");
click($("menuSection", doc).querySelector(".step-plus")); // stepper + on the tile
check("stepper + adds one more, total $60", sb.total() === 60 && sb.itemCount() === 2, sb.total());
click($("menuSection", doc).querySelector(".step-minus"));
check("stepper − removes one, total $30", sb.total() === 30 && sb.itemCount() === 1, sb.total());
click($("menuSection", doc).querySelector(".step-minus"));
check("stepper − to zero removes tile selection", sb.itemCount() === 0 &&
  $("menuSection", doc).querySelectorAll(".tile.selected").length === 0);
check("checkout button enabled with items", (() => { sb.addToCart(2); return $("checkoutBtn", doc).disabled === false; })());

// ---- Test 4: current order is one line under the total, discount shows in the line ----
check("cart line visible with items", $("cartLine", doc).hidden === false);
check("cart line shows 青茶×1", $("cartSummary", doc).textContent.includes("青茶×1"), $("cartSummary", doc).textContent);
check("no 份 count on main screen (totalCount removed)", !doc.querySelector("#totalCount") && !html.includes("totalCount"));
sb.clearOrder();
check("clear order empties cart line", sb.itemCount() === 0 && $("cartLine", doc).hidden === true);
sb.addToCart(1); sb.addToCart(1); // 紅茶×2 $60
check("subtotal $60 for 紅茶×2", sb.subtotal() === 60);

// ---- Test 5: records collapsed to one 今日 line by default ----
check("today row shows 0 0筆·0杯 when empty, no $", $("todaySection", doc).textContent.includes("今日") &&
  !$("todaySection", doc).textContent.includes("$"));
check("records hidden by default", $("todaySection", doc).querySelectorAll(".sale").length === 0);
openRecords(doc);
check("tap 今日 expands empty records message",
  $("todaySection", doc).textContent.includes("今天還沒有結帳紀錄"));
openRecords(doc);
check("tap 今日 again collapses", $("todaySection", doc).querySelectorAll(".records-empty").length === 0);

// ---- Test 6: checkout sheet — blue big text, bills, 剛好/+10/清除, discount button ----
sb.openSheet();
check("sheet order: 收到現金在應收上面",
  $("sheetRoot", doc).innerHTML.indexOf("receivedDisplay") !== -1 &&
  $("sheetRoot", doc).innerHTML.indexOf("receivedDisplay") < $("sheetRoot", doc).innerHTML.indexOf("dueAmount"));
check("sheet open: 點 60", $("dueAmount", doc).textContent === "60", $("dueAmount", doc).textContent);
check("sheet shows items line 紅茶30×2杯 (v119-v125: price + ×cups)", (() => {
  const t = $("sheetRoot", doc).querySelector(".sheet-items").textContent;
  return t.includes("紅茶30×2杯");
})());
check("sheet has no 折扣 button (removed)", !$("sheetRoot", doc).querySelector("#addDiscountBtn"));
check("sheet keyboard toggle shows 鍵", $("keyboardBtn", doc).textContent === "鍵");
check("sheet has 4 bill buttons", $("sheetRoot", doc).querySelectorAll("[data-bill]").length === 4);
check("confirm disabled when received 0", $("confirmBtn", doc).disabled === true);
check("confirm shows 好 (disabled when short, no 還差 text)", $("confirmBtn", doc).textContent === "好", $("confirmBtn", doc).textContent);
sb.tapBill(100);
check("tap 100: received $100", sb.received() === 100);
check("change $40 after 100", sb.change() === 40);
check("sheet has no 找零 breakdown row", !$("sheetRoot", doc).querySelector("#sheetBreakdown") &&
  !$("sheetRoot", doc).textContent.includes("找零拿"));
sb.tapBill(100);
check("tap 100 again: received $200 (still accumulating, was < total? no: 100>=60 so swap)", sb.received() === 100, sb.received());
sb.tapBill(50);
check("tap 50 when received >= total swaps to $50", sb.received() === 50, sb.received());
click($("exactBtn", doc));
check("剛好 sets received to total $60", sb.received() === 60);
click($("plus10Btn", doc));
check("+10 makes $70", sb.received() === 70);
click($("clearReceivedBtn", doc));
check("清除 empties received", sb.received() === 0 && sb.receivedText === "");
check("confirm disabled again after 清除", $("confirmBtn", doc).disabled === true);

// ---- Test 7: discount removed — no 折扣 button/input, total stays subtotal ----
check("no 折扣 button in sheet", !$("sheetRoot", doc).querySelector("#addDiscountBtn"));
check("no discount input in sheet", !$("sheetRoot", doc).querySelector("#discountInput"));
check("total stays $60 with no discount", sb.total() === 60, sb.total());
check("total() equals subtotal() with no discount", sb.total() === sb.subtotal());
check("cart line shows no 折扣", !$("cartSummary", doc).textContent.includes("折扣"), $("cartSummary", doc).textContent);

// ---- Test 8: complete sale — done screen big text, denoms, revenue/cups/count ----
checkoutWith(sb, doc, 100); // total $60 (no discount), pay 100 -> change 40
check("done screen shows after checkout, no 結帳完成 title", !$("sheetRoot", doc).textContent.includes("結帳完成") &&
  $("sheetRoot", doc).textContent.includes("找"));
check("done change 40", $("sheetRoot", doc).querySelector(".done-change").textContent === "40");
check("done sums: first row +收 100, second row -點 60, no 合計/收到 words, no dot", (() => {
  const rows = $("sheetRoot", doc).querySelectorAll(".done-sums");
  const t1 = rows[0].textContent, t2 = rows[1].textContent;
  return rows.length === 2 && /\+收\s*100/.test(t1) && /-\s*60/.test(t2) && !t2.includes("點") &&
    !t1.includes("合計") && !t1.includes("收到") && !t2.includes("合計") && !t2.includes("收到") &&
    t1.indexOf("·") === -1;
})());
check("done items show 紅茶2 (no ×)", (() => {
  const t = $("sheetRoot", doc).querySelector(".done-items").textContent;
  return t.includes("紅茶2") && !t.includes("×");
})());
check("done screen has 下一單 button", !!$("nextOrderBtn", doc));
check("1 sale recorded", sb.state.sales.length === 1);
const sale1 = sb.state.sales[0];
check("sale total $60", sale1.total === 60, sale1.total);
check("sale change $40", sale1.change === 40, sale1.change);
check("sale received $100", sale1.received === 100);
check("sale discount $0 recorded", sale1.discount === 0, sale1.discount);
check("sale cups 2", sale1.cups === 2, sale1.cups);
check("revenue $60 / 2杯 / 1筆",
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 60, cups: 2, count: 1 }), todayRevenue(sb));
check("today row updated", $("todaySection", doc).textContent.includes("60") &&
  $("todaySection", doc).textContent.includes("1 筆"));
click($("nextOrderBtn", doc));
check("下一單 closes the sheet", $("sheetRoot", doc).innerHTML === "");

// ---- Test 9: change split helpers removed in v5 (sheet 找零 row + done chips gone) ----
// The change amount itself is still computed (see Tests 6/8/18); only the
// denomination-split helpers are gone, so nothing may call them.
check("changeBreakdown removed", typeof sb.changeBreakdown === "undefined");
check("chipsHTML removed", typeof sb.chipsHTML === "undefined");
check("no changeBreakdown/chipsHTML left in HTML",
  !html.includes("changeBreakdown") && !html.includes("chipsHTML"));

// ---- Test 10: cup counting excludes 臭豆腐 and 加料 ----
sb.addToCart(13); // 臭豆腐 $60
check("cart has 1 臭豆腐, subtotal $60", sb.itemCount() === 1 && sb.subtotal() === 60);
sb.addToCart(13);
check("subtotal includes 臭豆腐 $120", sb.subtotal() === 120, sb.subtotal());
checkoutWith(sb, doc, 200);
const sale2 = sb.state.sales[1];
check("sale2 cups excludes 臭豆腐: 0 cups", sale2.cups === 0, sale2.cups);
check("sale2 total $120", sale2.total === 120, sale2.total);
check("revenue now $180 / 2杯 / 2筆",
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 180, cups: 2, count: 2 }), todayRevenue(sb));
click($("nextOrderBtn", doc));

// ---- Test 11: void can be cancelled, restored via toast, restored from records ----
openRecords(doc);
openSaleRow(doc, sale2.id);
check("sale detail shows 現金收款 $200", $("todaySection", doc).textContent.includes("現金收款"));
check("sale detail shows 找零 80", (() => {
  const els = $("todaySection", doc).querySelectorAll(".change-ink");
  return els.some((e) => e.textContent === "找零") && els.some((e) => e.textContent === "80");
})());
check("void button present", saleAction(doc, "data-void", sale2.id));
check("void asks 確定作廢 first", $("todaySection", doc).textContent.includes("確定作廢"));
saleAction(doc, "data-void-cancel", sale2.id);
check("取消作廢 keeps the sale live", !sb.state.sales[1].voided &&
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 180, cups: 2, count: 2 }));
saleAction(doc, "data-void", sale2.id);
saleAction(doc, "data-void-confirm", sale2.id);
check("sale voided after 確定作廢", sb.state.sales[1].voided === true);
check("revenue drops to $60 / 2杯 / 1筆 after void",
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 60, cups: 2, count: 1 }), todayRevenue(sb));
check("voided row shows 已作廢", $("todaySection", doc).textContent.includes("已作廢"));
check("undo toast offers 取消作廢 · 恢復", $("toastRoot", doc).textContent.includes("取消作廢"));
click($("undoSaleBtn", doc));
check("toast restore brings revenue back", sb.state.sales[1].voided === false &&
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 180, cups: 2, count: 2 }));
// detail is still open after the toast restore (openSaleId unchanged)
saleAction(doc, "data-void", sale2.id);
saleAction(doc, "data-void-confirm", sale2.id);
check("void again works", sb.state.sales[1].voided === true);
ctx.runTimers();
check("undo toast expires after timer", $("toastRoot", doc).textContent === "");
// detail still open, voided sale shows 恢復這筆
check("restore button in records for voided sale", saleAction(doc, "data-restore-sale", sale2.id));
check("restore asks 確定恢復 first", $("todaySection", doc).textContent.includes("確定恢復"));
saleAction(doc, "data-restore-sale-confirm", sale2.id);
check("restore from records brings revenue back", sb.state.sales[1].voided === false &&
  JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 180, cups: 2, count: 2 }));

// ---- Test 12: delete asks for confirmation, undo toast, 已刪除品項 restores at original position ----
click($("editBtn", doc));
check("edit mode shows 編輯菜單 form", $("menuSection", doc).textContent.includes("新增品項"));
const row1 = $("menuSection", doc).querySelector('[data-edit-row="1"]');
check("edit row for 紅茶 exists", !!row1);
click(row1.querySelector(".edit-delete"));
check("delete asks 確定刪除 first", $("menuSection", doc).textContent.includes("確定刪除"));
click($("menuSection", doc).querySelector('[data-edit-row="1"]').querySelector(".edit-delete-cancel"));
check("取消刪除 keeps 紅茶 in menu", sb.liveMenu().some((m) => m.id === 1));
click(row1.querySelector(".edit-delete"));
click($("menuSection", doc).querySelector('[data-edit-row="1"]').querySelector(".edit-delete-confirm"));
check("紅茶 deleted from live menu", !sb.liveMenu().some((m) => m.id === 1));
check("undo toast offers 取消刪除 · 恢復", $("toastRoot", doc).textContent.includes("取消刪除"));
click($("undoDeleteBtn", doc));
check("toast restore brings 紅茶 back first", sb.liveMenu()[0].id === 1 && sb.liveMenu()[0].name === "紅茶");
// delete again, restore from 已刪除品項區
const row1b = $("menuSection", doc).querySelector('[data-edit-row="1"]');
click(row1b.querySelector(".edit-delete"));
click($("menuSection", doc).querySelector('[data-edit-row="1"]').querySelector(".edit-delete-confirm"));
check("紅茶 deleted again", !sb.liveMenu().some((m) => m.id === 1));
check("已刪除品項區 lists 紅茶", $("menuSection", doc).textContent.includes("已刪除品項"));
click($("menuSection", doc).querySelector('[data-restore-menu="1"]'));
check("restore asks 確定恢復 first", $("menuSection", doc).textContent.includes("確定恢復"));
click($("menuSection", doc).querySelector('[data-restore-menu-confirm="1"]'));
check("restored 紅茶 back at original position (first)", sb.liveMenu()[0].id === 1);
check("menu back to 15 items", sb.liveMenu().length === 15);
click($("editBtn", doc)); // leave edit mode
check("edit mode off", $("menuSection", doc).textContent.includes("紅茶"));

// ---- Test 13: edit menu — rename/price/category/soldOut, save only when dirty, add item ----
click($("editBtn", doc));
let row2 = $("menuSection", doc).querySelector('[data-edit-row="2"]');
const saveBtn2 = row2.querySelector(".edit-save");
check("save disabled when nothing changed", saveBtn2.disabled === true);
setInput(row2.querySelector(".edit-name"), "青茶王");
check("save enabled after rename", saveBtn2.disabled === false);
click(saveBtn2);
check("renamed to 青茶王", sb.menuById(2).name === "青茶王");
row2 = $("menuSection", doc).querySelector('[data-edit-row="2"]');
setInput(row2.querySelector(".edit-price"), "40");
click(row2.querySelector(".edit-save"));
check("price changed to $40", sb.menuById(2).price === 40);
// soldOut toggle
row2 = $("menuSection", doc).querySelector('[data-edit-row="2"]');
click(row2.querySelector(".edit-soldout"));
check("soldOut toggle shows 售完中", row2.querySelector(".edit-soldout").textContent.includes("售完中"));
click(row2.querySelector(".edit-save"));
check("青茶王 marked soldOut", sb.menuById(2).soldOut === true);
click($("editBtn", doc));
check("sold-out tile cannot be added to cart", (() => { sb.addToCart(2); return sb.itemCount() === 0; })());
check("sold-out tile shows 售完", $("menuSection", doc).textContent.includes("售完"));
// add item validation + success
click($("editBtn", doc));
click($("addItemBtn", doc));
check("add without name shows error", $("menuSection", doc).textContent.includes("先輸入品名"));
setInput($("new-name", doc), "四季春");
setInput($("new-price", doc), "45");
click($("addItemBtn", doc));
check("added 四季春 $45 at end", sb.liveMenu().some((m) => m.name === "四季春" && m.price === 45) &&
  sb.liveMenu().length === 16);
click($("editBtn", doc));

// ---- Test 14: persistence across reload + v1.3 upgrade compat ----
let raw = store.getItem("xindian_cashregister_v3");
check("v3 key has saved state", !!raw && JSON.parse(raw).sales.length === 2);
ctx = loadFresh(store);
sb = ctx.sb; doc = ctx.doc;
check("reload keeps 2 sales", sb.state.sales.length === 2);
check("reload keeps 16-item menu (incl. 四季春）", sb.liveMenu().length === 16);
check("reload keeps revenue $180", todayRevenue(sb).rev === 180, todayRevenue(sb));
// v1.3-shaped stored data (string ids, cat, ts/orderNo, deletedMenu array)
const store2 = makeStore();
const v13menu = [
  { id: "m01", name: "紅茶", price: 30, cat: "茶類", soldOut: false },
  { id: "m02", name: "青茶", price: 35, cat: "茶類", soldOut: false },
  { id: "m03", name: "冬瓜青茶", price: 30, cat: "茶類", soldOut: false },
  { id: "m04", name: "冬瓜茶", price: 30, cat: "茶類", soldOut: false },
  { id: "m05", name: "海尼根", price: 60, cat: "茶類", soldOut: false },
  { id: "m06", name: "水果茶", price: 60, cat: "果茶類", soldOut: false },
  { id: "m07", name: "鮮奶茶", price: 60, cat: "鮮奶類", soldOut: false },
  { id: "m08", name: "可可鮮奶", price: 60, cat: "鮮奶類", soldOut: false },
  { id: "m10", name: "檸檬茶", price: 50, cat: "果茶類", soldOut: false },
  { id: "m11", name: "凍檸冬瓜", price: 50, cat: "果茶類", soldOut: false },
  { id: "m12", name: "鮮奶茶", price: 50, cat: "鮮奶類", soldOut: false },
  { id: "m13", name: "臭豆腐", price: 60, cat: "臭豆腐", soldOut: false },
  { id: "m14", name: "臭豆腐", price: 70, cat: "臭豆腐", soldOut: false },
  { id: "m15", name: "臭豆腐", price: 100, cat: "臭豆腐", soldOut: false },
];
const nowMs = Date.now();
const v13state = {
  menu: v13menu,
  sales: [
    { id: "s" + nowMs, ts: nowMs, time: "17:00", orderNo: 1,
      items: [{ name: "紅茶", cat: "茶類", price: 30, qty: 2 }, { name: "臭豆腐", cat: "臭豆腐", price: 60, qty: 1 }],
      subtotal: 120, discount: 0, total: 120, cups: 2, received: 200, change: 80, voided: false },
    { id: "s" + (nowMs + 1000), ts: nowMs + 1000, time: "17:05", orderNo: 2,
      items: [{ name: "青茶", cat: "茶類", price: 35, qty: 1 }],
      subtotal: 35, discount: 0, total: 35, cups: 1, received: 100, change: 65, voided: true },
  ],
  deletedMenu: [{ item: { id: "m09", name: "寒天檸檬", price: 60, cat: "果茶類", soldOut: false }, index: 8 }],
};
store2.setItem("xindian_cashregister_v3", JSON.stringify(v13state));
ctx = loadFresh(store2);
sb = ctx.sb; doc = ctx.doc;
check("v1.3 upgrade: live menu 14 items (m09 deleted)", sb.liveMenu().length === 14, sb.liveMenu().length);
check("v1.3 upgrade: 2 sales preserved", sb.state.sales.length === 2);
check("v1.3 upgrade: revenue counts only live sale ($120)", todayRevenue(sb).rev === 120, todayRevenue(sb));
check("v1.3 upgrade: cups preserved (2, 臭豆腐 excluded)", todayRevenue(sb).cups === 2, todayRevenue(sb));
check("v1.3 upgrade: voided sale kept voided", sb.state.sales[1].voided === true);
check("v1.3 upgrade: deleted 寒天檸檬 carried into 已刪除品項", sb.deletedMenu().length === 1 &&
  sb.deletedMenu()[0].name === "寒天檸檬", sb.deletedMenu().map((m) => m.name));
click($("editBtn", doc));
// deleted 寒天檸檬 got id 15 on upgrade (menu ids 1-14 taken); sortOrder stays 8,
// which collides with 檸檬茶's shifted sortOrder 8, so it lands right after it (index 9)
click(doc.getElementById("menuSection").querySelector('[data-restore-menu="15"]'));
click(doc.getElementById("menuSection").querySelector('[data-restore-menu-confirm="15"]'));
check("v1.3 upgrade: restored 寒天檸檬 back near original position (index 9)",
  sb.liveMenu().findIndex((m) => m.name === "寒天檸檬") === 9 && sb.liveMenu().length === 15,
  sb.liveMenu().map((m) => m.name));
click($("editBtn", doc));
// old v2 key is ignored
const store3 = makeStore();
store3.setItem("xindian_cashregister_v2", JSON.stringify({ menu: [], sales: [{ total: 999 }] }));
ctx = loadFresh(store3);
sb = ctx.sb; doc = ctx.doc;
check("old v2 key ignored: fresh 15-item menu, zero records",
  sb.liveMenu().length === 15 && sb.state.sales.length === 0);
// corrupted v3 JSON falls back to seed
const store4 = makeStore();
store4.setItem("xindian_cashregister_v3", "{not json");
ctx = loadFresh(store4);
sb = ctx.sb; doc = ctx.doc;
check("corrupted v3 JSON falls back to seed menu", sb.liveMenu().length === 15 && sb.state.sales.length === 0);

// ---- Test 15: v14 blue unification (all blue text is #005bd6) ----
check("CSS --cash-ink is OKX lime #bfff00, --change is pink #ff2e8f", /--cash-ink:#bfff00/.test(styleText) && /--change:#ff2e8f/.test(styleText));
check("main total uses theme ink", /\.total-amount\{[^}]*color:var\(--ink\)/.test(styleText));
check("main total is NOT green", !/\.total-amount\{[^}]*var\(--cash-ink\)/.test(styleText));
check("tile name/price use theme ink", /\.tile\{[^}]*color:var\(--ink\)/.test(styleText));
check("today row uses theme ink", /\.today-amount\{[^}]*color:var\(--ink\)/.test(styleText));
check("sheet due amount uses theme ink", /\.due-amount\{[^}]*color:var\(--ink\)/.test(styleText));
check("sheet items line uses theme ink", /\.sheet-items-btn\{[^}]*color:var\(--ink\)/.test(styleText));
check("received display + input green (cash-ink, not blue)", /\.received-display\{[^}]*color:var\(--cash-ink\)/.test(styleText) &&
  /\.received-input\{[^}]*color:var\(--cash-ink\)/.test(styleText));
check("done sums: +收 green, - row theme ink", /\.done-sums\{[^}]*color:var\(--ink\)/.test(styleText) &&
  /\.done-sums \.received\{color:var\(--cash-ink\)\}/.test(styleText) &&
  /\.done-sums \.total\{color:var\(--ink\)\}/.test(styleText));
check("change is red", /\.sheet-change-amount\{[^}]*color:var\(--change\)/.test(styleText) &&
  /\.done-change\{[^}]*color:var\(--change\)/.test(styleText));
check("records rows use theme ink", /\.sale\{[^}]*color:var\(--ink\)/.test(styleText));
check("no dark navy --ink #14264d left", !styleText.includes("#14264d"));
check("fixed light theme, no dark media query", !styleText.includes("prefers-color-scheme: dark"));

// ---- Test 16: export / import backup ----
const store5 = makeStore();
ctx = loadFresh(store5);
sb = ctx.sb; doc = ctx.doc;
sb.addToCart(1);
checkoutWith(sb, doc, 100);
click($("nextOrderBtn", doc));
const anchors = [];
doc._onCreate = (el) => { if (el.tagName === "a") anchors.push(el); };
click($("exportBtn", doc));
check("export shows 已匯出備份 notice", $("toastRoot", doc).textContent.includes("已匯出備份"));
check("export creates download anchor", anchors.length === 1);
check("export filename is a 備份 json", anchors[0] && anchors[0].download.includes("備份") && anchors[0].download.endsWith(".json"),
  anchors[0] && anchors[0].download);
doc._onCreate = null;
const backupJson = JSON.stringify({
  app: "xindian-cashregister",
  menu: sb.state.menu,
  sales: [{ id: 99, subtotal: 60, discount: 0, total: 60, received: 100, change: 40, cups: 1,
    voided: false, createdAt: new Date().toISOString(),
    items: [{ name: "水果茶", category: "果茶類", unitPrice: 60, qty: 1 }] }],
});
const importFile = $("importFile", doc);
importFile.files = [{ __text: backupJson }];
fire(importFile, "change");
check("import modal appears", $("modalRoot", doc).textContent.includes("匯入還原"));
click($("importConfirmBtn", doc));
check("import replaces sales with backup (1 sale $60)", sb.state.sales.length === 1 && sb.state.sales[0].total === 60,
  sb.state.sales.map((s) => s.total));
check("import keeps menu", sb.liveMenu().length === 15);
importFile.files = [{ __text: "{bad json" }];
fire(importFile, "change");
check("bad import file shows error, state unchanged",
  $("toastRoot", doc).textContent.includes("匯入失敗") && sb.state.sales.length === 1);

// ---- Test 17: keyboard input mode + insufficient cash ----
ctx = loadFresh(makeStore());
sb = ctx.sb; doc = ctx.doc;
sb.addToCart(6); // 水果茶 $60
sb.openSheet();
click($("keyboardBtn", doc));
check("keyboard button toggles to input mode", $("sheetRoot", doc).innerHTML.includes('id="receivedInput"'));
setInput($("receivedInput", doc), "50");
check("keyboard input $50: still short", sb.received() === 50 && sb.change() === -10);
check("confirm disabled when short", $("confirmBtn", doc).disabled === true);
check("confirm shows 好 and is disabled when short", $("confirmBtn", doc).textContent === "好" && $("confirmBtn", doc).disabled === true);
check("sheet 找你 shows 0 when short (v118: =找 label is now 找你)", $("sheetRoot", doc).querySelector(".sheet-change-label").textContent === "找你" &&
  $("sheetChangeAmount", doc).textContent === "0");
setInput($("receivedInput", doc), "100");
check("keyboard input $100: change $40", sb.change() === 40);
check("sheet =找 shows 40 once enough", $("sheetChangeAmount", doc).textContent === "40");
check("confirm enabled when enough", $("confirmBtn", doc).disabled === false);
click($("keyboardBtn", doc));
check("鍵 toggles back to display mode", !!$("receivedDisplay", doc) && $("receivedDisplay", doc).textContent === "100");
click($("sheetCloseBtn", doc));
check("× closes sheet without sale", sb.state.sales.length === 0 && $("sheetRoot", doc).innerHTML === "");

// ---- Test 18: v27 port — one-char labels, no $, green cash box, 鍵/收, done screen, 合/編, bold+big numbers, bigger records ----
check("money() has no $: 1234 -> 1,234, 0 -> 0", sb.money(1234) === "1,234" && sb.money(0) === "0", sb.money(1234));
check("no currency $ in index.html", !/\$\d/.test(html) && !html.includes('"$"'));
check("sw.js cache is v15", fs.readFileSync(path.join(__dirname, "sw.js"), "utf8").includes("xindian-cashregister-v15"));
check("main screen has no 點 label (removed)", !html.includes('<span class="total-label">點</span>'));

ctx = loadFresh(makeStore());
sb = ctx.sb; doc = ctx.doc;
check("main screen edit button shows 編", $("editBtn", doc).textContent === "編");
sb.addToCart(1); // 紅茶 $30
sb.addToCart(2); // 青茶 $35 -> total 65
check("main screen total has no $", $("totalAmount", doc).textContent === "65");
sb.openSheet();
check("sheet label 收你 (v118: +收 is now 收你)", $("sheetRoot", doc).innerHTML.includes(">收你</label>"));
check("sheet label 總共 (v118: -點 is now 總共)", $("sheetRoot", doc).innerHTML.includes('<p class="due-label">總共</p>'));
check("sheet has no 折扣 button", !$("sheetRoot", doc).querySelector("#addDiscountBtn"));
check("sheet keyboard toggle shows 鍵", $("keyboardBtn", doc).textContent === "鍵");
sb.tapBill(100);
check("sheet 找你 shows 35 once received is enough (v118: =找 label is now 找你)", $("sheetRoot", doc).querySelector(".sheet-change-label").textContent === "找你" &&
  $("sheetChangeAmount", doc).textContent === "35");
check("sheet has no old changeLabel/changeAmount ids", !doc.querySelector("#changeLabel") && !doc.querySelector("#changeAmount"));
check("cash box number green (cash-ink)", /\.received-display\{[^}]*color:var\(--cash-ink\)/.test(styleText) &&
  /\.received-input\{[^}]*color:var\(--cash-ink\)/.test(styleText));
check("confirm button is just 好 (no number)", $("confirmBtn", doc).textContent === "好");
click($("keyboardBtn", doc));
check("keyboard toggle shows 收 when open", $("keyboardBtn", doc).textContent === "收" && !!$("receivedInput", doc));
click($("keyboardBtn", doc));
check("keyboard toggle back to 鍵", $("keyboardBtn", doc).textContent === "鍵" && !!$("receivedDisplay", doc));
click($("clearReceivedBtn", doc));
check("confirm stays 好 and disabled when short", $("confirmBtn", doc).textContent === "好" && $("confirmBtn", doc).disabled === true);
check("sheet has no 找零 breakdown row", !$("sheetRoot", doc).querySelector("#sheetBreakdown"));
sb.tapBill(100);
click($("confirmBtn", doc)); // total 65, received 100, change 35
check("done screen has no 結帳完成 title", !$("sheetRoot", doc).textContent.includes("結帳完成") &&
  !doc.querySelector(".done-title"));
check("done =找 label left of big number, same line", (() => {
  const line = doc.querySelector(".done-change-row");
  return !!line && line.querySelector(".done-change-label").textContent === "=找" &&
    line.querySelector(".done-change").textContent === "35";
})());
check("done screen has no breakdown chips", !doc.querySelector(".done-chips"));
check("done sums: first row +收 100, second row -點 65, no dot between", (() => {
  const rows = doc.querySelectorAll(".done-sums");
  const t1 = rows[0].textContent, t2 = rows[1].textContent;
  return rows.length === 2 && /\+收\s*100/.test(t1) && /-\s*65/.test(t2) && !t2.includes("點") &&
    t1.indexOf("·") === -1 && t2.indexOf("·") === -1 &&
    !rows[0].className.includes("has-discount");
})());
check("total amount 100px font-black", /\.total-amount\{[^}]*font-size:100px/.test(styleText) &&
  /\.total-amount\{[^}]*font-weight:900/.test(styleText));
check("tile price 20px font-black", /\.tile-price\{[^}]*font-size:20px/.test(styleText) &&
  /\.tile-price\{[^}]*font-weight:900/.test(styleText));
check("tile price soldout stays 16px/600", /\.tile\.soldout \.tile-price\{font-size:16px;font-weight:600/.test(styleText));
check("today amount 30px font-black", /\.today-amount\{[^}]*font-size:30px/.test(styleText) &&
  /\.today-amount\{[^}]*font-weight:900/.test(styleText));
check("today meta numbers 18px font-black", /\.today-meta \.num\{font-size:18px;font-weight:900\}/.test(styleText));
check("sheet labels +收/-點/=找 are 24px", /\.due-label\{[^}]*font-size:24px/.test(styleText) &&
  /\.sheet-change-label\{[^}]*font-size:24px/.test(styleText) &&
  /\.received-head label\{[^}]*font-size:24px/.test(styleText));
check("done 找 label 32px, number 110px", /\.done-change-label\{[^}]*font-size:32px/.test(styleText) &&
  /\.done-change\{[^}]*font-size:110px/.test(styleText));
check("done sums labels 32px, numbers 110px", /\.done-sums\{[^}]*font-size:32px/.test(styleText) &&
  /\.done-sums \.num\{[^}]*font-size:110px/.test(styleText));
check("no has-discount rules left in CSS", !styleText.includes("has-discount"));
check("records bigger: time 16, summary 18, total 20, detail 18", /\.sale-time\{[^}]*font-size:16px/.test(styleText) &&
  /\.sale-summary\{[^}]*font-size:18px/.test(styleText) &&
  /\.sale-total\{[^}]*font-size:20px/.test(styleText) &&
  /\.sale-detail\{[^}]*font-size:18px/.test(styleText));

// no-discount sale -> sums have no has-discount class, no 折扣 anywhere; records detail keeps 合計/現金收款/找零 labels
ctx = loadFresh(makeStore());
sb = ctx.sb; doc = ctx.doc;
sb.addToCart(1); sb.addToCart(1); // 紅茶×2 60
sb.openSheet();
checkoutWith(sb, doc, 100); // total 60, change 40
check("done sums have no has-discount class", !doc.querySelector(".done-sums").className.includes("has-discount"));
check("done sums show no 折扣, change 40", !doc.querySelector(".done-sums.second").textContent.includes("折扣") &&
  doc.querySelector(".done-change").textContent === "40");
click($("nextOrderBtn", doc));
openRecords(doc);
openSaleRow(doc, 1);
check("records detail keeps 合計/現金收款/找零 labels", $("todaySection", doc).textContent.includes("合計") &&
  $("todaySection", doc).textContent.includes("現金收款") &&
  $("todaySection", doc).textContent.includes("找零"));

// ---- Test 19: v5 port of the v14 offline-board v4 copy ----
// Main screen: 點 (not 合), 清 (not 清空). Done screen: 點收 row on top, 找 below.
check("v5: title is 新店收銀機", html.includes("<title>新店收銀機</title>"));
check("v5: STORAGE_KEY is xindian_cashregister_v3",
  html.includes('var STORAGE_KEY = "xindian_cashregister_v3"'));
check("v5: service-worker registration present",
  html.includes('navigator.serviceWorker.register("../../sw.js")'));
check("v5: no stale 1.8 version comment", !html.includes("新店收銀機 1.8"));
check("v5: export app tag is xin-dian-shou-yin-ji-v14-offline", html.includes('app: "xin-dian-shou-yin-ji-v14-offline"'));
check("v5: no 清空 anywhere in HTML", !html.includes("清空"));
ctx = loadFresh(makeStore());
sb = ctx.sb; doc = ctx.doc;
check("v5: static main total has no 點 label", !html.includes('<span class="total-label">點</span>'));
check("v5: static clear button is 清", html.includes('id="clearBtn">清</button>'));
sb.addToCart(1); // 紅茶 $30
sb.addToCart(6); // 水果茶 $60 -> total 90
check("v5: clear button empties the order", (() => { click($("clearBtn", doc)); return sb.itemCount() === 0; })());
sb.addToCart(1); sb.addToCart(6);
sb.openSheet();
sb.tapBill(100);
click($("confirmBtn", doc)); // total 90, received 100, change 10
check("v5: done 點收 row comes before 找 row in DOM",
  $("sheetRoot", doc).innerHTML.indexOf("done-sums") < $("sheetRoot", doc).innerHTML.indexOf("done-change-row"));
check("v5: done sums first row +收 100, second row -點 90", (() => {
  const rows = $("sheetRoot", doc).querySelectorAll(".done-sums");
  return rows.length === 2 && /\+收\s*100/.test(rows[0].textContent) && /-\s*90/.test(rows[1].textContent) && !rows[1].textContent.includes("點");
})());
check("v5: done 找 row shows 10 below the sums",
  doc.querySelector(".done-change-row").querySelector(".done-change").textContent === "10");

// ---- Test 20: v6-v15 port of the v14 offline-board v4 copy ----
// v6/v10/v12: bills bigger (padding 20px, 24px). v7/v9: quick row + confirm back to
// small. v8: 收款 button 110x110, font 70px. v13/v14: 找 label 24px, same as 點 24px.
// v15: received box number 64px.
check("v6-v15: bills padding 20px, font 24px", /\.bills button\{[^}]*padding:20px 0/.test(styleText) &&
  /\.bills button\{[^}]*font-size:24px/.test(styleText));
check("v6-v15: quick row stays small (padding 12px, no font-size)", (() => {
  // base rule is still small; 強介面 (default on) enlarges it via its own
  // :root[data-strong="1"] override -- that is intentional, not a regression
  const base = styleText.match(/\.quick-row button\{[^}]*\}/);
  const strong = styleText.match(/:root\[data-strong="1"\] \.quick-row button\{[^}]*\}/);
  return !!base && /padding:12px 0/.test(base[0]) && !/font-size:/.test(base[0]) &&
    !!strong && /font-size:21px/.test(strong[0]);
})());
check("v6-v15: confirm button stays small (padding 16px, font 20px)",
  /\.btn-confirm\{[^}]*padding:16px 0/.test(styleText) &&
  /\.btn-confirm\{[^}]*font-size:20px/.test(styleText) &&
  !styleText.includes(".sheet-body .btn-confirm"));
check("v6-v15: 收款 button 110x110, font 70px",
  /\.btn-checkout\{[^}]*width:110px/.test(styleText) &&
  /\.btn-checkout\{[^}]*height:110px/.test(styleText) &&
  /\.btn-checkout\{[^}]*font-size:70px/.test(styleText));
check("v6-v15: =找 label 24px, -點 label 24px",
  /\.sheet-change-label\{[^}]*font-size:24px/.test(styleText) &&
  /\.due-label\{[^}]*font-size:24px/.test(styleText));
check("v6-v15: received box number 64px",
  /\.received-display\{[^}]*font-size:64px/.test(styleText) &&
  /\.received-input\{[^}]*font-size:64px/.test(styleText));
check("v6-v15: 1.3 deletedMenu migration block kept", html.includes("舊版 1.3 的已刪除品項") &&
  html.includes("if (Array.isArray(p.deletedMenu))"));
check("v6-v15: backup filename is 新店收銀機v14備份-",
  html.includes('a.download = "新店收銀機v14備份-"'));


// ---- Test 21: v16-v23 port of the v14 offline-board v4 copy ----
// v16/v17: 收款 button -> 收, min-width 108px. v22: 收 -> 好.
// v18: done sums 收 before 點. v19: equation -點 / =找.
// v20/v23: done 收/點 amounts have no thousands comma. v21/v22: total 52px.
check("v16-v23: main button text is 好, aria-label 收款結帳 kept, 110x110",
  html.includes('id="checkoutBtn" aria-label="收款結帳" disabled>好</button>') &&
  /\.btn-checkout\{[^}]*width:110px/.test(styleText) &&
  /\.btn-checkout\{[^}]*height:110px/.test(styleText));
ctx = loadFresh(makeStore());
sb = ctx.sb; doc = ctx.doc;
sb.addToCart(15); // 臭豆腐大 $100
for (let i = 0; i < 9; i++) sb.addToCart(15); // x10 -> 1000
sb.addToCart(1); // 紅茶 $30 -> total 1030
check("v16-v23: main total 1030 (no comma on main screen)", $("totalAmount", doc).textContent === "1030");
sb.openSheet();
sb.tapBill(1000); sb.tapBill(1000); // received 2000
click($("confirmBtn", doc)); // total 1030, received 2000, change 970
check("v16-v23: done sums first row +收 2000, second row -點 1030, no comma anywhere", (() => {
  const rows = $("sheetRoot", doc).querySelectorAll(".done-sums");
  const t = rows[0].textContent + rows[1].textContent;
  return rows.length === 2 && /\+收\s*2000/.test(rows[0].textContent) && /-\s*1030/.test(rows[1].textContent) && !rows[1].textContent.includes("點") && t.indexOf(",") === -1;
})());
check("v16-v23: - lives in the theme-ink .total span, +收 in the green .received span", (() => {
  const rows = $("sheetRoot", doc).querySelectorAll(".done-sums");
  const total = rows[1].querySelector(".total");
  const received = rows[0].querySelector(".received");
  return !!total && /-\s*1030/.test(total.textContent) && !total.textContent.includes("點") && !!received && received.textContent.includes("+收") &&
    /\.done-sums \.total\{color:var\(--ink\)\}/.test(styleText) &&
    /\.done-sums \.received\{color:var\(--cash-ink\)\}/.test(styleText);
})());
check("v16-v23: done change label is =找 (red), number 970", (() => {
  const line = doc.querySelector(".done-change-row");
  return !!line && line.querySelector(".done-change-label").textContent === "=找" &&
    line.querySelector(".done-change").textContent === "970";
})());
check("v16-v23: total amount 100px font-black", /\.total-amount\{[^}]*font-size:100px/.test(styleText) &&
  /\.total-amount\{[^}]*font-weight:900/.test(styleText));

// ---- Test 22: v24-v38 port of the v14 offline-board v4 copy ----
// v24: sheet also an equation (+收/-點/=找). v25/v32: sheet + done items lose ×.
// v26/v27: done +收, color swap (收 green, 點 blue). v28: main total no comma.
// v29/v31: done three rows, 2px gaps (first row 12px), centered. v30: 找 number 110px = 收.
// v33/v34: items joiner 、 -> space (sheet + done). v35/v37/v38: sheet top-right
// 還差 removed, red 找 added, label =找, smaller (28px/32px). v36: 份 removed.
check("v24-v38: itemsLineHTML takes (lines, sep, joiner)",
  html.includes("function itemsLineHTML(lines, sep, joiner)"));
check("v24-v38: done rows 2px gaps (first row 12px)",
  /\.done-sums\{margin-top:12px/.test(styleText) &&
  /\.done-sums\.second\{margin-top:2px\}/.test(styleText) &&
  /\.done-change-row\{margin-top:2px/.test(styleText));
check("v24-v38: done rows centered",
  /\.done-sums\{[^}]*text-align:center/.test(styleText) &&
  /\.done-change-row\{[^}]*justify-content:center/.test(styleText));
check("v24-v38: done 找 number 110px equals 收 number 110px",
  /\.done-change\{[^}]*font-size:110px/.test(styleText) &&
  /\.done-sums \.num\{[^}]*font-size:110px/.test(styleText));
check("v24-v38: sheet =找 is red",
  /\.sheet-change-label\{[^}]*color:var\(--change\)/.test(styleText) &&
  /\.sheet-change-amount\{[^}]*color:var\(--change\)/.test(styleText));
ctx = loadFresh(makeStore());
sb = ctx.sb; doc = ctx.doc;
sb.addToCart(1); // 紅茶 $30
sb.addToCart(2); // 青茶 $35 -> total 65
sb.openSheet();
check("v24-v38: sheet items 紅茶30×1杯 青茶35×1杯 (v119-v125: price + ×cups, space join)", (() => {
  const t = $("sheetRoot", doc).querySelector(".sheet-items").textContent;
  return t.includes("紅茶30×1杯 青茶35×1杯") && !t.includes("、");
})());
check("v24-v38: sheet =找 shows 0 when nothing received",
  $("sheetChangeAmount", doc).textContent === "0");
sb.tapBill(100);
check("v24-v38: sheet =找 shows 35 after tapBill 100",
  $("sheetChangeAmount", doc).textContent === "35");
click($("confirmBtn", doc)); // total 65, received 100, change 35
check("v24-v38: done first row +收 100, second row -點 65", (() => {
  const rows = $("sheetRoot", doc).querySelectorAll(".done-sums");
  return rows.length === 2 && /\+收\s*100/.test(rows[0].textContent) && /-\s*65/.test(rows[1].textContent) && !rows[1].textContent.includes("點");
})());
check("v24-v38: done =找 35 in third row", (() => {
  const line = $("sheetRoot", doc).querySelector(".done-change-row");
  return !!line && line.querySelector(".done-change-label").textContent === "=找" &&
    line.querySelector(".done-change").textContent === "35";
})());
check("v24-v38: done items 紅茶1 青茶1 (space, no ×, no 、)", (() => {
  const t = $("sheetRoot", doc).querySelector(".done-items").textContent;
  return t.includes("紅茶1 青茶1") && !t.includes("×") && !t.includes("、");
})());
check("v24-v38: main total 1090 no comma; sheet =找 815 (1000-185)", (() => {
  const c2 = loadFresh(makeStore());
  const sb2 = c2.sb, doc2 = c2.doc;
  for (let i = 0; i < 10; i++) sb2.addToCart(15); // 臭豆腐大 $100 x10
  sb2.addToCart(6); // 水果茶 $60
  sb2.addToCart(1); // 紅茶 $30 -> total 1090
  const mainOk = $("totalAmount", doc2).textContent === "1090";
  const c3 = loadFresh(makeStore());
  const sb3 = c3.sb, doc3 = c3.doc;
  sb3.addToCart(2); // 青茶 $35
  sb3.addToCart(3); // 冬瓜青茶 $30
  sb3.addToCart(5); // 海尼根 $60
  sb3.addToCart(6); // 水果茶 $60 -> total 185
  sb3.openSheet();
  sb3.tapBill(1000);
  const sheetOk = $("sheetChangeAmount", doc3).textContent === "815";
  return mainOk && sheetOk;
})());

// ---- Test 23: v87 voice + v2.2 port ----
check("v87: SPEECH_RATE is 1.5", html.includes("var SPEECH_RATE = 1.5"));
check("v87: 53 audio tags, 52 distinct inlined MP3 blobs as data:audio/mpeg", (() => {
  const tags = [...html.matchAll(/<audio[^>]*>/g)];
  const blobs = [...html.matchAll(/data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)/g)];
  const crypto = require("crypto");
  const distinct = new Set(blobs.map((b) => crypto.createHash("sha256").update(Buffer.from(b[1], "base64")).digest("hex")));
  // v2.6: the 53rd tag is the dynamic <audio id="speechQueueAudio"> player
  // (no src of its own); the 52 inlined blobs are all distinct ID3 MP3s
  // (47 in v2.5 + 5 new: 你 ni, 總共 zongGong, 元 yuan2, 兩 num-liang3, 杯 bei1)
  const bare = tags.filter((t) => !t[0].includes("data:audio"));
  return tags.length === 53 && blobs.length === 52 && distinct.size === 52 &&
    blobs.every((b) => Buffer.from(b[1], "base64").subarray(0, 3).toString() === "ID3") &&
    bare.length === 1 && bare[0][0].includes('id="speechQueueAudio"');
})());
check("v87: no data:application/octet-stream audio left (WebView/Chrome refuses it, silent)",
  !html.includes("data:application/octet-stream")); 
check("v87: hao + confirm-checkout + item audio ids present",
  ["haoAudio", "confirmCheckoutAudio", "item-hong-cha", "item-qing-cha", "num-bai3", "num-qian1", "zhao", "shou", "dian"]
    .every((id) => html.includes('id="' + id + '"')));
check("v2.6: sheet repeat button removed (v128), done repeat button stays", !html.includes("repeatSheetBtn") && html.includes("repeatOrderBtn"));
check("v87: confirm button label is 好 in sheet HTML", html.includes('aria-label="好，確認結帳">好</button>'));
check("v87: title is 新店收銀機, STORAGE_KEY v3, sw registration present",
  html.includes("<title>新店收銀機</title>") &&
  html.includes('var STORAGE_KEY = "xindian_cashregister_v3"') &&
  html.includes('navigator.serviceWorker.register("../../sw.js")'));

// ---- Test 24: v2.3 native TTS bridge for custom items ----
const javaSrc = fs.readFileSync(path.join(__dirname, "app", "src", "com", "t3e3c", "cashregister", "MainActivity.java"), "utf8");
check("v2.3: shell exposes AndroidTTS bridge with zh-TW, 1.5x, pitch 1.0, done callback",
  javaSrc.includes('addJavascriptInterface(new TtsBridge(), "AndroidTTS")') &&
  javaSrc.includes("android.speech.tts.TextToSpeech") &&
  javaSrc.includes("new java.util.Locale(\"zh\", \"TW\")") &&
  javaSrc.includes("setSpeechRate(1.5f)") && javaSrc.includes("setPitch(1.0f)") &&
  javaSrc.includes("UtteranceProgressListener") && javaSrc.includes("__androidTtsDone") &&
  javaSrc.includes("tts.shutdown()"));
check("v2.3: JS device-voice path tries AndroidTTS first, falls back to speechSynthesis, stops it on stop", (() => {
  const fn = code.slice(code.indexOf("function speakWithDeviceVoice"), code.indexOf("function speakGoodFallback"));
  return fn.indexOf("window.AndroidTTS") !== -1 &&
    fn.indexOf("window.AndroidTTS") < fn.indexOf("window.speechSynthesis") &&
    code.includes("window.__androidTtsDone = function") &&
    code.includes("androidTtsPending") &&
    code.includes('if (window.AndroidTTS && window.AndroidTTS.stop) window.AndroidTTS.stop()') &&
    code.includes("AndroidTTS.warmUp");
})());
check("v2.3: 臭豆腐大 / 巨無霸 / 兒童餐 / 美味蟹堡 already have pre-recorded audio (bridge is only for the rest)",
  ["\"臭豆腐大\"", "\"巨無霸\"", "\"兒童餐\"", "\"美味蟹堡\""].every((n) => code.includes(n + ': "item-')));
check("v2.3: pre-recorded items still go through speakSequence first (bridge only for no-recording items)",
  code.includes('var audioId = ITEM_AUDIO_IDS[name];') &&
  code.indexOf('speakSequence([audioId]') < code.indexOf('speakWithDeviceVoice(name + chineseNumberText(price))'));
check("v2.3: custom items go through AndroidTTS (runtime, fake bridge)", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb;
  const calls = [];
  let stops = 0;
  sb.window.AndroidTTS = {
    speak(text, id) { calls.push({ text, id }); sb.window.__androidTtsDone(id); },
    stop() { stops++; },
    warmUp() {},
  };
  // 三分甜 45 / 辣味雞塊 60 / 豆皮 20: no pre-recorded audio -> native TTS, text is name + Chinese price
  sb.speakItem("\u4e09\u5206\u751c", 45);
  // every other unrecorded custom item on the user's phone uses the same path
  sb.speakItem("\u8fa3\u5473\u96de\u584a", 60);
  sb.speakItem("\u8c46\u76ae", 20);
  return calls.length === 3 &&
    calls[0].text === "\u4e09\u5206\u751c\u56db\u5341\u4e94" &&
    calls[1].text === "\u8fa3\u5473\u96de\u584a\u516d\u5341" &&
    calls[2].text === "\u8c46\u76ae\u4e8c\u5341" &&
    stops >= 3; // each speak stops the previous utterance first
})());
check("v2.3: speakItemsQty (done screen) custom-only lines chain through AndroidTTS, onDone fires per segment", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb;
  const calls = [];
  sb.window.AndroidTTS = {
    speak(text, id) { calls.push(text); sb.window.__androidTtsDone(id); },
    stop() {},
    warmUp() {},
  };
  sb.speakItemsQty([
    { name: "\u4e09\u5206\u751c", qty: 2 },
    { name: "\u8fa3\u8106\u8178", qty: 1 },
    { name: "\u4e39\u4e39\u6f22\u5821", qty: 1 },
  ]);
  return calls.length === 1 && calls[0] === "\u4e09\u5206\u751c\u4e8c\u3001\u8fa3\u8106\u8178\u4e00\u3001\u4e39\u4e39\u6f22\u5821\u4e00";
})());
check("v2.3: stop cancels a pending native utterance and its late callback does not fire onDone", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb;
  const calls = [];
  sb.window.AndroidTTS = {
    speak(text, id) { calls.push(id); /* no callback: still speaking */ },
    stop() {},
    warmUp() {},
  };
  let done = false;
  sb.speakWithDeviceVoice("\u4e09\u5206\u751c\u56db\u5341\u4e94", () => { done = true; });
  if (calls.length !== 1) return false;
  sb.stopDeviceSpeech();
  sb.window.__androidTtsDone(calls[0]);
  return done === false;
})());
check("v2.3: without a bridge, device voice still falls back to speechSynthesis (Space/browser)", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb;
  // loadFresh provides speechSynthesis but no AndroidTTS
  return sb.window.AndroidTTS === undefined &&
    code.includes("if (!window.speechSynthesis || !window.SpeechSynthesisUtterance)");
})());

// ---- Test 25: v88 checkout-sheet items row speaks (v2.4 port) ----
check("v88: sheet items row is a speak button (sheetItemsBtn, data-speak, not a plain <p>)",
  html.includes('id="sheetItemsBtn"') && html.includes('class="sheet-items-btn"') &&
  code.includes('$("sheetItemsBtn").onclick = function () {') &&
  code.includes('speakItemsQty(cartLines()') &&
  !/\.sheet-items p\{/.test(styleText));
check("v88: done screen still uses the same speakItemsQty (shared function, not speakDoneItems)",
  code.includes('function speakItemsQty(lines, totalAmount)') && !code.includes("speakDoneItems"));
check("v88: tapping the sheet items row speaks the items via AndroidTTS for custom items", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb; const doc = c.doc;
  // add a custom item with no pre-recorded audio, as the user does on the phone
  click($("editBtn", doc));
  setInput($("new-name", doc), "四季春");
  setInput($("new-price", doc), "45");
  click($("addItemBtn", doc));
  click($("editBtn", doc));
  const item = sb.liveMenu().find((m) => m.name === "四季春");
  if (!item) return false;
  sb.addToCart(item.id);
  sb.openSheet();
  const btn = $("sheetItemsBtn", doc);
  if (!btn || !btn.hasAttribute("data-speak")) return false;
  const calls = [];
  sb.window.AndroidTTS = {
    speak(text, id) { calls.push(text); sb.window.__androidTtsDone(id); },
    stop() {},
    warmUp() {},
  };
  const before = sb.itemCount();
  click(btn);
  return calls.length === 1 && calls[0] === "四季春四十五、一杯" &&
    sb.itemCount() === before && sb.state.sales.length === 0;
})());
check("v88: sheet items row still shows the items line (no layout change)", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb; const doc = c.doc;
  sb.addToCart(1); // 紅茶 $30
  sb.addToCart(2); // 青茶 $35
  sb.openSheet();
  const t = $("sheetRoot", doc).querySelector(".sheet-items").textContent;
  return t.includes("紅茶") && t.includes("青茶");
})());

// ---- Test 26: v2.5 port of the 點收找 live copy (2026-12-23 07:33) ----
check("v2.5: 20 themes in THEME_OPTIONS, in order", (() => {
  const m = code.match(/var THEME_OPTIONS = \[([^\]]*)\]/);
  if (!m) return false;
  const names = m[1].split(",").map((s) => s.trim().replace(/"/g, ""));
  return names.length === 20 && JSON.stringify(names) === JSON.stringify([
    "dark", "light", "black-yellow", "neon-pink", "flame", "neon-blue",
    "ultra-green", "pure-black", "ultra-pink", "ultra-red", "ultra-yellow",
    "ultra-cyan", "van-gogh", "night-red", "night-yellow", "night-cyan",
    "night-blue", "night-purple", "jun-coast", "jun-vinyl",
  ]);
})());
check("v2.5: 20 theme buttons on screen", (html.match(/data-theme-choice="/g) || []).length === 20);
check("v2.5: removed themes are gone (老街收據/故宮金/多巴胺/最強模式/超級省電)",
  !html.includes("老街收據") && !html.includes("故宮金") && !html.includes("多巴胺") &&
  !html.includes("最強模式") && !html.includes("超級省電"));
check("v2.5: 8 sound options", (html.match(/data-sound="/g) || []).length === 8);
check("v2.5: 強介面 default on, 更強選單 default off",
  html.includes('document.documentElement.setAttribute("data-strong", savedStrong === "0" ? "0" : "1")') &&
  html.includes('document.documentElement.setAttribute("data-menu-strong", savedMenuStrong === "1" ? "1" : "0")'));
check("v2.5: music + Spotify default off and mutually exclusive",
  code.includes('var musicChoice = "0"') && code.includes('var spotifyChoice = "0"') &&
  code.includes('if (musicChoice === "1" && spotifyChoice === "1") spotifyChoice = "0"'));
check("v2.5: Spotify playlist is lofi beats 37i9dQZF1DWWQRwui0ExPn",
  html.includes("spotify:playlist:37i9dQZF1DWWQRwui0ExPn"));
check("v2.5: 全支付掃碼 default on (demo only)",
  code.includes('var pxpayChoice = "1"') && code.includes('if (localStorage.getItem(PXPAY_KEY) === "0") pxpayChoice = "0"'));
check("v2.5: today row wraps instead of clipping (44,935/119筆/712杯)",
  /\.today-btn\{[^}]*flex-wrap:wrap/.test(styleText) &&
  styleText.includes("今日那排一定放得下"));
check("v2.5: STORAGE_KEY is still v3, Space key is gone",
  code.includes('var STORAGE_KEY = "xindian_cashregister_v3"') &&
  !html.includes("xin-dian-shou-yin-ji-v14-offline-v4-fu-ben-space-v1"));
check("v2.5: 1.3 deletedMenu migration sits OUTSIDE the sales forEach", (() => {
  const mig = code.indexOf("舊版 1.3 的已刪除品項");
  if (mig < 0) return false;
  const salesForEach = code.indexOf("p.sales.forEach");
  const forEachClose = code.indexOf("\n  });", salesForEach);
  return mig > forEachClose;
})());
// ---- Test 27: v2.6 port of the 點收找 live copy (2026-12-24 00:30, v130) ----
// v102-v106 全支付掃碼與完成畫面改放真的個人 QR（陽光男孩，客人掃碼自己輸金額轉帳），
// 示意 QR 與「示意畫面，不會真的扣款」拿掉；v107 主畫面多一顆「設」小鈕，設定搬上去展開；
// v108 完成畫面下一單改成「好」一個字；v109-v118 收你／總共／找你三格與面額、剛好／+10／清除
// 按了會說話；v119-v125 品項那排顯示單價加 ×杯數、1 杯也寫 ×1杯、按了念品項加總共；
// v123 按下結帳按鈕先念品項加總共再開 sheet、sheet 開著換品項自動再念；
// v126-v127 面額與剛好／+10／清除按了念收你加元、找你加元，找 0 不念、兩個都 0 安靜；
// v128 收你／找你兩格按了念收你加元、找你加元，結帳 sheet 的重鈕拿掉；
// v129 開始那句總共後面加元；v130 找你那格按了只念找你加元。
check("v2.6: PX Pay shows the real personal QR (2 inlined JPEGs, scan + done), demo QR gone",
  (html.match(/data:image\/jpeg;base64/g) || []).length === 2 &&
  html.includes('class="pxpay-qr"') && html.includes("done-pxpay") &&
  !html.includes("示意畫面") && !html.includes("不會真的扣款") &&
  !html.includes(".pxpay-qr svg"));
check("v2.6: settings button 設 expands the settings panel in place",
  html.includes('id="settingsBtn"') && html.includes('id="settingsPanel"') &&
  code.includes('$("settingsBtn").onclick = function () {') &&
  code.includes("panel.hidden = !open;"));
check("v2.6: pressing checkout speaks items+total first, then opens the sheet",
  code.includes('$("checkoutBtn").onclick = function () { speakSheetItemsAndTotal(); openSheet(); }') &&
  code.includes("function speakSheetItemsAndTotal()") &&
  code.includes("speakItemsQty(cartLines().map(function (l) {"));
check("v2.6: items+total speech ends with 總共+數字+元",
  code.includes('["zongGong"].concat(chineseNumberAudioIds(totalAmount)).concat(["yuan2"])'));
check("v2.6: sheet items row tap speaks items+total (not just items)",
  code.includes('$("sheetItemsBtn").onclick = function () {') &&
  code.includes("}), total());"));
check("v2.6: sheet re-speaks items+total when items change while open",
  code.includes("function speakSheetItemsAndTotalIfChanged()") &&
  code.includes("speakSheetItemsAndTotalIfChanged();"));
check("v2.6: items row always shows ×N杯, 1 cup included", (() => {
  const c = loadFresh(makeStore());
  const sb = c.sb; const doc = c.doc;
  sb.addToCart(1); // 紅茶 $30
  sb.addToCart(2); sb.addToCart(2); // 青茶 $35 x2
  sb.openSheet();
  const t = $("sheetRoot", doc).querySelector(".sheet-items").textContent;
  return t.includes("紅茶30×1杯") && t.includes("青茶35×2杯");
})());
check("v2.6: bills / 剛好 / +10 / 清除 / 收你 speak 收你+元、找你+元, 0 skipped, both 0 silent",
  code.includes("function speakBillReceivedAndChange(receivedAmount, changeAmount)") &&
  code.includes('if (receivedValue > 0) ids = ids.concat(["shou", "ni"])') &&
  code.includes('if (changeValue > 0) ids = ids.concat(["zhao", "ni"])') &&
  code.includes("if (!ids.length) { stopSpeech(); return; }"));
check("v2.6: 找你 big number speaks only 找你+元, silent at 0",
  code.includes("function speakSheetChangeOnly(changeAmount)") &&
  code.includes('$("sheetChangeBtn").onclick = function () { speakSheetChangeOnly(change()); };') &&
  code.includes("if (!(changeValue > 0)) { stopSpeech(); return; }"));
check("v2.6: 總共 big number still speaks only 總共+數字, no 元",
  code.includes("function speakSheetDue(amount) {") &&
  code.includes('speakSequence(["zongGong"].concat(chineseNumberAudioIds(amount)));'));
check("v2.6: new pre-recorded audio ids exist (你 / 總共 / 元 / 兩 / 一 / 杯)",
  ["ni", "zongGong", "yuan2", "num-liang3", "num-yi1", "bei1"].every((id) => html.includes('id="' + id + '"')));
check("v2.6: 1杯 speaks 一杯, 2杯 speaks 兩杯 (not 二杯)",
  code.includes('l.qty === 2 ? ["num-liang3"]') && code.includes('(l.qty === 2 ? "兩" : chineseNumberText(l.qty)) + "杯"'));
check("v2.6: sw.js cache is v15", (() => {
  const sw = fs.readFileSync(path.join(__dirname, "sw.js"), "utf8");
  return sw.includes('var CACHE = "xindian-cashregister-v15"');
})());

console.log(failures === 0 ? "\nALL TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
