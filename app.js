// 【必填】請將下方引號內的網址換成你的 Google Apps Script 部署網址
const API_URL = "https://script.google.com/macros/s/AKfycbxzwBn4Zjew_XavaQXOK6v6WgxB_0Ut9v1Bjzj9aSQGeqGZTKzcLsjsCCN4qRlK7_BQ/exec";

let appData = { menus: [], todayOrders: [], nextOrderNo: "0001" };
let cart = [];
let currentCategory = "全部";
let currentSelectingItem = null;
let selectedOption = "";
let activeReceiptOrder = null; // 暫存目前要列印的訂單資料

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => c.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });

  document.getElementById("checkout-btn").addEventListener("click", handleCheckout);
  document.getElementById("refresh-btn").addEventListener("click", fetchInitialData);
  document.getElementById("add-menu-btn").addEventListener("click", handleAddMenu);
  document.getElementById("cancel-opt-btn").addEventListener("click", () => toggleModal("opt-modal", false));
  document.getElementById("confirm-opt-btn").addEventListener("click", confirmAddItem);
  document.getElementById("close-print-btn").addEventListener("click", () => toggleModal("print-modal", false));

  // 分別綁定「店家存根聯」與「客人收執聯」的瀏覽器列印按鈕
  document.getElementById("print-store-btn").addEventListener("click", () => {
    if (!activeReceiptOrder) return;
    renderSingleReceiptDOM(activeReceiptOrder, "店家存根聯");
    window.print();
  });

  document.getElementById("print-customer-btn").addEventListener("click", () => {
    if (!activeReceiptOrder) return;
    renderSingleReceiptDOM(activeReceiptOrder, "客人收執聯");
    window.print();
  });

  const receivedInput = document.getElementById("received-amount");
  receivedInput.addEventListener("input", updateChangeDisplay);

  document.querySelectorAll(".cash-chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const total = getCartTotal();
      if (chip.dataset.cash === "exact") {
        receivedInput.value = total > 0 ? total : "";
      } else {
        receivedInput.value = chip.dataset.cash;
      }
      updateChangeDisplay();
    });
  });

  fetchInitialData();
});

