const params = new URLSearchParams(window.location.search);
const year = Number(params.get("year") ?? "2026");
const month = Number(params.get("month") ?? "3");

const pageTitle = document.getElementById("page-title");
const listTitle = document.getElementById("list-title");
const status = document.getElementById("status");
const ledgerBody = document.getElementById("ledger-body");
const ledgerList = document.getElementById("ledger-list");
const entryForm = document.getElementById("entry-form");
const entryIdInput = document.getElementById("entry-id");
const dayInput = document.getElementById("day");
const expenseInput = document.getElementById("expense");
const incomeInput = document.getElementById("income");
const memoInput = document.getElementById("memo");
const submitButton = document.getElementById("submit-button");
const cancelEditButton = document.getElementById("cancel-edit");
const entryTitle = document.getElementById("entry-title");
const entryNote = document.getElementById("entry-note");
const expenseTotal = document.getElementById("expense-total");
const incomeTotal = document.getElementById("income-total");
const netTotal = document.getElementById("net-total");
const endingBalance = document.getElementById("ending-balance");

let currentItems = [];
let editingId = null;
let refreshTimer = null;

const heading = `${month}月の家計簿リスト`;
pageTitle.textContent = heading;
listTitle.textContent = heading;

const formatYen = (value) =>
  new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0
  }).format(value);

const sortItems = (items) =>
  [...items].sort((left, right) => left.day - right.day || left.id.localeCompare(right.id));

const setStatus = (message, isError = false) => {
  status.textContent = message;
  status.classList.toggle("status-error", isError);
};

const renderSummary = (items) => {
  const totals = items.reduce(
    (accumulator, item) => {
      accumulator.expense += item.expense;
      accumulator.income += item.income;
      return accumulator;
    },
    { expense: 0, income: 0 }
  );

  const sorted = sortItems(items);
  const lastBalance = sorted.length > 0 ? sorted[sorted.length - 1].balance : 0;
  const net = totals.income - totals.expense;

  expenseTotal.textContent = formatYen(totals.expense);
  incomeTotal.textContent = formatYen(totals.income);
  netTotal.textContent = formatYen(net);
  netTotal.className = `summary-value ${net >= 0 ? "amount-plus" : "amount-minus"}`;
  endingBalance.textContent = formatYen(lastBalance);
};

const renderRows = (items) => {
  ledgerBody.innerHTML = "";

  if (items.length === 0) {
    const emptyRow = document.createElement("tr");
    emptyRow.innerHTML = '<td colspan="6">該当するデータがありません。</td>';
    ledgerBody.appendChild(emptyRow);
    return;
  }

  sortItems(items).forEach((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td data-label="日">${item.day}日</td>
      <td data-label="使った金額" class="amount-minus">${formatYen(item.expense)}</td>
      <td data-label="増えた金額" class="amount-plus">${formatYen(item.income)}</td>
      <td data-label="残高" class="balance">${formatYen(item.balance)}</td>
      <td data-label="メモ">${item.memo}</td>
      <td data-label="操作">
        <div class="row-actions">
          <button type="button" class="table-button" data-action="edit" data-id="${item.id}">編集</button>
          <button type="button" class="table-button table-button-danger" data-action="delete" data-id="${item.id}">削除</button>
        </div>
      </td>
    `;
    ledgerBody.appendChild(row);
  });
};

const renderLedger = (items) => {
  currentItems = sortItems(items);
  renderSummary(currentItems);
  renderRows(currentItems);
};

const resetForm = () => {
  entryForm.reset();
  entryIdInput.value = "";
  expenseInput.value = "0";
  incomeInput.value = "0";
  submitButton.textContent = "データを追加";
  cancelEditButton.hidden = true;
  entryTitle.textContent = "家計簿データを追加";
  entryNote.textContent = "オンライン保存後、下の一覧へすぐ反映されます。";
  editingId = null;
  dayInput.focus();
};

const fillForm = (item) => {
  entryIdInput.value = item.id;
  dayInput.value = String(item.day);
  expenseInput.value = String(item.expense);
  incomeInput.value = String(item.income);
  memoInput.value = item.memo;
  submitButton.textContent = "変更を保存";
  cancelEditButton.hidden = false;
  entryTitle.textContent = "家計簿データを編集";
  entryNote.textContent = "編集内容は家族全員の一覧へ反映されます。";
  editingId = item.id;
  dayInput.focus();
};

const loadLedger = async (showStatus = true) => {
  try {
    if (showStatus) {
      setStatus("データを取得しています...");
    }

    const data = await window.supabaseApi.getMonthEntries(year, month);
    renderLedger(data.items);
    if (showStatus) {
      setStatus(`${month}月のデータを表示しています。`);
    }
  } catch (error) {
    setStatus(error.message, true);
  }
};

entryForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    id: entryIdInput.value,
    year,
    month,
    day: Number(dayInput.value),
    expense: Number(expenseInput.value),
    income: Number(incomeInput.value),
    memo: memoInput.value.trim()
  };

  try {
    setStatus(editingId ? "データを更新しています..." : "データを追加しています...");

    const data = editingId
      ? await window.supabaseApi.updateEntry(payload)
      : await window.supabaseApi.createEntry(payload);

    renderLedger(data.items);
    setStatus(
      editingId
        ? `${payload.day}日のデータを更新しました。`
        : `${payload.day}日のデータを追加しました。`
    );
    resetForm();
    ledgerList.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    setStatus(error.message, true);
  }
});

cancelEditButton.addEventListener("click", () => {
  resetForm();
  setStatus("編集をキャンセルしました。");
});

ledgerBody.addEventListener("click", async (event) => {
  const target = event.target.closest("button[data-action]");
  if (!target) {
    return;
  }

  const { action, id } = target.dataset;
  const item = currentItems.find((entry) => entry.id === id);

  if (!item) {
    setStatus("対象データが見つかりませんでした。", true);
    return;
  }

  if (action === "edit") {
    fillForm(item);
    setStatus(`${item.day}日のデータを編集中です。`);
    return;
  }

  try {
    setStatus("データを削除しています...");
    const data = await window.supabaseApi.deleteEntry({ id, year, month });
    renderLedger(data.items);
    if (editingId === id) {
      resetForm();
    }
    setStatus(`${item.day}日のデータを削除しました。`);
  } catch (error) {
    setStatus(error.message, true);
  }
});

window.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    window.clearInterval(refreshTimer);
    refreshTimer = null;
    return;
  }

  loadLedger(false);
  if (!refreshTimer) {
    refreshTimer = window.setInterval(() => {
      loadLedger(false);
    }, 15000);
  }
});

loadLedger();
refreshTimer = window.setInterval(() => {
  loadLedger(false);
}, 15000);
