// Node test: load cashregister/index.html's <script> in a minimal DOM stub (vm)
// and exercise the real register logic: menu, totals, checkout math, void, persistence.
const fs = require("fs");
const vm = require("vm");

const html = fs.readFileSync("/home/hatch/workspace/apk-build/cashregister/index.html", "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error("NO SCRIPT"); process.exit(1); }
const code = m[1];

class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.style = {};
    this._text = ""; this._html = "";
    this.hidden = false; this.value = ""; this.checked = false; this.disabled = false;
    this.className = "";
    this.classList = { add() {}, remove() {}, contains() { return false; } };
    this.onclick = null; this.listeners = {};
  }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  querySelector() { return new El("div"); }
  focus() {}
  blur() {}
  set textContent(v) { this._text = String(v); }
  get textContent() { return this._text; }
  set innerHTML(v) { this._html = String(v); this.children = []; }
  get innerHTML() { return this._html; }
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

function loadFresh(store) {
  const els = {};
  const popstateHandlers = [];
  const histStack = [{}]; // one initial entry, like a freshly loaded page
  const historyMock = {
    pushState: () => { histStack.push({}); },
    back: () => {
      if (histStack.length > 1) {
        histStack.pop();
        popstateHandlers.slice().forEach((f) => f({}));
      }
    },
    get length() { return histStack.length; },
  };
  const sandbox = {
    console,
    localStorage: store,
    window: {
      addEventListener: (t, f) => { if (t === "popstate") popstateHandlers.push(f); },
    },
    history: historyMock,
    document: {
      getElementById: (id) => { if (!els[id]) els[id] = new El("div"); return els[id]; },
      createElement: (tag) => new El(tag),
      createTextNode: (t) => { const e = new El("#text"); e.textContent = t; return e; },
      activeElement: null,
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return { sb: sandbox, els, historyMock, histStack };
}

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("PASS:", name);
  else { failures++; console.log("FAIL:", name, extra === undefined ? "" : JSON.stringify(extra)); }
}
function todayRevenue(sb) {
  const today = new Date().toDateString();
  const list = sb.state.sales.filter((s) => new Date(s.ts).toDateString() === today && !s.voided);
  let rev = 0, cups = 0;
  list.forEach((s) => { rev += s.total; cups += s.cups; });
  return { rev, cups, count: list.length };
}

// ---- Test 1: fresh start is empty, menu is the 15 items in order ----
const store = makeStore();
const { sb, els, historyMock, histStack } = loadFresh(store);
check("menu has 15 items", sb.state.menu.length === 15, sb.state.menu.length);
const names = sb.state.menu.map((i) => i.name + " $" + i.price);
check("menu order/prices", JSON.stringify(names) === JSON.stringify([
  "紅茶 $30", "青茶 $35", "冬瓜青茶 $30", "冬瓜茶 $30", "海尼根 $60",
  "水果茶 $60", "鮮奶茶 $60", "可可鮮奶 $60", "寒天檸檬 $60",
  "檸檬茶 $50", "凍檸冬瓜 $50", "鮮奶茶 $50",
  "臭豆腐 $60", "臭豆腐 $70", "臭豆腐 $100",
]), names);
const milkTea = sb.state.menu.filter((i) => i.name === "鮮奶茶");
check("鮮奶茶 appears twice ($60 and $50)", milkTea.length === 2 &&
  milkTea.map((i) => i.price).sort().join(",") === "50,60", milkTea);
const stinky = sb.state.menu.filter((i) => i.name === "臭豆腐");
check("臭豆腐 appears 3 times ($60/$70/$100)", stinky.length === 3 &&
  stinky.map((i) => i.price).sort((a, b) => a - b).join(",") === "60,70,100", stinky);
check("no category filter UI in HTML", !html.includes('id="catRow"') && !html.includes('class="cats"') && !html.includes('class="chip'));
check("no category code (renderCats/select/CATS)", !code.includes("renderCats") && !code.includes('createElement("select")') && !code.includes("var CATS") && !code.includes("CATS.slice") && !code.includes("CATS.forEach"));
check("menu grid shows all 15 items, no filter", els.menuGrid.children.length === 15, els.menuGrid.children.length);
check("starts empty: no sales", sb.state.sales.length === 0);
check("starts empty: revenue bar $0", els.revAmount.textContent === "$0", els.revAmount.textContent);
check("starts empty: 0杯·0筆", els.revMeta.textContent === "0杯·0筆", els.revMeta.textContent);
check("checkout button disabled when order empty", els.checkoutBtn.disabled === true);

// ---- Test 2: $100 order, pay $1000 -> $900 change ----
sb.addToOrder("m10"); // 檸檬茶 $50
sb.addToOrder("m11"); // 凍檸冬瓜 $50
check("subtotal $100", sb.orderSubtotal() === 100, sb.orderSubtotal());
check("cups 2", sb.orderCups() === 2, sb.orderCups());
check("due $100", sb.orderDue() === 100, sb.orderDue());
sb.quickAdd(1000);
check("cash $1000", sb.cash === 1000, sb.cash);
sb.confirmCheckout();
check("1 sale recorded", sb.state.sales.length === 1);
const sale = sb.state.sales[0];
check("sale total $100", sale.total === 100, sale.total);
check("sale change $900", sale.change === 900, sale.change);
check("sale received $1000", sale.received === 1000);
check("sale orderNo 1", sale.orderNo === 1, sale.orderNo);
check("revenue $100 / 2杯 / 1筆", JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 100, cups: 2, count: 1 }), todayRevenue(sb));

