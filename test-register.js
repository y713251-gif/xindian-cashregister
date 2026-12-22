// Node test: load github-repo/app/assets/index.html's <script> in a minimal DOM stub (vm)
// and exercise the real register logic: menu, totals, checkout math, void/restore,
// delete/restore, persistence, daytime fixed-light theme, v14 blue unification.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const html = fs.readFileSync(path.join(__dirname, "app", "assets", "index.html"), "utf8");
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error("NO SCRIPT"); process.exit(1); }
const code = m[1];

class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.style = {};
    this._text = ""; this._html = "";
    this.hidden = false; this.value = ""; this.checked = false; this.disabled = false;
    this._classes = new Set();
    this.onclick = null; this.listeners = {};
    this.id = "";
  }
  get className() { return Array.from(this._classes).join(" "); }
  set className(v) { this._classes = new Set(String(v || "").split(/\s+/).filter(Boolean)); }
  get classList() {
    const self = this;
    return {
      add: (...cs) => cs.forEach((c) => self._classes.add(c)),
      remove: (...cs) => cs.forEach((c) => self._classes.delete(c)),
      contains: (c) => self._classes.has(c),
      toggle: (c, force) => {
        const has = self._classes.has(c);
        const want = force === undefined ? !has : !!force;
        if (want) self._classes.add(c); else self._classes.delete(c);
        return want;
      },
    };
  }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  click() {
    const ev = { target: this, stopPropagation() {}, preventDefault() {} };
    if (this.onclick) this.onclick(ev);
    (this.listeners.click || []).forEach((f) => f(ev));
  }
  querySelector(sel) {
    const match = (el) => {
      if (sel[0] === ".") return el._classes && el._classes.has(sel.slice(1));
      if (sel[0] === "#") return el.id === sel.slice(1);
      return el.tagName === sel;
    };
    const walk = (el) => {
      for (const c of el.children) {
        if (match(c)) return c;
        const found = walk(c);
        if (found) return found;
      }
      return null;
    };
    return walk(this) || new El("div");
  }
  focus() {}
  blur() {}
  set textContent(v) { this._text = String(v); }
  get textContent() {
    // aggregate like the real DOM: own text plus descendants' text
    let t = this._text;
    for (const c of this.children) t += c.textContent;
    return t;
  }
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
    setTimeout,
    clearTimeout,
    window: {
      addEventListener: (t, f) => { if (t === "popstate") popstateHandlers.push(f); },
    },
    history: historyMock,
    document: {
      getElementById: (id) => { if (!els[id]) { els[id] = new El("div"); els[id].id = id; } return els[id]; },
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
function findByText(root, text) {
  // post-order: children first, so a button matches before its parent row
  // (a parent's aggregated textContent can equal the button's text)
  let found = null;
  (function walk(el) {
    if (found) return;
    el.children.forEach(walk);
    if (!found && el.textContent === text) found = el;
  })(root);
  return found;
}
function childByClass(el, cls) {
  for (const c of el.children) if (c.classList.contains(cls)) return c;
  return null;
}

// ---- Test 1: fresh start is empty, menu is the 15 items in order ----
const store = makeStore();
const { sb, els, historyMock, histStack } = loadFresh(store);
check("LS_KEY is v3", sb.LS_KEY === "xindian_cashregister_v3", sb.LS_KEY);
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
check("no 再來一單 anywhere", !html.includes("再來一單") && !code.includes("再來一單"));

// ---- Test 2: v13 daytime fixed-light theme, no dark mode ----
check("no prefers-color-scheme in HTML", !html.includes("prefers-color-scheme"));
check("color-scheme: light declared", html.includes("color-scheme: light"));
check("light blue background", html.includes("--bg: #dcecfb"));
check("white tiles", html.includes("--surface: #ffffff"));
check("dark blue text", html.includes("--ink: #14264d"));

// ---- Test 3: old v2 storage is ignored on upgrade (fresh menu, zero records) ----
const oldStore = makeStore();
oldStore.setItem("xindian_cashregister_v2", JSON.stringify({
  menu: [{ id: "m01", name: "舊紅茶", price: 99, cat: "茶類", soldOut: false }],
  sales: [{ id: "s1", ts: Date.now(), time: "09:00", orderNo: 1, items: [], subtotal: 500, discount: 0, total: 500, cups: 5, received: 500, change: 0, voided: false }],
}));
const upgraded = loadFresh(oldStore);
check("upgrade ignores v2 key: menu is fresh 15", upgraded.sb.state.menu.length === 15 && upgraded.sb.menuById("m01").price === 30);
check("upgrade ignores v2 key: sales zero", upgraded.sb.state.sales.length === 0);

// ---- Test 4: tile stepper — tap turns yellow, − / ＋ on the tile ----
sb.addToOrder("m01"); // 紅茶 $30
let tile = els.menuGrid.children[0];
check("tile turns selected (yellow) after tap", tile.classList.contains("selected"));
const stepper = childByClass(tile, "tile-stepper");
check("tile shows on-tile stepper", !!stepper, tile.children.map((c) => c.className));
const minusBtn = stepper.children[0];
const plusBtn = stepper.children[2];
check("stepper shows ×1", stepper.children[1].textContent === "×1", stepper.children[1].textContent);
plusBtn.click();
check("tile ＋ makes qty 2", sb.order.length === 1 && sb.order[0].qty === 2, sb.order);
tile = els.menuGrid.children[0];
check("tile still selected at qty 2", tile.classList.contains("selected"));
minusBtn.click(); // note: minusBtn is the old node; re-fetch after re-render
tile = els.menuGrid.children[0];
const stepper2 = childByClass(tile, "tile-stepper");
stepper2.children[0].click();
tile = els.menuGrid.children[0];
check("tile − down to 0 removes from order", sb.order.length === 0, sb.order);
check("tile unselected after removal", !tile.classList.contains("selected") && !childByClass(tile, "tile-stepper"));

// ---- Test 5: current order is one line under the total ----
sb.addToOrder("m01");
sb.addToOrder("m02");
check("order summary line visible", els.orderSummary.hidden === false);
check("order summary lists items + total", els.orderSummary.textContent.includes("紅茶×1") && els.orderSummary.textContent.includes("青茶×1") && els.orderSummary.textContent.includes("合計 $65"), els.orderSummary.textContent);
check("order detail card collapsed by default", els.orderCard.hidden === true);
els.orderSummary.click();
check("tap summary expands detail card", els.orderCard.hidden === false);
check("detail card shows both lines", els.orderLines.children.length === 2, els.orderLines.children.length);
els.orderSummary.click();
check("tap summary collapses detail card again", els.orderCard.hidden === true);
sb.order = []; sb.discount = 0; sb.renderAll();
check("order summary hidden when order empty", els.orderSummary.hidden === true);

// ---- Test 6: records collapsed to one 今日 line by default ----
check("records list hidden by default", els.recordsList.hidden === true);
check("records toggle shows 今日 (markup)", html.includes("<span>今日</span>"));
els.recordsToggle.click();
check("tap 今日 expands records", els.recordsList.hidden === false);
check("empty note shows when expanded and no records", els.noRecords.hidden === false);
els.recordsToggle.click();
check("tap 今日 collapses records again", els.recordsList.hidden === true);

// ---- Test 7: $100 order, pay $1000 -> done screen big text + denoms ----
sb.addToOrder("m10"); // 檸檬茶 $50
sb.addToOrder("m11"); // 凍檸冬瓜 $50
check("subtotal $100", sb.orderSubtotal() === 100, sb.orderSubtotal());
check("cups 2", sb.orderCups() === 2, sb.orderCups());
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
check("done screen: big change $900", els.doneChangeBig.textContent === "$900", els.doneChangeBig.textContent);
check("done screen: change is big red (CSS)", /\.done-change-big\s*\{[^}]*font-size:\s*84px;[^}]*color:\s*var\(--red\)/.test(html));
check("done screen: denoms 500×1 + 100×4", JSON.stringify(els.doneDenoms.children.map((c) => c.textContent)) === JSON.stringify(["500×1", "100×4"]), els.doneDenoms.children.map((c) => c.textContent));
check("done screen: 合計 green $100", els.doneTotalSpan.textContent === "合計 $100" && html.includes('<span class="green" id="doneTotalSpan">'), els.doneTotalSpan.textContent);
check("done screen: 收到 blue $1,000", els.doneCashSpan.textContent === "收到 $1,000" && html.includes('<span class="blue" id="doneCashSpan">'), els.doneCashSpan.textContent);
check("done screen: items line blue, both items", els.doneItems.textContent.includes("檸檬茶×1") && els.doneItems.textContent.includes("凍檸冬瓜×1") && /\.done-items\s*\{[^}]*color:\s*var\(--blue\)/.test(html), els.doneItems.textContent);
check("done screen: summary line is big bold (28px)", /\.done-summary\s*\{[^}]*font-size:\s*28px;[^}]*font-weight:\s*800/.test(html));
check("checkout confirm button is at the bottom (after quickSub)", html.indexOf('id="confirmBtn"') > html.indexOf('id="quickSub"'));

