/*  Classroom Account Tracker – App Logic
    All data lives in localStorage under the key "classroomTracker".  */

(function () {
  "use strict";

  // ── Default state ──────────────────────────────────────────────
  const DEFAULT_ACCOUNTS = [
    { name: "General Classroom Fund", startingBalance: 0 },
    { name: "Activities & Field Trips", startingBalance: 0 },
    { name: "Technology & Equipment", startingBalance: 0 },
  ];

  const DEFAULT_CATEGORIES = [
    "Classroom Supplies",
    "Books & Literature",
    "Technology",
    "Field Trips",
    "Printing & Copies",
    "Snacks & Rewards",
    "Furniture & Equipment",
    "Professional Development",
    "Funding / Reimbursement",
    "Other",
  ];

  const STORAGE_KEY = "classroomTracker";

  // ── Helpers ────────────────────────────────────────────────────
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function formatCurrency(n) {
    return "$" + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function todayISO() {
    const d = new Date();
    return d.toISOString().split("T")[0];
  }

  // ── Data layer ─────────────────────────────────────────────────
  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* corrupted – fall through */
    }
    return { accounts: structuredClone(DEFAULT_ACCOUNTS), transactions: [], categories: [...DEFAULT_CATEGORIES] };
  }

  function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  let data = loadData();
  // Migrate: ensure categories array exists for users with older saved data
  if (!data.categories) {
    data.categories = [...DEFAULT_CATEGORIES];
    saveData(data);
  }

  // ── DOM references ─────────────────────────────────────────────
  const $cards = document.getElementById("account-cards");
  const $form = document.getElementById("transaction-form");
  const $formTitle = document.getElementById("form-title");
  const $formSubmitBtn = document.getElementById("form-submit-btn");
  const $formCancelBtn = document.getElementById("form-cancel-btn");
  const $editId = document.getElementById("edit-id");
  const $accountSelect = document.getElementById("account-select");
  const $txType = document.getElementById("tx-type");
  const $txAmount = document.getElementById("tx-amount");
  const $txDate = document.getElementById("tx-date");
  const $txCategory = document.getElementById("tx-category");
  const $txDesc = document.getElementById("tx-description");
  const $historyBody = document.getElementById("history-body");
  const $noTx = document.getElementById("no-transactions");
  const $filterAccount = document.getElementById("filter-account");
  const $filterCategory = document.getElementById("filter-category");
  const $exportBtn = document.getElementById("export-btn");
  const $settingsContainer = document.getElementById("account-settings");
  const $saveSettingsBtn = document.getElementById("save-settings-btn");
  const $categorySettings = document.getElementById("category-settings");
  const $newCategoryInput = document.getElementById("new-category-input");
  const $addCategoryBtn = document.getElementById("add-category-btn");

  // ── Render: Dashboard cards ────────────────────────────────────
  function renderCards() {
    $cards.innerHTML = "";
    data.accounts.forEach((acct, idx) => {
      const txs = data.transactions.filter((t) => t.accountIndex === idx);
      const totalExpenses = txs
        .filter((t) => t.type === "expense")
        .reduce((s, t) => s + t.amount, 0);
      const totalDeposits = txs
        .filter((t) => t.type === "deposit")
        .reduce((s, t) => s + t.amount, 0);
      const balance = acct.startingBalance + totalDeposits - totalExpenses;

      const card = document.createElement("div");
      card.className = "account-card";
      card.innerHTML = `
        <div class="card-label">${escapeHtml(acct.name)}</div>
        <div class="card-balance">${balance < 0 ? "−" : ""}${formatCurrency(balance)}</div>
        <div class="card-stats">
          <span>▲ ${formatCurrency(totalDeposits)}</span>
          <span>▼ ${formatCurrency(totalExpenses)}</span>
          <span>${txs.length} txn${txs.length !== 1 ? "s" : ""}</span>
        </div>
      `;
      $cards.appendChild(card);
    });
  }

  // ── Render: Account <select> options ───────────────────────────
  function renderAccountOptions() {
    // Form select
    $accountSelect.innerHTML = "";
    data.accounts.forEach((a, i) => {
      const opt = document.createElement("option");
      opt.value = i;
      opt.textContent = a.name;
      $accountSelect.appendChild(opt);
    });

    // Filter select
    $filterAccount.innerHTML = '<option value="all">All Accounts</option>';
    data.accounts.forEach((a, i) => {
      const opt = document.createElement("option");
      opt.value = i;
      opt.textContent = a.name;
      $filterAccount.appendChild(opt);
    });
  }

  // ── Render: Category <select> in form ─────────────────────────
  function renderCategoryOptions() {
    const current = $txCategory.value;
    $txCategory.innerHTML = "";
    data.categories.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      $txCategory.appendChild(opt);
    });
    // Preserve selection if still valid
    if (data.categories.includes(current)) $txCategory.value = current;
  }

  // ── Render: Category filter ────────────────────────────────────
  function renderCategoryFilter() {
    const cats = [...new Set([
      ...data.categories,
      ...data.transactions.map((t) => t.category),
    ])].sort();
    $filterCategory.innerHTML = '<option value="all">All Categories</option>';
    cats.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      $filterCategory.appendChild(opt);
    });
  }

  // ── Render: Transaction history table ──────────────────────────
  function renderHistory() {
    const acctFilter = $filterAccount.value;
    const catFilter = $filterCategory.value;

    let txs = [...data.transactions];

    if (acctFilter !== "all") {
      txs = txs.filter((t) => t.accountIndex === Number(acctFilter));
    }
    if (catFilter !== "all") {
      txs = txs.filter((t) => t.category === catFilter);
    }

    // Sort newest first
    txs.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));

    $historyBody.innerHTML = "";

    if (txs.length === 0) {
      $noTx.style.display = "block";
      return;
    }
    $noTx.style.display = "none";

    txs.forEach((tx) => {
      const acctName = data.accounts[tx.accountIndex]?.name ?? "Unknown";
      const sign = tx.type === "expense" ? "−" : "+";
      const amtClass = tx.type === "expense" ? "amount-expense" : "amount-deposit";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${tx.date}</td>
        <td><span class="account-badge acct-${tx.accountIndex}">${escapeHtml(acctName)}</span></td>
        <td>${escapeHtml(tx.category)}</td>
        <td>${escapeHtml(tx.description)}</td>
        <td class="text-right ${amtClass}">${sign}${formatCurrency(tx.amount)}</td>
        <td class="action-btns">
          <button title="Edit" data-action="edit" data-id="${tx.id}">✏️</button>
          <button title="Delete" class="delete-btn" data-action="delete" data-id="${tx.id}">🗑️</button>
        </td>
      `;
      $historyBody.appendChild(tr);
    });
  }

  // ── Render: Account settings ───────────────────────────────────
  function renderSettings() {
    $settingsContainer.innerHTML = "";
    data.accounts.forEach((acct, idx) => {
      const row = document.createElement("div");
      row.className = "setting-row";
      row.innerHTML = `
        <div class="form-group">
          <label>Account ${idx + 1} Name</label>
          <input type="text" class="setting-name" data-idx="${idx}" value="${escapeHtml(acct.name)}" maxlength="60" />
        </div>
        <div class="form-group">
          <label>Starting Balance ($)</label>
          <input type="number" class="setting-balance" data-idx="${idx}" value="${acct.startingBalance}" step="0.01" />
        </div>
      `;
      $settingsContainer.appendChild(row);
    });
  }

  // ── Render: Category settings editor ───────────────────────────
  function renderCategorySettings() {
    $categorySettings.innerHTML = "";
    data.categories.forEach((cat, idx) => {
      const row = document.createElement("div");
      row.className = "category-row";
      row.innerHTML = `
        <input type="text" class="cat-name" data-idx="${idx}" value="${escapeHtml(cat)}" maxlength="60" />
        <button class="btn btn-small btn-outline delete-cat-btn" data-idx="${idx}" title="Remove category">✕</button>
      `;
      $categorySettings.appendChild(row);
    });
  }

  // ── Full re‑render ─────────────────────────────────────────────
  function render() {
    renderCards();
    renderAccountOptions();
    renderCategoryOptions();
    renderCategoryFilter();
    renderHistory();
    renderSettings();
    renderCategorySettings();
  }

  // ── Form: submit (add or update) ───────────────────────────────
  $form.addEventListener("submit", (e) => {
    e.preventDefault();

    const tx = {
      id: $editId.value || generateId(),
      accountIndex: Number($accountSelect.value),
      type: $txType.value,
      amount: Math.round(parseFloat($txAmount.value) * 100) / 100,
      date: $txDate.value,
      category: $txCategory.value,
      description: $txDesc.value.trim(),
    };

    if (tx.amount <= 0 || !tx.date || !tx.description) return;

    if ($editId.value) {
      // Update existing
      const idx = data.transactions.findIndex((t) => t.id === $editId.value);
      if (idx !== -1) data.transactions[idx] = tx;
    } else {
      data.transactions.push(tx);
    }

    saveData(data);
    resetForm();
    render();
  });

  // ── Form: cancel edit ──────────────────────────────────────────
  $formCancelBtn.addEventListener("click", () => {
    resetForm();
  });

  function resetForm() {
    $form.reset();
    $editId.value = "";
    $txDate.value = todayISO();
    $formTitle.textContent = "Add Transaction";
    $formSubmitBtn.textContent = "Add Transaction";
    $formCancelBtn.style.display = "none";
  }

  // ── History: edit / delete via event delegation ────────────────
  $historyBody.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;

    if (action === "delete") {
      if (!confirm("Delete this transaction?")) return;
      data.transactions = data.transactions.filter((t) => t.id !== id);
      saveData(data);
      render();
    }

    if (action === "edit") {
      const tx = data.transactions.find((t) => t.id === id);
      if (!tx) return;
      $editId.value = tx.id;
      $accountSelect.value = tx.accountIndex;
      $txType.value = tx.type;
      $txAmount.value = tx.amount;
      $txDate.value = tx.date;
      $txCategory.value = tx.category;
      $txDesc.value = tx.description;
      $formTitle.textContent = "Edit Transaction";
      $formSubmitBtn.textContent = "Save Changes";
      $formCancelBtn.style.display = "inline-block";
      document.getElementById("transaction-form-section").scrollIntoView({ behavior: "smooth" });
    }
  });

  // ── Filters ────────────────────────────────────────────────────
  $filterAccount.addEventListener("change", renderHistory);
  $filterCategory.addEventListener("change", renderHistory);

  // ── Settings: save accounts ────────────────────────────────────
  $saveSettingsBtn.addEventListener("click", () => {
    document.querySelectorAll(".setting-name").forEach((input) => {
      const idx = Number(input.dataset.idx);
      const name = input.value.trim();
      if (name) data.accounts[idx].name = name;
    });
    document.querySelectorAll(".setting-balance").forEach((input) => {
      const idx = Number(input.dataset.idx);
      data.accounts[idx].startingBalance = Math.round(parseFloat(input.value || 0) * 100) / 100;
    });
    // Save renamed categories
    document.querySelectorAll(".cat-name").forEach((input) => {
      const idx = Number(input.dataset.idx);
      const oldName = data.categories[idx];
      const newName = input.value.trim();
      if (newName && newName !== oldName) {
        // Update existing transactions that used the old name
        data.transactions.forEach((tx) => {
          if (tx.category === oldName) tx.category = newName;
        });
        data.categories[idx] = newName;
      }
    });
    saveData(data);
    render();
    alert("Settings saved!");
  });

  // ── Settings: add category ─────────────────────────────────────
  $addCategoryBtn.addEventListener("click", () => {
    const name = $newCategoryInput.value.trim();
    if (!name) return;
    if (data.categories.some((c) => c.toLowerCase() === name.toLowerCase())) {
      alert("That category already exists.");
      return;
    }
    data.categories.push(name);
    $newCategoryInput.value = "";
    saveData(data);
    render();
  });

  // ── Settings: delete category (event delegation) ───────────────
  $categorySettings.addEventListener("click", (e) => {
    const btn = e.target.closest(".delete-cat-btn");
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    const catName = data.categories[idx];
    const usedCount = data.transactions.filter((t) => t.category === catName).length;
    const msg = usedCount
      ? `"${catName}" is used by ${usedCount} transaction(s). Delete anyway?`
      : `Delete category "${catName}"?`;
    if (!confirm(msg)) return;
    data.categories.splice(idx, 1);
    saveData(data);
    render();
  });

  // ── Export CSV ─────────────────────────────────────────────────
  $exportBtn.addEventListener("click", () => {
    if (data.transactions.length === 0) {
      alert("No transactions to export.");
      return;
    }
    const rows = [["Date", "Account", "Type", "Category", "Description", "Amount"]];
    const sorted = [...data.transactions].sort((a, b) =>
      a.date > b.date ? 1 : a.date < b.date ? -1 : 0
    );
    sorted.forEach((tx) => {
      rows.push([
        tx.date,
        data.accounts[tx.accountIndex]?.name ?? "Unknown",
        tx.type,
        tx.category,
        '"' + tx.description.replace(/"/g, '""') + '"',
        tx.type === "expense" ? "-" + tx.amount.toFixed(2) : tx.amount.toFixed(2),
      ]);
    });
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "classroom_spending_" + todayISO() + ".csv";
    a.click();
    URL.revokeObjectURL(url);
  });

  // ── XSS‑safe text helper ──────────────────────────────────────
  function escapeHtml(str) {
    const div = document.createElement("div");
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  // ── Init ───────────────────────────────────────────────────────
  $txDate.value = todayISO();
  render();
})();
