// ===== State =====
let token = localStorage.getItem("token") || null;
let categories = [];
let transactions = [];
// 這裡的 budget 我們當作「收縮壓警戒標準」來使用，預設 130
let budget = { id: "1", amount: "130" };

// ===== DOM Elements =====
const landingSection = document.getElementById("landing-section");
const loginSection = document.getElementById("login-section");
const mainSection = document.getElementById("main-section");
const goLoginBtn = document.getElementById("go-login-btn");
const backToLandingBtn = document.getElementById("back-to-landing");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const logoutBtn = document.getElementById("logout-btn");
const welcomeMsg = document.getElementById("welcome-msg");

const btnAddTransaction = document.getElementById("btn-add-transaction");
const btnManageCategory = document.getElementById("btn-manage-category");
const transactionList = document.getElementById("transaction-list");
const transactionListTitle = document.getElementById("transaction-list-title");

// 統計顯示 (重新定義用途)
const avgSystolicEl = document.getElementById("avg-systolic");
const avgDiastolicEl = document.getElementById("avg-diastolic");

const budgetSection = document.getElementById("budget-section");
const latestBpEl = document.getElementById("latest-bp");
const bpProgressBar = document.getElementById("bp-progress-bar");
const targetSystolicEl = document.getElementById("target-systolic");
const pulseDisplayEl = document.getElementById("pulse-display");

// ===== API Helper =====
async function api(endpoint, options = {}) {
  const url = `${CONFIG.API_BASE_URL}${endpoint}`;
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "請求失敗");
  }

  return data;
}