// ---- Test 3: discount ----
sb.addToOrder("m01"); // 紅茶 $30
sb.discount = 10;
check("discount: due $20", sb.orderDue() === 20, sb.orderDue());
sb.discount = 0;

// ---- Test 4: cup counting excludes seeded 臭豆腐 ----
sb.addToOrder("m13"); // 臭豆腐 $60 (seeded menu item)
check("cups still 1 (臭豆腐 not counted)", sb.orderCups() === 1, sb.orderCups());
check("subtotal includes 臭豆腐 $60", sb.orderSubtotal() === 90, sb.orderSubtotal());
sb.order = sb.order.filter((l) => l.id !== "m13");
check("臭豆腐 $100 also excluded from cups", (() => {
  sb.addToOrder("m15"); const c = sb.orderCups(); sb.order = sb.order.filter((l) => l.id !== "m15"); return c === 1;
})(), sb.orderCups());

// ---- Test 5: void returns revenue to $0 ----
sb.voidSale(sale.id);
check("sale voided", sale.voided === true);
check("revenue back to $0 / 0杯 / 0筆", JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 0, cups: 0, count: 0 }), todayRevenue(sb));

// ---- Test 6: persistence across reload ----
const raw = store.getItem("xindian_cashregister_v2");
check("localStorage has saved state", !!raw && JSON.parse(raw).sales.length === 1);
const reloaded = loadFresh(store);
check("reload keeps the voided sale", reloaded.sb.state.sales.length === 1 && reloaded.sb.state.sales[0].voided === true);
check("reload keeps 15-item menu", reloaded.sb.state.menu.length === 15);

// ---- Test 7: quick-add / quick-subtract floor at 0 ----
sb.cash = 0;
sb.quickAdd(500); sb.quickAdd(-1000);
check("cash floors at 0", sb.cash === 0, sb.cash);
sb.quickAdd(50); sb.quickAdd(50);
check("quick-add accumulates", sb.cash === 100, sb.cash);

// ---- Test 8: delete asks for confirmation first ----
check("delete modal hidden at start", els.deleteModal.hidden === true);
// open for 紅茶 $30
sb.openDeleteModal("m01");
check("刪除 shows confirmation modal", els.deleteModal.hidden === false, els.deleteModal.hidden);
check("confirmation names the right item + price", els.delMsg.textContent === "確定要刪除「紅茶 $30」嗎？", els.delMsg.textContent);
check("item still in menu while modal open", sb.state.menu.length === 15 && sb.menuById("m01") !== null);
check("opening modal pushes a history entry", histStack.length === 2, histStack.length);
// 取消 keeps the item
els.delCancelBtn.onclick();
check("取消 closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("取消 keeps the item", sb.state.menu.length === 15 && sb.menuById("m01") !== null);
check("取消 consumes the history entry", histStack.length === 1, histStack.length);
// back button closes the modal without deleting
sb.openDeleteModal("m02"); // 青茶 $35
check("modal open for 青茶", els.deleteModal.hidden === false && els.delMsg.textContent === "確定要刪除「青茶 $35」嗎？", els.delMsg.textContent);
historyMock.back();
check("back button closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("back button keeps the item", sb.state.menu.length === 15 && sb.menuById("m02") !== null);
// backdrop tap closes the modal without deleting
sb.openDeleteModal("m03"); // 冬瓜青茶 $30
els.deleteModal.onclick({ target: els.deleteModal });
check("backdrop tap closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("backdrop tap keeps the item", sb.state.menu.length === 15 && sb.menuById("m03") !== null);
// 確定刪除 removes it and persists after reload
sb.openDeleteModal("m01");
els.delConfirmBtn.onclick();
check("確定刪除 closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("確定刪除 removes the item", sb.state.menu.length === 14 && sb.menuById("m01") === null, sb.state.menu.length);
check("removal saved to localStorage", JSON.parse(store.getItem("xindian_cashregister_v2")).menu.length === 14);
const afterDelete = loadFresh(store);
check("reload keeps the deletion", afterDelete.sb.state.menu.length === 14 && afterDelete.sb.menuById("m01") === null);
check("other items untouched after delete", afterDelete.sb.state.menu.length === 14 && afterDelete.sb.menuById("m02") !== null && afterDelete.sb.menuById("m15") !== null);

console.log(failures === 0 ? "\nALL TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