// ---- Test 8: change $35 splits 10×3 + 5×1 ----
sb.addToOrder("m02"); // 青茶 $35
sb.addToOrder("m03"); // 冬瓜青茶 $30
sb.quickAdd(100);
sb.confirmCheckout();
check("change $35", sb.state.sales[1].change === 35, sb.state.sales[1].change);
check("done screen: denoms 10×3 + 5×1", JSON.stringify(els.doneDenoms.children.map((c) => c.textContent)) === JSON.stringify(["10×3", "5×1"]), els.doneDenoms.children.map((c) => c.textContent));
check("revenue now $165 / 4杯 / 2筆", JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 165, cups: 4, count: 2 }), todayRevenue(sb));

// ---- Test 9: discount ----
sb.addToOrder("m01"); // 紅茶 $30
sb.discount = 10;
check("discount: due $20", sb.orderDue() === 20, sb.orderDue());
sb.discount = 0;

// ---- Test 10: cup counting excludes seeded 臭豆腐 ----
sb.addToOrder("m13"); // 臭豆腐 $60 (seeded menu item)
check("cups still 1 (臭豆腐 not counted)", sb.orderCups() === 1, sb.orderCups());
check("subtotal includes 臭豆腐 $60", sb.orderSubtotal() === 90, sb.orderSubtotal());
sb.order = sb.order.filter((l) => l.id !== "m13");
check("臭豆腐 $100 also excluded from cups", (() => {
  sb.addToOrder("m15"); const c = sb.orderCups(); sb.order = sb.order.filter((l) => l.id !== "m15"); return c === 1;
})(), sb.orderCups());
sb.order = []; sb.discount = 0; sb.renderAll();