// ===== Auth =====
async function login(username, password) {
  const data = await api("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  token = data.token;
  localStorage.setItem("token", token);
  return data;
}

function logout() {
  token = null;
  localStorage.removeItem("token");
  showLanding();
}

async function validateToken() {
  if (!token) return false;
  try {
    await api("/api/categories");
    return true;
  } catch (error) {
    token = null;
    localStorage.removeItem("token");
    return false;
  }
}

// ===== Navigation =====
function showLanding() {
  landingSection.classList.remove("hidden");
  loginSection.classList.add("hidden");
  mainSection.classList.add("hidden");
}

function showLogin() {
  landingSection.classList.add("hidden");
  loginSection.classList.remove("hidden");
  mainSection.classList.add("hidden");
}

function showMain() {
  landingSection.classList.add("hidden");
  loginSection.classList.add("hidden");
  mainSection.classList.remove("hidden");
  loadData();
}

// ===== Data Loading =====
async function loadData() {
  try {
    await Promise.all([loadCategories(), loadTransactions(), loadBudget()]);
  } catch (error) {
    if (error.message.includes("token") || error.message.includes("未授權")) {
      logout();
    }
  }
}

async function loadCategories() {
  const data = await api("/api/categories");
  categories = data.data || [];
}

async function loadTransactions() {
  const data = await api("/api/transactions");
  transactions = data.data || [];
  renderTransactions();
  updateSummary();
}

async function loadBudget() {
  const data = await api("/api/budget");
  // 若後端沒有預算資料，預設 130
  budget = data.data || { id: "1", amount: "130" };
  updateSummary();
}

// ===== Render Functions =====
function renderTransactions() {
  if (transactions.length === 0) {
    transactionList.innerHTML = `<div style="text-align:center; padding:20px; color:#9ca095;">
      🦈 還沒有血壓紀錄，快去測量吧！
    </div>`;
    return;
  }

  // 按 ID 排序（新的在前）
  const sorted = [...transactions].sort((a, b) => {
    const getIdNum = (id) => {
      const match = id.match(/(\d+)$/);
      return match ? Number(match[1]) : 0;
    };
    const idDiff = getIdNum(b.id) - getIdNum(a.id);
    if (idDiff !== 0) return idDiff;
    return new Date(b.date) - new Date(a.date);
  });

  transactionList.innerHTML = sorted
    .map((txn) => {
      // 根據收縮壓判斷顏色 (超過標準變紅色)
      const limit = Number(budget.amount) || 130;
      const isHigh = Number(txn.systolic) > limit;
      const amountClass = isHigh ? "expense" : "income"; // expense=紅(高), income=綠(正常)

      return `
      <div class="transaction-item">
        <div class="left">
          <div class="category-icon" style="background-color: ${
            txn.category_color_hex || "#9E9E9E"
          }">
            ${txn.category_name.charAt(0)}
          </div>
          <div class="info">
            <span class="note">${txn.note || txn.category_name}</span>
            <span class="meta">${txn.date} · ${txn.category_name} · ❤️ ${txn.pulse}</span>
          </div>
        </div>
        <div class="right">
          <span class="amount ${amountClass}" style="font-size:1.1em;">
            ${txn.systolic} / ${txn.diastolic}
            <span style="font-size:0.6em; color:#888;">mmHg</span>
          </span>
          <button class="edit-btn" onclick="window.editTransaction('${txn.id}')">✎</button>
          <button class="delete-btn" onclick="window.deleteTransaction('${txn.id}')">✕</button>
        </div>
      </div>
    `;
    })
    .join("");
}

function updateSummary() {
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // 更新標題
  transactionListTitle.textContent = `${currentMonth + 1}月紀錄`;

  const monthlyTransactions = transactions.filter((txn) => {
    const txnDate = new Date(txn.date);
    return (
      txnDate.getMonth() === currentMonth &&
      txnDate.getFullYear() === currentYear
    );
  });

  // 計算平均
  let avgSys = 0;
  let avgDia = 0;

  if (monthlyTransactions.length > 0) {
    const totalSys = monthlyTransactions.reduce((sum, t) => sum + Number(t.systolic), 0);
    const totalDia = monthlyTransactions.reduce((sum, t) => sum + Number(t.diastolic), 0);
    avgSys = Math.round(totalSys / monthlyTransactions.length);
    avgDia = Math.round(totalDia / monthlyTransactions.length);
  }

  avgSystolicEl.textContent = avgSys;
  avgDiastolicEl.textContent = avgDia;

  // 更新上方主要顯示 (顯示最新的一筆)
  const sorted = [...transactions].sort((a, b) => {
    const matchA = a.id.match(/(\d+)$/);
    const matchB = b.id.match(/(\d+)$/);
    return (matchB ? Number(matchB[1]) : 0) - (matchA ? Number(matchA[1]) : 0);
  });

  const latest = sorted[0];
  const targetLimit = Number(budget.amount) || 130;
  targetSystolicEl.textContent = targetLimit;

  if (latest) {
    latestBpEl.textContent = `${latest.systolic} / ${latest.diastolic}`;
    pulseDisplayEl.textContent = `❤️ ${latest.pulse} bpm`;
    
    // 視覺化進度條：用收縮壓與標準的比例
    // 如果收縮壓 120, 標準 130 -> 顯示安全綠色
    // 如果收縮壓 150, 標準 130 -> 顯示危險紅色
    let percent = (Number(latest.systolic) / 200) * 100; // 假設200是滿格
    bpProgressBar.style.width = `${percent}%`;
    
    bpProgressBar.className = "progress-bar-fill"; 
    if (Number(latest.systolic) > targetLimit) {
        bpProgressBar.classList.add("danger"); // 紅色
    } else {
        bpProgressBar.classList.add("success"); // 綠色
        // 手動調整 income 顏色 (因為 css .income 可能是綠色)
        bpProgressBar.style.backgroundColor = "#5abf98"; 
    }
  } else {
    latestBpEl.textContent = "-- / --";
    pulseDisplayEl.textContent = "❤️ --";
    bpProgressBar.style.width = "0%";
  }
}

// ===== SweetAlert Flows =====

// 設定標準彈窗 (重複利用 Budget API)
async function openBudgetModal() {
  const { value: amount } = await Swal.fire({
    title: "設定收縮壓警戒值",
    text: "超過此數值將標示為紅色 (預設130)",
    input: "number",
    inputValue: budget.amount,
    showCancelButton: true,
    confirmButtonText: "儲存",
    cancelButtonText: "取消",
    confirmButtonColor: "#5abf98",
    inputValidator: (value) => {
      if (!value || Number(value) < 0) return "請輸入有效數值";
    },
  });

  if (amount) {
    Swal.showLoading();
    try {
      await api("/api/budget", {
        method: "PUT",
        body: JSON.stringify({ amount }),
      });
      await loadBudget();
      Swal.fire("成功", "設定已更新！", "success");
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
}

// 新增紀錄彈窗
async function openAddTransactionModal() {
  const categoryOptions = categories
    .map((cat) => `<option value="${cat.id}">${cat.name}</option>`)
    .join("");

  const today = new Date().toISOString().split("T")[0];

  const { value: formValues } = await Swal.fire({
    title: "紀錄血壓",
    html: `
      <form id="swal-txn-form" class="swal-form">
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1">
             <label>收縮壓 (高)</label>
             <input type="number" id="swal-sys" class="swal2-input" placeholder="120" style="margin:0; width:100%;" required>
          </div>
          <div style="flex:1">
             <label>舒張壓 (低)</label>
             <input type="number" id="swal-dia" class="swal2-input" placeholder="80" style="margin:0; width:100%;" required>
          </div>
        </div>
        <div class="form-group">
            <label>心跳 (Pulse)</label>
            <input type="number" id="swal-pulse" class="swal2-input" placeholder="72" required>
        </div>
        <div class="form-group">
          <label>情境/備註</label>
          <div style="display:flex; gap:5px; margin-bottom:5px;">
             <select id="swal-category" class="swal2-select" style="margin:0; flex:1;">${categoryOptions}</select>
          </div>
          <input type="text" id="swal-note" class="swal2-input" placeholder="備註 (選填，如：頭暈)" style="margin-top:5px;">
        </div>
        <div class="form-group">
          <label>日期</label>
          <input type="date" id="swal-date" class="swal2-input" value="${today}" required>
        </div>
      </form>
    `,
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: "儲存",
    cancelButtonText: "取消",
    confirmButtonColor: "#5abf98",
    preConfirm: () => {
      return {
        date: document.getElementById("swal-date").value,
        systolic: document.getElementById("swal-sys").value,
        diastolic: document.getElementById("swal-dia").value,
        pulse: document.getElementById("swal-pulse").value,
        category_id: document.getElementById("swal-category").value,
        note: document.getElementById("swal-note").value,
      };
    },
  });

  if (formValues) {
    if (!formValues.systolic || !formValues.diastolic)
      return Swal.fire("哎呀！", "血壓數值沒填喔！", "warning");

    Swal.fire({ title: "儲存中...", didOpen: () => Swal.showLoading() });

    try {
      await createTransaction(formValues);
      Swal.fire("成功！", "紀錄完成！", "success");
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
}

// 管理類別彈窗 (與原本相同，僅文字微調)
async function openManageCategoryModal() {
  const categoryListHtml = categories
    .map(
      (cat) => `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; padding:8px; background:#f9f9f9; border-radius:8px;">
        <div style="display:flex; align-items:center; gap:8px; cursor:pointer; flex:1;" onclick="window.editCategory('${cat.id}', '${cat.name}', '${cat.color_hex}')">
          <span style="width:12px; height:12px; border-radius:50%; background:${cat.color_hex}"></span>
          <span>${cat.name}</span>
        </div>
        ${cat.id !== "1" ? `<button onclick="window.deleteCategory('${cat.id}')" style="border:none; background:none; color:red; cursor:pointer;">✕</button>` : ""}
      </div>
    `
    )
    .join("");

  const { value: newCat } = await Swal.fire({
    title: "管理情境",
    html: `
      <div style="text-align:left;">
        <label style="font-weight:bold;">新增情境</label>
        <div style="display:flex; gap:8px; margin-top:8px;">
          <input id="swal-cat-name" class="swal2-input" placeholder="名稱 (如: 運動後)" style="margin:0;">
          <input id="swal-cat-color" type="color" value="#5abf98" style="height:46px; width:60px; border:none; background:none;">
        </div>
      </div>
      <hr style="margin:16px 0;">
      <div style="text-align:left; max-height:200px; overflow-y:auto;">
        ${categoryListHtml}
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: "新增",
    preConfirm: () => {
      const name = document.getElementById("swal-cat-name").value;
      const color = document.getElementById("swal-cat-color").value;
      if (!name) return null;
      return { name, color_hex: color };
    },
  });

  if (newCat) {
    Swal.showLoading();
    try {
      await api("/api/categories", { method: "POST", body: JSON.stringify(newCat) });
      await loadCategories();
      Swal.fire("成功", "類別已新增！", "success").then(() => openManageCategoryModal());
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
}

// 編輯類別
window.editCategory = async function (id, currentName, currentColor) {
  const { value: updatedCat } = await Swal.fire({
    title: "編輯情境",
    html: `
      <div style="text-align:left;">
        <div style="margin-bottom:16px;">
          <label>名稱</label>
          <input id="edit-cat-name" class="swal2-input" value="${currentName}">
        </div>
        <div>
          <label>代表色</label>
          <input id="edit-cat-color" type="color" value="${currentColor}" style="width:100%; height:50px; border:none;">
        </div>
      </div>
    `,
    showCancelButton: true,
    confirmButtonText: "儲存",
    preConfirm: () => {
      return {
        name: document.getElementById("edit-cat-name").value,
        color_hex: document.getElementById("edit-cat-color").value,
      };
    },
  });

  if (updatedCat) {
    Swal.showLoading();
    try {
      await api(`/api/categories/${id}`, { method: "PUT", body: JSON.stringify(updatedCat) });
      await loadCategories();
      Swal.fire("成功", "更新完成！", "success").then(() => openManageCategoryModal());
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
};

// ===== CRUD Operations =====
async function createTransaction(payload) {
  // 這裡不再轉換 amount，而是傳送 systolic/diastolic/pulse
  await api("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      id: `txn-${Date.now()}`,
    }),
  });
  await loadTransactions();
}

// 編輯紀錄
window.editTransaction = async function (id) {
  const txn = transactions.find((t) => t.id === id);
  if (!txn) return;

  const categoryOptions = categories
    .map(
      (cat) =>
        `<option value="${cat.id}" ${cat.id === txn.category_id ? "selected" : ""}>${cat.name}</option>`
    )
    .join("");

  const { value: formValues } = await Swal.fire({
    title: "編輯紀錄",
    html: `
      <form id="swal-txn-form" class="swal-form">
        <div class="form-group" style="display:flex; gap:10px;">
          <div style="flex:1">
             <label>收縮壓</label>
             <input type="number" id="swal-sys" class="swal2-input" value="${txn.systolic}" style="margin:0; width:100%;" required>
          </div>
          <div style="flex:1">
             <label>舒張壓</label>
             <input type="number" id="swal-dia" class="swal2-input" value="${txn.diastolic}" style="margin:0; width:100%;" required>
          </div>
        </div>
        <div class="form-group">
            <label>心跳</label>
            <input type="number" id="swal-pulse" class="swal2-input" value="${txn.pulse}" required>
        </div>
        <div class="form-group">
          <label>情境/備註</label>
           <div style="display:flex; gap:5px; margin-bottom:5px;">
             <select id="swal-category" class="swal2-select" style="margin:0; flex:1;">${categoryOptions}</select>
          </div>
          <input type="text" id="swal-note" class="swal2-input" value="${txn.note || ""}" placeholder="備註">
        </div>
        <div class="form-group">
          <label>日期</label>
          <input type="date" id="swal-date" class="swal2-input" value="${txn.date}" required>
        </div>
      </form>
    `,
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: "儲存",
    preConfirm: () => {
      return {
        date: document.getElementById("swal-date").value,
        systolic: document.getElementById("swal-sys").value,
        diastolic: document.getElementById("swal-dia").value,
        pulse: document.getElementById("swal-pulse").value,
        category_id: document.getElementById("swal-category").value,
        note: document.getElementById("swal-note").value,
      };
    },
  });

  if (formValues) {
    if (!formValues.systolic) return Swal.fire("錯誤", "數值不完整", "warning");

    Swal.showLoading();
    try {
      await api(`/api/transactions/${id}`, {
        method: "PUT",
        body: JSON.stringify(formValues),
      });
      await loadTransactions();
      Swal.fire("成功", "紀錄已更新！", "success");
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
};

window.deleteTransaction = async function (id) {
  const result = await Swal.fire({
    title: "確定刪除？",
    text: "這筆健康紀錄將被刪除",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#ff7675",
    confirmButtonText: "刪除",
    cancelButtonText: "取消",
  });

  if (result.isConfirmed) {
    try {
      await api(`/api/transactions/${id}`, { method: "DELETE" });
      await loadTransactions();
      Swal.fire("已刪除", "", "success");
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
};

window.deleteCategory = async function (id) {
  const result = await Swal.fire({
    title: "刪除類別？",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#ff7675",
    confirmButtonText: "刪除",
  });

  if (result.isConfirmed) {
    try {
      await api(`/api/categories/${id}`, { method: "DELETE" });
      await loadCategories();
      Swal.fire("已刪除", "", "success");
    } catch (error) {
      Swal.fire("失敗", error.message, "error");
    }
  }
};

// ===== Event Listeners =====
goLoginBtn.addEventListener("click", showLogin);
backToLandingBtn.addEventListener("click", showLanding);

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const username = document.getElementById("username").value;
  const password = document.getElementById("password").value;
  try {
    await login(username, password);
    showMain();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

logoutBtn.addEventListener("click", logout);
btnAddTransaction.addEventListener("click", openAddTransactionModal);
btnManageCategory.addEventListener("click", openManageCategoryModal);
budgetSection.addEventListener("click", openBudgetModal);

// ===== Initialize =====
async function init() {
  if (token) {
    const isValid = await validateToken();
    if (isValid) {
      showMain();
    } else {
      showLanding();
    }
  } else {
    showLanding();
  }
}

init();