function getCartTotal() {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function updateChangeDisplay() {
  const total = getCartTotal();
  const receivedVal = document.getElementById("received-amount").value;
  const changeEl = document.getElementById("change-amount");

  if (receivedVal === "") {
    changeEl.innerText = "$0";
    changeEl.style.color = "#b83b2a";
    return;
  }

  const received = Number(receivedVal);
  const diff = received - total;

  if (diff < 0) {
    changeEl.innerText = `不足 $${Math.abs(diff)}`;
    changeEl.style.color = "#d9534f";
  } else {
    changeEl.innerText = `$${diff}`;
    changeEl.style.color = "#2d7a6d";
  }
}

async function fetchInitialData() {
  const badge = document.getElementById("sync-status");
  badge.innerText = "同步中...";
  try {
    const res = await fetch(API_URL);
    const data = await res.json();
    if (data.status === "success") {
      appData = data;
      document.getElementById("next-order-no").innerText = appData.nextOrderNo;
      renderCategories();
      renderMenus();
      renderReport();
      badge.innerText = "已連線";
    }
  } catch (err) {
    console.error(err);
    badge.innerText = "連線失敗，請檢查 API_URL";
  }
}

function renderCategories() {
  const bar = document.getElementById("category-bar");
  const categories = ["全部", ...new Set(appData.menus.map(m => m.category))];
  bar.innerHTML = "";
  categories.forEach(cat => {
    const pill = document.createElement("button");
    pill.className = "cat-pill" + (cat === currentCategory ? " active" : "");
    pill.innerText = cat;
    pill.onclick = () => {
      currentCategory = cat;
      renderCategories();
      renderMenus();
    };
    bar.appendChild(pill);
  });
}

function renderMenus() {
  const grid = document.getElementById("menu-grid");
  const tbody = document.getElementById("menu-manage-body");
  grid.innerHTML = "";
  tbody.innerHTML = "";

  const filtered = currentCategory === "全部"
    ? appData.menus
    : appData.menus.filter(m => m.category === currentCategory);

  filtered.forEach(item => {
    const card = document.createElement("div");
    card.className = "menu-card";
    card.innerHTML = `
      <div class="cat">${item.category}</div>
      <div class="name">${item.name}</div>
      <div class="price">$${item.price}</div>
    `;
    card.onclick = () => openOptionModal(item);
    grid.appendChild(card);
  });

  appData.menus.forEach(item => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.category}</td>
      <td>${item.name}</td>
      <td>$${item.price}</td>
      <td>${item.options.join(", ") || "無"}</td>
      <td><button class="btn-secondary" style="color:#c9302c;" onclick="handleDeleteMenu('${item.id}')">下架</button></td>
    `;
    tbody.appendChild(tr);
  });
}

function openOptionModal(item) {
  currentSelectingItem = item;
  selectedOption = item.options.length > 0 ? item.options[0] : "";
  document.getElementById("modal-item-name").innerText = `${item.name} ($${item.price})`;
  document.getElementById("modal-custom-note").value = "";

  const optArea = document.getElementById("modal-options-area");
  optArea.innerHTML = "";

  if (item.options.length > 0) {
    const label = document.createElement("label");
    label.innerText = "選擇客製化內容：";
    label.style.fontWeight = "bold";
    optArea.appendChild(label);

    const chipsDiv = document.createElement("div");
    chipsDiv.className = "opt-chips";
    item.options.forEach((opt, idx) => {
      const chip = document.createElement("div");
      chip.className = "opt-chip" + (idx === 0 ? " selected" : "");
      chip.innerText = opt;
      chip.onclick = () => {
        document.querySelectorAll(".opt-chip").forEach(c => c.classList.remove("selected"));
        chip.classList.add("selected");
        selectedOption = opt;
      };
      chipsDiv.appendChild(chip);
    });
    optArea.appendChild(chipsDiv);
  }

  toggleModal("opt-modal", true);
}

function confirmAddItem() {
  const note = document.getElementById("modal-custom-note").value.trim();
  const fullOption = [selectedOption, note].filter(Boolean).join(" / ");

  const existing = cart.find(c => c.id === currentSelectingItem.id && c.option === fullOption);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      id: currentSelectingItem.id,
      name: currentSelectingItem.name,
      price: currentSelectingItem.price,
      option: fullOption,
      qty: 1
    });
  }
  toggleModal("opt-modal", false);
  renderCart();
}

function renderCart() {
  const list = document.getElementById("cart-list");
  const total = getCartTotal();
  document.getElementById("cart-total").innerText = total;
  updateChangeDisplay();

  if (cart.length === 0) {
    list.innerHTML = '<div class="empty-hint">點擊左側商品加入訂單</div>';
    return;
  }

  list.innerHTML = "";
  cart.forEach((item, index) => {
    const div = document.createElement("div");
    div.className = "cart-item";
    div.innerHTML = `
      <div class="cart-item-info">
        <div><strong>${item.name}</strong> ($${item.price})</div>
        <div class="cart-item-opt">${item.option ? "客製化：" + item.option : "無客製化"}</div>
      </div>
      <div class="qty-controls">
        <button class="qty-btn" onclick="changeQty(${index}, -1)">-</button>
        <span>${item.qty}</span>
        <button class="qty-btn" onclick="changeQty(${index}, 1)">+</button>
      </div>
    `;
    list.appendChild(div);
  });
}

function changeQty(index, delta) {
  cart[index].qty += delta;
  if (cart[index].qty <= 0) cart.splice(index, 1);
  renderCart();
}

async function handleCheckout() {
  if (cart.length === 0) return alert("請先選擇商品！");
  const total = getCartTotal();
  const receivedInputVal = document.getElementById("received-amount").value;
  const received = receivedInputVal !== "" ? Number(receivedInputVal) : total;

  if (received < total) {
    return alert(`實收金額（$${received}）小於訂單總金額（$${total}），請確認金額！`);
  }

  const change = received - total;
  const orderNote = document.getElementById("order-note").value.trim();

  const btn = document.getElementById("checkout-btn");
  btn.disabled = true;
  btn.innerText = "寫入試算表中...";

  const payload = {
    action: "submitOrder",
    items: cart,
    total: total,
    pickupTime: document.getElementById("pickup-time").value.trim(),
    payment: document.getElementById("payment-method").value,
    note: orderNote
  };

  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.status === "success") {
      const printOrder = {
        ...data.order,
        note: orderNote,
        received: received,
        change: change
      };
      prepareReceipt(printOrder);

      cart = [];
      document.getElementById("pickup-time").value = "";
      document.getElementById("order-note").value = "";
      document.getElementById("received-amount").value = "";
      renderCart();
      await fetchInitialData();

      document.getElementById("done-order-no").innerText = data.order.orderNo;
      toggleModal("print-modal", true);
    } else {
      alert("儲存失敗：" + data.message);
    }
  } catch (err) {
    alert("網路連線異常，請確認 API 網址是否正確");
  } finally {
    btn.disabled = false;
    btn.innerText = "結帳並列印（店家存根聯）";
  }
}

// 生成單聯 HTML 結構（無強制分頁 class，確保每次只印乾淨 1 頁）
function buildSingleCopyHTML(order, copyLabel) {
  const received = order.received !== undefined ? order.received : order.total;
  const change = order.change !== undefined ? order.change : 0;

  let itemsHTML = "";
  if (order.items && order.items.length > 0) {
    order.items.forEach(it => {
      itemsHTML += `<div class="receipt-item">${it.name} x${it.qty} ($${it.price * it.qty})</div>`;
      if (it.option) {
        itemsHTML += `<div class="receipt-opt">└ 客製化：${it.option}</div>`;
      }
    });
  } else {
    itemsHTML = `<div class="receipt-item">${order.itemsText}</div>`;
  }

  return `
    <div class="receipt-copy">
      <div class="receipt-badge">${copyLabel}</div>
      <div class="receipt-title-main">一口兩口奶油手作</div>
      <div class="receipt-title-sub">1020.buttermade</div>
      <div class="receipt-line"></div>
      <div class="receipt-row"><strong>訂單編號：</strong>#${order.orderNo}</div>
      <div class="receipt-row"><strong>取餐時間：</strong>${order.pickupTime}</div>
      ${order.note ? `<div class="receipt-row"><strong>備註：</strong>${order.note}</div>` : ""}
      <div class="receipt-line"></div>
      <div class="receipt-row"><strong>品項明細：</strong></div>
      ${itemsHTML}
      <div class="receipt-line"></div>
      <div class="receipt-money-row bold"><span>總金額：</span><span>$${order.total}</span></div>
      <div class="receipt-money-row"><span>實收（${order.payment || "現金"}）：</span><span>$${received}</span></div>
      <div class="receipt-money-row bold"><span>找零：</span><span>$${change}</span></div>
      <div class="receipt-footer">出單時間：${order.date} ${order.time}</div>
    </div>
  `;
}

// 渲染指定聯別到列印區塊
function renderSingleReceiptDOM(order, copyLabel) {
  const printArea = document.getElementById("print-area");
  printArea.innerHTML = buildSingleCopyHTML(order, copyLabel);
}

// 生成單聯 Thermer 純文字格式
function buildSingleCopyRawText(order, copyLabel) {
  const received = order.received !== undefined ? order.received : order.total;
  const change = order.change !== undefined ? order.change : 0;

  let text = `【${copyLabel}】\n`;
  text += `   一口兩口奶油手作\n`;
  text += `    1020.buttermade\n`;
  text += `------------------------\n`;
  text += `訂單編號：#${order.orderNo}\n`;
  text += `取餐時間：${order.pickupTime}\n`;
  if (order.note) {
    text += `備註：${order.note}\n`;
  }
  text += `------------------------\n`;

  if (order.items && order.items.length > 0) {
    order.items.forEach(it => {
      text += `${it.name} x${it.qty}  $${it.price * it.qty}\n`;
      if (it.option) {
        text += `  └ 客製化：${it.option}\n`;
      }
    });
  } else {
    text += `${order.itemsText}\n`;
  }

  text += `------------------------\n`;
  text += `總金額：$${order.total}\n`;
  text += `實收(${order.payment || "現金"})：$${received}\n`;
  text += `找零：$${change}\n`;
  text += `出單時間：${order.date} ${order.time}\n\n\n`;
  return text;
}

// 準備出貨單（預設載入「店家存根聯」，並同時生成兩組 Thermer 連結）
function prepareReceipt(order) {
  activeReceiptOrder = order;
  renderSingleReceiptDOM(order, "店家存根聯");

  const storeText = buildSingleCopyRawText(order, "店家存根聯");
  const customerText = buildSingleCopyRawText(order, "客人收執聯");

  document.getElementById("thermer-store-link").href = `thermer://?text=${encodeURIComponent(storeText)}`;
  document.getElementById("thermer-customer-link").href = `thermer://?text=${encodeURIComponent(customerText)}`;
}

function renderReport() {
  const tbody = document.getElementById("today-orders-body");
  tbody.innerHTML = "";
  let revenue = 0;

  appData.todayOrders.slice().reverse().forEach(ord => {
    revenue += ord.total;
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>#${ord.orderNo}</td>
      <td>${ord.pickupTime}</td>
      <td>${ord.note || "-"}</td>
      <td>${ord.itemsText}</td>
      <td>${ord.payment}</td>
      <td>$${ord.total}</td>
      <td><button class="btn-secondary" onclick='reprintOrder(${JSON.stringify(ord)})'>補印</button></td>
    `;
    tbody.appendChild(tr);
  });

  document.getElementById("stat-count").innerText = appData.todayOrders.length;
  document.getElementById("stat-revenue").innerText = revenue;
}

function reprintOrder(ord) {
  prepareReceipt(ord);
  document.getElementById("done-order-no").innerText = ord.orderNo;
  toggleModal("print-modal", true);
}

async function handleAddMenu() {
  const name = document.getElementById("new-name").value.trim();
  const price = document.getElementById("new-price").value;
  if (!name || !price) return alert("請輸入商品名稱與價格");

  const btn = document.getElementById("add-menu-btn");
  btn.disabled = true;
  btn.innerText = "新增中...";

  try {
    await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "addMenu",
        category: document.getElementById("new-cat").value.trim() || "甜點",
        name: name,
        price: price,
        options: document.getElementById("new-options").value.replace(/，/g, ",")
      })
    });
    document.getElementById("new-name").value = "";
    document.getElementById("new-price").value = "";
    document.getElementById("new-options").value = "";
    await fetchInitialData();
    alert("商品已新增至試算表！");
  } finally {
    btn.disabled = false;
    btn.innerText = "新增至 Google 試算表";
  }
}

async function handleDeleteMenu(id) {
  if (!confirm("確定要下架此商品嗎？")) return;
  await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "deleteMenu", id: id })
  });
  await fetchInitialData();
}

function toggleModal(id, show) {
  const el = document.getElementById(id);
  if (show) el.classList.add("show");
  else el.classList.remove("show");
}