// ---- Test 11: void can be cancelled, restored via toast, restored from records ----
sb.requestVoidSale(sale.id);
check("作廢 opens confirm modal", els.deleteModal.hidden === false, els.deleteModal.hidden);
check("modal title is 作廢", els.delTitle.textContent === "作廢", els.delTitle.textContent);
check("cancel button says 取消作廢", els.delCancelBtn.textContent === "取消作廢", els.delCancelBtn.textContent);
check("sale not voided yet while modal open", sale.voided === false);
els.delCancelBtn.onclick();
check("取消作廢 closes modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("取消作廢 keeps the sale", sale.voided === false);
check("revenue still $165 after cancel", todayRevenue(sb).rev === 165, todayRevenue(sb));
// confirm the void
sb.requestVoidSale(sale.id);
els.delConfirmBtn.onclick();
check("確定作廢 marks sale voided", sale.voided === true);
check("revenue drops to $65 after void", JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 65, cups: 2, count: 1 }), todayRevenue(sb));
check("toast shows after void", els.undoToast.hidden === false, els.undoToast.hidden);
check("toast action says 取消作廢 · 恢復", els.toastActionBtn.textContent === "取消作廢 · 恢復", els.toastActionBtn.textContent);
// restore from the toast
els.toastActionBtn.onclick();
check("toast restore un-voids the sale", sale.voided === false);
check("revenue back to $165 after toast restore", todayRevenue(sb).rev === 165, todayRevenue(sb));
check("toast confirms restore", els.toastMsg.textContent === "已恢復，營業額加回來了", els.toastMsg.textContent);
// void again, restore from the records list
sb.requestVoidSale(sale.id);
els.delConfirmBtn.onclick();
check("voided again for records-restore test", sale.voided === true);
els.recordsToggle.click(); // expand records
check("records expanded", els.recordsList.hidden === false);
const restoreBtn = findByText(els.recordsList, "恢復這筆");
check("voided sale shows 恢復這筆 in records", !!restoreBtn);
restoreBtn.click();
check("restore opens confirm modal", els.deleteModal.hidden === false && els.delTitle.textContent === "恢復", els.delTitle.textContent);
check("restore confirm button says 確定恢復", els.delConfirmBtn.textContent === "確定恢復", els.delConfirmBtn.textContent);
els.delConfirmBtn.onclick();
check("records restore un-voids the sale", sale.voided === false);
check("revenue back to $165 after records restore", JSON.stringify(todayRevenue(sb)) === JSON.stringify({ rev: 165, cups: 4, count: 2 }), todayRevenue(sb));

// ---- Test 12: persistence across reload (v3 key) ----
const raw = store.getItem("xindian_cashregister_v3");
check("localStorage v3 has saved state", !!raw && JSON.parse(raw).sales.length === 2);
const reloaded = loadFresh(store);
check("reload keeps both sales", reloaded.sb.state.sales.length === 2);
check("reload keeps 15-item menu", reloaded.sb.state.menu.length === 15);

// ---- Test 13: quick-add / quick-subtract floor at 0 ----
sb.cash = 0;
sb.quickAdd(500); sb.quickAdd(-1000);
check("cash floors at 0", sb.cash === 0, sb.cash);
sb.quickAdd(50); sb.quickAdd(50);
check("quick-add accumulates", sb.cash === 100, sb.cash);

// ---- Test 14: delete asks for confirmation first (modal, history, backdrop) ----
check("delete modal hidden at start", els.deleteModal.hidden === true);
sb.openDeleteModal("m01");
check("刪除 shows confirmation modal", els.deleteModal.hidden === false, els.deleteModal.hidden);
check("confirmation names the right item + price", els.delMsg.textContent === "確定要刪除「紅茶 $30」嗎？", els.delMsg.textContent);
check("item still in menu while modal open", sb.state.menu.length === 15 && sb.menuById("m01") !== null);
check("opening modal pushes a history entry", histStack.length === 2, histStack.length);
els.delCancelBtn.onclick();
check("取消 closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("取消 keeps the item", sb.state.menu.length === 15 && sb.menuById("m01") !== null);
check("取消 consumes the history entry", histStack.length === 1, histStack.length);
sb.openDeleteModal("m02"); // 青茶 $35
check("modal open for 青茶", els.deleteModal.hidden === false && els.delMsg.textContent === "確定要刪除「青茶 $35」嗎？", els.delMsg.textContent);
historyMock.back();
check("back button closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("back button keeps the item", sb.state.menu.length === 15 && sb.menuById("m02") !== null);
sb.openDeleteModal("m03"); // 冬瓜青茶 $30
els.deleteModal.onclick({ target: els.deleteModal });
check("backdrop tap closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("backdrop tap keeps the item", sb.state.menu.length === 15 && sb.menuById("m03") !== null);

// ---- Test 15: delete can be cancelled via toast, restored from 已刪除品項 at original position ----
sb.openDeleteModal("m01");
els.delConfirmBtn.onclick();
check("確定刪除 closes the modal", els.deleteModal.hidden === true, els.deleteModal.hidden);
check("確定刪除 removes the item", sb.state.menu.length === 14 && sb.menuById("m01") === null, sb.state.menu.length);
check("toast shows after delete", els.undoToast.hidden === false && els.toastMsg.textContent === "已刪除「紅茶 $30」", els.toastMsg.textContent);
check("toast action says 取消刪除 · 恢復", els.toastActionBtn.textContent === "取消刪除 · 恢復", els.toastActionBtn.textContent);
els.toastActionBtn.onclick();
check("toast restore brings the item back", sb.state.menu.length === 15 && sb.menuById("m01") !== null);
check("toast restore puts it back at original position", sb.state.menu[0].id === "m01", sb.state.menu.map((i) => i.id).join(","));
// delete again, restore from the 已刪除品項 section
sb.openDeleteModal("m01");
els.delConfirmBtn.onclick();
check("deleted again: menu 14", sb.state.menu.length === 14);
sb.openEdit();
check("deleted section visible in edit menu", els.deletedSection.hidden === false);
check("deleted section lists 紅茶 $30", els.deletedRows.children.length === 1 && els.deletedRows.children[0].textContent.includes("紅茶 $30"), els.deletedRows.children.map((c) => c.textContent));
const restoreItemBtn = findByText(els.deletedRows, "恢復這項");
check("deleted row has 恢復這項 button", !!restoreItemBtn);
restoreItemBtn.click();
check("restore from list opens confirm modal", els.deleteModal.hidden === false && els.delTitle.textContent === "恢復品項", els.delTitle.textContent);
els.delConfirmBtn.onclick();
check("list restore brings the item back at index 0", sb.state.menu.length === 15 && sb.state.menu[0].id === "m01" && sb.state.menu[0].price === 30 && sb.state.menu[0].cat === "茶類");
check("deleted section empty after restore", els.deletedSection.hidden === true);
// delete a middle item, restore keeps position and price
sb.openDeleteModal("m05"); // 海尼根 $60, index 4
els.delConfirmBtn.onclick();
check("海尼根 deleted", sb.menuById("m05") === null);
els.toastActionBtn.onclick();
check("海尼根 restored at index 4 with price 60", sb.state.menu[4].id === "m05" && sb.state.menu[4].price === 60, sb.state.menu.map((i) => i.id).join(","));
// deletion + deleted list persist across reload
sb.openDeleteModal("m02");
els.delConfirmBtn.onclick();
check("removal saved to localStorage v3", JSON.parse(store.getItem("xindian_cashregister_v3")).menu.length === 14);
check("deleted list saved to localStorage v3", JSON.parse(store.getItem("xindian_cashregister_v3")).deletedMenu.length === 1);
const afterDelete = loadFresh(store);
check("reload keeps the deletion", afterDelete.sb.state.menu.length === 14 && afterDelete.sb.menuById("m02") === null);
check("reload keeps the deleted list", afterDelete.sb.state.deletedMenu.length === 1 && afterDelete.sb.state.deletedMenu[0].item.id === "m02");
afterDelete.sb.openEdit();
check("reload: deleted section still lists 青茶", afterDelete.els.deletedRows.children.length === 1 && afterDelete.els.deletedRows.children[0].textContent.includes("青茶 $35"));
check("other items untouched after delete", afterDelete.sb.state.menu.length === 14 && afterDelete.sb.menuById("m01") !== null && afterDelete.sb.menuById("m15") !== null);

// ---- Test 16: v14 blue unification (all blue text is #005bd6) ----
check("v14: --blue is #005bd6", /--blue:\s*#005bd6/.test(html));
// main screen
check("v14 main: total label blue", /\.totalbar \.t-label\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: total amount blue, not green", /\.totalbar \.t-amount\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: cups blue", /\.totalbar \.t-cups\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: order summary blue", /\.order-summary\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: edit button blue", /\.btn-ghost\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: tile name blue", /\.tile \.name\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: tile price blue", /\.tile \.price\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: selected tile price blue", /\.tile\.selected \.price\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: revenue bar blue", /\.revenue-bar\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: records toggle blue", /\.records-toggle\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: records toggle meta blue", /\.records-toggle \.rt-meta\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: records toggle chevron blue", /\.records-toggle \.rt-chev\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: order line name + price blue", /\.order-line \.nm\s*\{[^}]*color:\s*var\(--blue\)/.test(html) && /\.order-line \.pr\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: discount stepper blue", /\.stepper span\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: order total blue", /\.sum-row\.total \.v\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 main: 清空 red", /\.btn-clear\s*\{[^}]*color:\s*var\(--red\)/.test(html));
// checkout screen
check("v14 checkout: 應收 label blue in markup", html.includes('<div class="lb" style="color:var(--blue)">應收</div>'));
check("v14 checkout: 應收 amount uses amt blue", html.includes('class="amt blue" id="coDue"'));
check("v14 checkout: amt blue rule exists, amt green gone", /\.co-top \.cell \.amt\.blue\s*\{[^}]*color:\s*var\(--blue\)/.test(html) && !html.includes(".amt.green"));
check("v14 checkout: cash display + input blue", /\.cashbox \.cb-amount\s*\{[^}]*color:\s*var\(--blue\)/.test(html) && /\.cashbox input\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 checkout: cash label green", /\.cashbox \.cb-label\s*\{[^}]*color:\s*var\(--green\)/.test(html));
check("v14 checkout: keyboard toggle blue", /\.cashbox \.cb-toggle\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 checkout: 剛好 green, 清除 red", /#exactBtn\s*\{[^}]*color:\s*var\(--green\)/.test(html) && /#clearCashBtn\s*\{[^}]*color:\s*var\(--red\)/.test(html));
check("v14 checkout: 找零 still red", /\.co-top \.cell \.amt\.red\s*\{[^}]*color:\s*var\(--red\)/.test(html));
// done screen
check("v14 done: title blue", /\.done-head\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 done: 合計 green kept", /\.done-summary \.green\s*\{[^}]*color:\s*var\(--green\)/.test(html));
check("v14 done: 收到 blue kept", /\.done-summary \.blue\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 done: 找零 red kept", /\.done-change-big\s*\{[^}]*color:\s*var\(--red\)/.test(html));
// sales records
check("v14 records: head time/ordno/meta blue", /\.sale-head \.time\s*\{[^}]*color:\s*var\(--blue\)/.test(html) && /\.sale-head \.ordno\s*\{[^}]*color:\s*var\(--blue\)/.test(html) && /\.sale-head \.meta\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 records: detail lines blue", /\.sale-line \.nm\s*\{[^}]*color:\s*var\(--blue\)/.test(html) && /\.sale-line \.sub\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 records: 合計 blue", /\.sale-sum\.big \.v\s*\{[^}]*color:\s*var\(--blue\)/.test(html));
check("v14 records: 現金收款 green kept", /\.sale-sum \.v\.green\s*\{[^}]*color:\s*var\(--green\)/.test(html));
check("v14 records: 找零 red kept", /\.sale-sum \.v\.red\s*\{[^}]*color:\s*var\(--red\)/.test(html));
check("v14 records: 作廢 red kept", /\.sale-head \.btn-void\s*\{[^}]*color:\s*var\(--red\)/.test(html));
// 1.4 keeps the v3 storage key: upgrading from 1.3 keeps menu + records (only colors changed)
const v3Store = makeStore();
v3Store.setItem("xindian_cashregister_v3", JSON.stringify({
  menu: sb.defaultMenu(),
  sales: [{ id: "s9", ts: Date.now(), time: "17:00", orderNo: 1, items: [{ name: "紅茶", cat: "茶類", price: 30, qty: 2 }], subtotal: 60, discount: 0, total: 60, cups: 2, received: 100, change: 40, voided: false }],
  deletedMenu: [],
}));
const kept = loadFresh(v3Store);
check("1.4 keeps v3 data: sale survives upgrade", kept.sb.state.sales.length === 1 && kept.sb.state.sales[0].total === 60);
check("1.4 keeps v3 data: menu still 15", kept.sb.state.menu.length === 15);

console.log(failures === 0 ? "\nALL TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
