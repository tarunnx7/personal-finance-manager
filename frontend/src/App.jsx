import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import "./App.css";

const API = "https://personal-finance-manager-eb6i.onrender.com";

const expenseCategories = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Entertainment",
  "Health",
  "Education",
  "Travel",
  "Other",
];

const incomeCategories = [
  "Salary",
  "Freelance",
  "Investment",
  "Business",
  "Other",
];

const navItems = [
  { id: "dashboard", label: "Dashboard", icon: "⌂" },
  { id: "transactions", label: "Transactions", icon: "↔" },
  { id: "budgets", label: "Budgets", icon: "◫" },
  { id: "recurring", label: "Recurring", icon: "↻" },
  { id: "reports", label: "Reports", icon: "▥" },
];

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value) {
  if (!value) return "-";

  const d = new Date(value);

  if (Number.isNaN(d.getTime())) return value;

  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function normalizeArray(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.data)) return data.data;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
}

function getCurrentFinancialYear() {
  const today = new Date();
  const month = today.getMonth() + 1;
  return month >= 4 ? today.getFullYear() : today.getFullYear() - 1;
}

function getFinancialYearLabel(startYear) {
  return `FY ${startYear}-${String(startYear + 1).slice(-2)}`;
}

function getFinancialYearForDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
}

function isDateInFinancialYear(value, startYear) {
  return getFinancialYearForDate(value) === Number(startYear);
}

function getFinancialMonthIndex(value, startYear) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return -1;
  const year = date.getFullYear();
  const month = date.getMonth() + 1;

  if (year === Number(startYear) && month >= 4) return month - 4;
  if (year === Number(startYear) + 1 && month <= 3) return month + 8;
  return -1;
}

const financialMonthNames = [
  "April", "May", "June", "July", "August", "September",
  "October", "November", "December", "January", "February", "March",
];

function App() {
  const [page, setPage] = useState("dashboard");

  const [dashboard, setDashboard] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [recurring, setRecurring] = useState([]);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  const [showTransactionForm, setShowTransactionForm] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [editingTransaction, setEditingTransaction] = useState(null);

  const [showBudgetForm, setShowBudgetForm] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);

  const [showRecurringForm, setShowRecurringForm] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState(null);

  const [transactionSearch, setTransactionSearch] = useState("");
  const [transactionFilter, setTransactionFilter] = useState("all");
  const [transactionCategory, setTransactionCategory] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [financialYear, setFinancialYear] = useState(getCurrentFinancialYear());

  const [transactionForm, setTransactionForm] = useState({
    amount: "",
    category: "Food",
    description: "",
    date: new Date().toISOString().slice(0, 10),
    type: "expense",
  });

  const [budgetForm, setBudgetForm] = useState({
    category: "Food",
    amount: "",
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
  });

  const [recurringForm, setRecurringForm] = useState({
    amount: "",
    category: "Food",
    description: "",
    type: "expense",
    frequency: "monthly",
    next_date: new Date().toISOString().slice(0, 10),
  });

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => setToast(null), 3500);

    return () => clearTimeout(timer);
  }, [toast]);

  async function loadAll(skipRecurringGeneration = false) {
    setLoading(true);

    const results = await Promise.allSettled([
      axios.get(`${API}/dashboard`),
      axios.get(`${API}/transactions`),
      axios.get(`${API}/budgets`),
      axios.get(`${API}/recurring`),
    ]);

    if (results[0].status === "fulfilled") {
      setDashboard(results[0].value.data);
    }

    if (results[1].status === "fulfilled") {
      setTransactions(normalizeArray(results[1].value.data));
    }

    if (results[2].status === "fulfilled") {
      setBudgets(normalizeArray(results[2].value.data));
    }

    let recurringItems = [];
    if (results[3].status === "fulfilled") {
      recurringItems = normalizeArray(results[3].value.data);
      setRecurring(recurringItems);
    }

    // Automatically materialize every recurring occurrence that is due.
    // The backend advances next_date after each generated occurrence, so
    // overdue recurring items are caught up one occurrence at a time.
    if (!skipRecurringGeneration && recurringItems.length > 0) {
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      let generatedAny = false;

      for (const item of recurringItems) {
        let nextDate = String(item.next_date || "").slice(0, 10);
        let guard = 0;

        while (nextDate) {
          const due = new Date(`${nextDate}T00:00:00`);
          if (Number.isNaN(due.getTime()) || due > today || guard >= 120) break;

          try {
            const response = await axios.post(`${API}/recurring/${item.id}/generate`);
            nextDate = String(response.data?.next_date || "").slice(0, 10);
            generatedAny = true;
            guard += 1;
          } catch {
            break;
          }
        }
      }

      if (generatedAny) {
        await loadAll(true);
        return;
      }
    }

    setLoading(false);
  }

  function showToast(message, type = "success") {
    setToast({ message, type });
  }

  function resetTransactionForm() {
    setTransactionForm({
      amount: "",
      category: "Food",
      description: "",
      date: new Date().toISOString().slice(0, 10),
      type: "expense",
    });

    setEditingTransaction(null);
  }

  function resetBudgetForm() {
    setBudgetForm({
      category: "Food",
      amount: "",
      month: new Date().getMonth() + 1,
      year: new Date().getFullYear(),
    });

    setEditingBudget(null);
  }

  function resetRecurringForm() {
    setRecurringForm({
      amount: "",
      category: "Food",
      description: "",
      type: "expense",
      frequency: "monthly",
      next_date: new Date().toISOString().slice(0, 10),
    });

    setEditingRecurring(null);
  }

  function handleTransactionTypeChange(type) {
    const categories =
      type === "income" ? incomeCategories : expenseCategories;

    setTransactionForm({
      ...transactionForm,
      type,
      category: categories[0],
    });
  }

  function handleRecurringTypeChange(type) {
    const categories =
      type === "income" ? incomeCategories : expenseCategories;

    setRecurringForm({
      ...recurringForm,
      type,
      category: categories[0],
    });
  }

  async function importCsv() {
    if (!csvFile) {
      showToast("Please choose a CSV file first.", "error");
      return;
    }

    try {
      const formData = new FormData();
      formData.append("file", csvFile);

      await axios.post(`${API}/transactions/import-csv`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      showToast("CSV transactions imported successfully.");
      setCsvFile(null);
      setShowCsvImport(false);
      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail || "Could not import CSV file.",
        "error"
      );
    }
  }

  async function saveTransaction(e) {
    e.preventDefault();

    try {
      const payload = {
        amount: Number(transactionForm.amount),
        category: transactionForm.category,
        description: transactionForm.description,
        date: transactionForm.date,
        type: transactionForm.type,
      };

      if (editingTransaction) {
        const response = await axios.put(
          `${API}/transactions/${editingTransaction.id}`,
          payload
        );

        const updated =
          response.data?.transaction ||
          response.data?.data ||
          response.data?.item ||
          response.data;

        const updatedTransaction =
          updated &&
          typeof updated === "object" &&
          !Array.isArray(updated)
            ? {
                ...editingTransaction,
                ...payload,
                ...updated,
                id: editingTransaction.id,
              }
            : {
                ...editingTransaction,
                ...payload,
              };

        setTransactions((current) =>
          current.map((item) =>
            item.id === editingTransaction.id
              ? updatedTransaction
              : item
          )
        );

        showToast("Transaction updated successfully.");
      } else {
        const response = await axios.post(`${API}/transactions`, payload);

        const created =
          response.data?.transaction ||
          response.data?.data ||
          response.data?.item ||
          response.data;

        if (created && !Array.isArray(created) && typeof created === "object") {
          setTransactions((current) => [
            created,
            ...current.filter((item) => item.id !== created.id),
          ]);
        }

        showToast("Transaction added successfully.");
      }

      setShowTransactionForm(false);
      resetTransactionForm();

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail || "Could not save transaction.",
        "error"
      );
    }
  }

  function startEditTransaction(transaction) {
    setEditingTransaction(transaction);

    setTransactionForm({
      amount: transaction.amount ?? "",
      category: transaction.category ?? "Other",
      description: transaction.description ?? "",
      date: String(transaction.date || "").slice(0, 10),
      type: transaction.type ?? "expense",
    });

    setShowTransactionForm(true);
  }

  async function deleteTransaction(id) {
    if (!window.confirm("Delete this transaction?")) return;

    try {
      await axios.delete(`${API}/transactions/${id}`);

      showToast("Transaction deleted.");

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail || "Could not delete transaction.",
        "error"
      );
    }
  }

  async function saveBudget(e) {
    e.preventDefault();

    try {
      const payload = {
        category: budgetForm.category,
        amount: Number(budgetForm.amount),
        month: Number(budgetForm.month),
        year: Number(budgetForm.year),
      };

      if (editingBudget) {
        await axios.put(`${API}/budgets/${editingBudget.id}`, payload);

        showToast("Budget updated successfully.");
      } else {
        await axios.post(`${API}/budgets`, payload);

        showToast("Budget created successfully.");
      }

      setShowBudgetForm(false);
      resetBudgetForm();

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail || "Could not save budget.",
        "error"
      );
    }
  }

  function startEditBudget(budget) {
    setEditingBudget(budget);

    setBudgetForm({
      category: budget.category ?? "Food",
      amount: budget.amount ?? "",
      month: budget.month ?? new Date().getMonth() + 1,
      year: budget.year ?? new Date().getFullYear(),
    });

    setShowBudgetForm(true);
  }

  async function deleteBudget(id) {
    if (!window.confirm("Delete this budget?")) return;

    try {
      await axios.delete(`${API}/budgets/${id}`);

      showToast("Budget deleted.");

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail || "Could not delete budget.",
        "error"
      );
    }
  }

  async function saveRecurring(e) {
    e.preventDefault();

    try {
      const payload = {
        amount: Number(recurringForm.amount),
        category: recurringForm.category,
        description: recurringForm.description,
        type: recurringForm.type,
        frequency: recurringForm.frequency,
        next_date: recurringForm.next_date,
      };

      if (editingRecurring) {
        await axios.put(`${API}/recurring/${editingRecurring.id}`, payload);

        showToast("Recurring transaction updated.");
      } else {
        await axios.post(`${API}/recurring`, payload);

        showToast("Recurring transaction added.");
      }

      setShowRecurringForm(false);
      resetRecurringForm();

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail ||
          "Could not save recurring transaction.",
        "error"
      );
    }
  }

  function startEditRecurring(item) {
    setEditingRecurring(item);

    setRecurringForm({
      amount: item.amount ?? "",
      category: item.category ?? "Food",
      description: item.description ?? "",
      type: item.type ?? "expense",
      frequency: item.frequency ?? "monthly",
      next_date: String(item.next_date || "").slice(0, 10),
    });

    setShowRecurringForm(true);
  }

  async function deleteRecurring(id) {
    if (!window.confirm("Delete this recurring transaction?")) return;

    try {
      await axios.delete(`${API}/recurring/${id}`);

      showToast("Recurring transaction deleted.");

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail ||
          "Could not delete recurring transaction.",
        "error"
      );
    }
  }

  async function generateRecurring(id) {
    try {
      await axios.post(`${API}/recurring/${id}/generate`);

      showToast("Recurring transaction generated.");

      await loadAll();
    } catch (error) {
      showToast(
        error.response?.data?.detail ||
          "Could not generate transaction.",
        "error"
      );
    }
  }

  const financialYears = useMemo(() => {
    const years = new Set([getCurrentFinancialYear()]);

    transactions.forEach((transaction) => {
      const year = getFinancialYearForDate(transaction.date);
      if (year !== null) years.add(year);
    });

    budgets.forEach((budget) => {
      const month = Number(budget.month);
      const year = Number(budget.year);
      if (Number.isFinite(month) && Number.isFinite(year)) {
        years.add(month >= 4 ? year : year - 1);
      }
    });

    return [...years].sort((a, b) => b - a);
  }, [transactions, budgets]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((transaction) => {
      const search = transactionSearch.toLowerCase().trim();

      const description = String(
        transaction.description || ""
      ).toLowerCase();

      const category = String(
        transaction.category || ""
      ).toLowerCase();

      const amount = String(
        transaction.amount || ""
      ).toLowerCase();

      const matchesSearch =
        !search ||
        description.includes(search) ||
        category.includes(search) ||
        amount.includes(search);

      const matchesType =
        transactionFilter === "all" ||
        String(transaction.type || "").toLowerCase() ===
          String(transactionFilter).toLowerCase();

      const matchesCategory =
        transactionCategory === "all" ||
        String(transaction.category || "").toLowerCase() ===
          String(transactionCategory || "").toLowerCase();

      const transactionDate = String(
        transaction.date || ""
      ).slice(0, 10);

      const matchesFrom =
        !fromDate || transactionDate >= fromDate;

      const matchesTo =
        !toDate || transactionDate <= toDate;

      return (
        matchesSearch &&
        matchesType &&
        matchesCategory &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [
    transactions,
    transactionSearch,
    transactionFilter,
    transactionCategory,
    fromDate,
    toDate,
  ]);

  function renderPage() {
    if (loading && !dashboard) {
      return (
        <div className="loading-state">
          <div className="spinner" />
          <span>Loading your finances...</span>
        </div>
      );
    }

    switch (page) {
      case "transactions":
        return (
          <TransactionsPage
            transactions={filteredTransactions}
            search={transactionSearch}
            setSearch={setTransactionSearch}
            filter={transactionFilter}
            setFilter={setTransactionFilter}
            category={transactionCategory}
            setCategory={setTransactionCategory}
            categories={[...new Set(transactions.map((item) => item.category).filter(Boolean))].sort()}
            fromDate={fromDate}
            setFromDate={setFromDate}
            toDate={toDate}
            setToDate={setToDate}
            onAdd={() => {
              resetTransactionForm();
              setShowTransactionForm(true);
            }}
            onEdit={startEditTransaction}
            onDelete={deleteTransaction}
            onImport={() => {
              setCsvFile(null);
              setShowCsvImport(true);
            }}
          />
        );

      case "budgets":
        return (
          <BudgetsPage
            budgets={budgets}
            transactions={transactions}
            financialYear={financialYear}
            onAdd={() => {
              resetBudgetForm();
              setShowBudgetForm(true);
            }}
            onEdit={startEditBudget}
            onDelete={deleteBudget}
          />
        );

      case "recurring":
        return (
          <RecurringPage
            recurring={recurring}
            onAdd={() => {
              resetRecurringForm();
              setShowRecurringForm(true);
            }}
            onEdit={startEditRecurring}
            onDelete={deleteRecurring}
            onGenerate={generateRecurring}
          />
        );

      case "reports":
        return (
          <ReportsPage
            transactions={transactions}
            budgets={budgets}
            financialYear={financialYear}
            setFinancialYear={setFinancialYear}
            financialYears={financialYears}
          />
        );

      default:
        return (
          <DashboardPage
            dashboard={dashboard}
            summary={dashboard?.summary || {}}
            transactions={transactions}
            budgets={budgets}
            financialYear={financialYear}
            setFinancialYear={setFinancialYear}
            financialYears={financialYears}
            onTransactions={() => setPage("transactions")}
          />
        );
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">₹</div>

          <div>
            <strong>Finora</strong>
            <span>Personal Finance</span>
          </div>
        </div>

        <nav className="nav">
          <div className="nav-section-label">
            OVERVIEW
          </div>

          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${
                page === item.id ? "active" : ""
              }`}
              onClick={() => setPage(item.id)}
            >
              <span className="nav-icon">
                {item.icon}
              </span>

              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-icon">✦</div>

            <div>
              <strong>Stay on track</strong>
              <span>
                Review your spending regularly.
              </span>
            </div>
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <div className="breadcrumb">
              PERSONAL FINANCE
            </div>

            <h1>
              {
                navItems.find(
                  (item) => item.id === page
                )?.label
              }
            </h1>
          </div>

          <div className="topbar-actions">
            <button
              className="icon-button"
              onClick={loadAll}
              title="Refresh"
            >
              ↻
            </button>

            <div className="profile">
              <div className="avatar">T</div>

              <div>
                <strong>My Account</strong>
                <span>Personal</span>
              </div>
            </div>
          </div>
        </header>

        <section className="content">
          {renderPage()}
        </section>
      </main>

      {showTransactionForm && (
        <Modal
          title={
            editingTransaction
              ? "Edit transaction"
              : "Add transaction"
          }
          subtitle="Keep your financial records up to date."
          onClose={() => {
            setShowTransactionForm(false);
            resetTransactionForm();
          }}
        >
          <form
            onSubmit={saveTransaction}
            className="form"
          >
            <div className="form-grid">
              <Field label="Amount">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={transactionForm.amount}
                  onChange={(e) =>
                    setTransactionForm({
                      ...transactionForm,
                      amount: e.target.value,
                    })
                  }
                  placeholder="e.g. 750"
                />
              </Field>

              <Field label="Type">
                <select
                  value={transactionForm.type}
                  onChange={(e) =>
                    handleTransactionTypeChange(
                      e.target.value
                    )
                  }
                >
                  <option value="expense">
                    Expense
                  </option>

                  <option value="income">
                    Income
                  </option>
                </select>
              </Field>

              <Field label="Category">
                <select
                  value={transactionForm.category}
                  onChange={(e) =>
                    setTransactionForm({
                      ...transactionForm,
                      category: e.target.value,
                    })
                  }
                >
                  {(transactionForm.type === "income"
                    ? incomeCategories
                    : expenseCategories
                  ).map((category) => (
                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>
                  ))}
                </select>
              </Field>

              <DatePicker
                label="Date"
                value={transactionForm.date}
                onChange={(value) =>
                  setTransactionForm({ ...transactionForm, date: value })
                }
              />
            </div>

            <Field label="Description">
              <input
                required
                value={transactionForm.description}
                onChange={(e) =>
                  setTransactionForm({
                    ...transactionForm,
                    description: e.target.value,
                  })
                }
                placeholder="What was this transaction for?"
              />
            </Field>

            <ModalActions
              onCancel={() => {
                setShowTransactionForm(false);
                resetTransactionForm();
              }}
              submit={
                editingTransaction
                  ? "Save changes"
                  : "Add transaction"
              }
            />
          </form>
        </Modal>
      )}

      {showCsvImport && (
        <Modal
          title="Import transactions"
          subtitle="Upload a CSV file to add transactions in bulk."
          onClose={() => {
            setShowCsvImport(false);
            setCsvFile(null);
          }}
        >
          <div className="form">
            <Field label="CSV file">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              />
            </Field>
            <p className="muted csv-help">Choose the CSV exported from your transaction system. The backend import endpoint will validate and create the records.</p>
          </div>
          <div className="modal-actions csv-modal-actions">
            <button type="button" className="secondary-button" onClick={() => { setShowCsvImport(false); setCsvFile(null); }}>Cancel</button>
            <button type="button" className="primary-button" onClick={importCsv}>Import CSV</button>
          </div>
        </Modal>
      )}

      {showBudgetForm && (
        <Modal
          title={
            editingBudget
              ? "Edit budget"
              : "Create budget"
          }
          subtitle="Set a monthly spending limit."
          onClose={() => {
            setShowBudgetForm(false);
            resetBudgetForm();
          }}
        >
          <form
            onSubmit={saveBudget}
            className="form"
          >
            <Field label="Category">
              <select
                value={budgetForm.category}
                onChange={(e) =>
                  setBudgetForm({
                    ...budgetForm,
                    category: e.target.value,
                  })
                }
              >
                {expenseCategories.map(
                  (category) => (
                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>
                  )
                )}
              </select>
            </Field>

            <div className="form-grid">
              <Field label="Budget amount">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={budgetForm.amount}
                  onChange={(e) =>
                    setBudgetForm({
                      ...budgetForm,
                      amount: e.target.value,
                    })
                  }
                  placeholder="5000"
                />
              </Field>

              <Field label="Month">
                <select
                  value={budgetForm.month}
                  onChange={(e) =>
                    setBudgetForm({
                      ...budgetForm,
                      month: e.target.value,
                    })
                  }
                >
                  {[
                    "January",
                    "February",
                    "March",
                    "April",
                    "May",
                    "June",
                    "July",
                    "August",
                    "September",
                    "October",
                    "November",
                    "December",
                  ].map((month, index) => (
                    <option
                      key={month}
                      value={index + 1}
                    >
                      {month}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Year">
                <input
                  type="number"
                  required
                  value={budgetForm.year}
                  onChange={(e) =>
                    setBudgetForm({
                      ...budgetForm,
                      year: e.target.value,
                    })
                  }
                />
              </Field>
            </div>

            <ModalActions
              onCancel={() => {
                setShowBudgetForm(false);
                resetBudgetForm();
              }}
              submit={
                editingBudget
                  ? "Save changes"
                  : "Create budget"
              }
            />
          </form>
        </Modal>
      )}

      {showRecurringForm && (
        <Modal
          title={
            editingRecurring
              ? "Edit recurring"
              : "Add recurring"
          }
          subtitle="Automate regular income and expenses."
          onClose={() => {
            setShowRecurringForm(false);
            resetRecurringForm();
          }}
        >
          <form
            onSubmit={saveRecurring}
            className="form"
          >
            <div className="form-grid">
              <Field label="Amount">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={recurringForm.amount}
                  onChange={(e) =>
                    setRecurringForm({
                      ...recurringForm,
                      amount: e.target.value,
                    })
                  }
                />
              </Field>

              <Field label="Type">
                <select
                  value={recurringForm.type}
                  onChange={(e) =>
                    handleRecurringTypeChange(
                      e.target.value
                    )
                  }
                >
                  <option value="expense">
                    Expense
                  </option>

                  <option value="income">
                    Income
                  </option>
                </select>
              </Field>

              <Field label="Category">
                <select
                  value={recurringForm.category}
                  onChange={(e) =>
                    setRecurringForm({
                      ...recurringForm,
                      category: e.target.value,
                    })
                  }
                >
                  {(recurringForm.type === "income"
                    ? incomeCategories
                    : expenseCategories
                  ).map((category) => (
                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Frequency">
                <select
                  value={recurringForm.frequency}
                  onChange={(e) =>
                    setRecurringForm({
                      ...recurringForm,
                      frequency: e.target.value,
                    })
                  }
                >
                  <option value="daily">
                    Daily
                  </option>

                  <option value="weekly">
                    Weekly
                  </option>

                  <option value="monthly">
                    Monthly
                  </option>

                  <option value="yearly">
                    Yearly
                  </option>
                </select>
              </Field>

              <DatePicker
                label="Next date"
                value={recurringForm.next_date}
                onChange={(value) =>
                  setRecurringForm({ ...recurringForm, next_date: value })
                }
              />
            </div>

            <Field label="Description">
              <input
                required
                value={recurringForm.description}
                onChange={(e) =>
                  setRecurringForm({
                    ...recurringForm,
                    description: e.target.value,
                  })
                }
                placeholder="Monthly rent..."
              />
            </Field>

            <ModalActions
              onCancel={() => {
                setShowRecurringForm(false);
                resetRecurringForm();
              }}
              submit={
                editingRecurring
                  ? "Save changes"
                  : "Add recurring"
              }
            />
          </form>
        </Modal>
      )}

      {toast && (
        <div
          className={`toast ${toast.type}`}
        >
          <span>
            {toast.type === "success"
              ? "✓"
              : "!"}
          </span>

          {toast.message}
        </div>
      )}
    </div>
  );
}

function DashboardPage({
  dashboard,
  summary,
  transactions,
  budgets,
  financialYear,
  setFinancialYear,
  financialYears,
  onTransactions,
}) {
  const fyTransactions = transactions.filter((transaction) =>
    isDateInFinancialYear(transaction.date, financialYear)
  );

  const income = fyTransactions
    .filter((t) => String(t.type).toLowerCase() === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const expenses = fyTransactions
    .filter((t) => String(t.type).toLowerCase() === "expense")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const balance = income - expenses;
  const savingsRate = income > 0 ? (balance / income) * 100 : 0;

  const monthlyData = financialMonthNames.map((month, index) => {
    let monthIncome = 0;
    let monthExpenses = 0;

    fyTransactions.forEach((transaction) => {
      if (getFinancialMonthIndex(transaction.date, financialYear) !== index) return;
      const amount = Number(transaction.amount || 0);
      if (String(transaction.type).toLowerCase() === "income") monthIncome += amount;
      if (String(transaction.type).toLowerCase() === "expense") monthExpenses += amount;
    });

    return { month: month.slice(0, 3), income: monthIncome, expenses: monthExpenses };
  });

  const spendingCategories = Object.entries(
    fyTransactions
      .filter((t) => String(t.type).toLowerCase() === "expense")
      .reduce((map, transaction) => {
        const category = transaction.category || "Other";
        map[category] = (map[category] || 0) + Number(transaction.amount || 0);
        return map;
      }, {})
  )
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const totalCategorySpend = spendingCategories.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  return (
    <div className="page">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">FINANCIAL OVERVIEW</p>
          <h2>Your money at a glance</h2>
          <p className="muted">A clear view of your income, expenses and financial progress.</p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
          <span style={{ color: "#8a92a1", fontSize: 9, fontWeight: 800, letterSpacing: "0.7px", textTransform: "uppercase" }}>
            Financial Year
          </span>
          <select
            value={financialYear}
            onChange={(e) => setFinancialYear(Number(e.target.value))}
            style={{ height: 38, minWidth: 125, padding: "0 10px", border: "1px solid #e0e4ea", borderRadius: 9, background: "#fff", color: "#343a4a", fontSize: 10, fontWeight: 700, outline: "none" }}
          >
            {financialYears.map((year) => (
              <option key={year} value={year}>{getFinancialYearLabel(year)}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="metric-grid">
        <MetricCard label="Total balance" value={money(balance)} icon="₹" tone="purple" />
        <MetricCard label="Total income" value={money(income)} icon="↗" tone="green" />
        <MetricCard label="Total expenses" value={money(expenses)} icon="↘" tone="red" />
        <MetricCard label="Savings rate" value={`${Math.max(savingsRate, 0).toFixed(0)}%`} icon="%" tone="blue" />
      </div>

      <section className="card dashboard-chart-card">
        <CardHeader title="Income vs Expenses" subtitle={`${getFinancialYearLabel(financialYear)} · April to March`} />
        {monthlyData.some((item) => item.income || item.expenses) ? (
          <div className="recharts-container">
            <ResponsiveContainer width="100%" height={340}>
              <BarChart data={monthlyData} margin={{ top: 15, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e9ebf0" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#747d8c", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#747d8c", fontSize: 11 }} />
                <Tooltip contentStyle={{ border: "1px solid #e3e6eb", borderRadius: "10px", boxShadow: "0 10px 30px rgba(20,25,35,0.08)" }} />
                <Bar dataKey="income" name="Income" fill="#20a36a" radius={[6, 6, 0, 0]} barSize={22} />
                <Bar dataKey="expenses" name="Expenses" fill="#e15b60" radius={[6, 6, 0, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : <EmptyState text="No activity available for this financial year." />}
      </section>

      <div className="dashboard-grid">
        <section className="card dashboard-spending-card">
          <CardHeader title="Spending by category" subtitle={`${getFinancialYearLabel(financialYear)} · Share of total expenses`} />
          {spendingCategories.length === 0 ? (
            <EmptyState text="No spending data available for this financial year." />
          ) : (
            <div className="dashboard-donut-layout">
              <div className="dashboard-donut">
                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie
                      data={spendingCategories}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={70}
                      outerRadius={105}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {spendingCategories.map((item, index) => (
                        <Cell key={item.category} fill={["#6257d9", "#20a36a", "#e15b60", "#3976c7", "#d98b36", "#8b5fbf", "#4b8f8c", "#c65d8a", "#7b8494"][index % 9]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => money(value)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="dashboard-donut-center">
                  <strong>{money(totalCategorySpend)}</strong>
                  <span>Total expenses</span>
                </div>
              </div>

              <div className="dashboard-category-legend">
                {spendingCategories.slice(0, 7).map((item, index) => (
                  <div className="dashboard-category-item" key={item.category}>
                    <div>
                      <i style={{ background: ["#6257d9", "#20a36a", "#e15b60", "#3976c7", "#d98b36", "#8b5fbf", "#4b8f8c", "#c65d8a", "#7b8494"][index % 9] }} />
                      <span>{item.category}</span>
                    </div>
                    <strong>{money(item.amount)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="card">
          <CardHeader title="Recent transactions" subtitle={`Latest activity · ${getFinancialYearLabel(financialYear)}`} action={<button className="text-button" onClick={onTransactions}>View all →</button>} />
          {fyTransactions.length === 0 ? <EmptyState text="No transactions in this financial year." /> : (
            <div className="mini-transactions">
              {fyTransactions.slice(0, 6).map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} />)}
            </div>
          )}
        </section>
      </div>

      <section className="card budget-overview">
        <CardHeader title="Budget overview" subtitle={`${getFinancialYearLabel(financialYear)} · Your monthly spending limits`} />
        <GroupedBudgetOverview budgets={budgets} transactions={transactions} financialYear={financialYear} compact />
      </section>
    </div>
  );
}

function TransactionsPage({
  transactions,
  search,
  setSearch,
  filter,
  setFilter,
  category,
  setCategory,
  categories,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  onAdd,
  onEdit,
  onDelete,
  onImport,
}) {
  return (
    <div className="page">
      <PageHeading
        eyebrow="MONEY MOVEMENT"
        title="Transactions"
        subtitle="Manage every income and expense in one place."
        action={
          <div className="page-actions">
            <button className="secondary-button" type="button" onClick={onImport}>Import CSV</button>
            <button className="primary-button" type="button" onClick={onAdd}>+ Add transaction</button>
          </div>
        }
      />

      <section className="card">
        <div className="transaction-filter-bar">
          <div className="search-box transaction-search">
            <span>⌕</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search transactions..."
              aria-label="Search transactions"
            />
          </div>

          <label className="filter-field">
            <span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="all">All categories</option>
              {categories.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span>Type</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </label>

          <DatePicker label="From" value={fromDate} onChange={setFromDate} />
          <DatePicker label="To" value={toDate} onChange={setToDate} />

          {(search || fromDate || toDate || category !== "all" || filter !== "all") && (
            <button
              type="button"
              className="clear-filter"
              onClick={() => {
                setSearch("");
                setFilter("all");
                setCategory("all");
                setFromDate("");
                setToDate("");
              }}
            >
              Clear
            </button>
          )}
        </div>

        {transactions.length === 0 ? <EmptyState text="No transactions match your filters." /> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Transaction</th><th>Category</th><th>Date</th><th>Type</th><th>Amount</th><th></th></tr></thead>
              <tbody>
                {transactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td><div className="transaction-main"><div className="transaction-icon">{transaction.type === "income" ? "↗" : "↘"}</div><div><strong>{transaction.description || "Transaction"}</strong><span>#{transaction.id}</span></div></div></td>
                    <td><span className="category-pill">{transaction.category}</span></td>
                    <td>{formatDate(transaction.date)}</td>
                    <td><span className={`status ${transaction.type === "income" ? "income" : "expense"}`}>{transaction.type}</span></td>
                    <td><strong className={transaction.type === "income" ? "amount income-text" : "amount expense-text"}>{transaction.type === "income" ? "+" : "-"}{money(transaction.amount)}</strong></td>
                    <td><div className="row-actions"><button onClick={() => onEdit(transaction)}>Edit</button><button className="danger-text" onClick={() => onDelete(transaction.id)}>Delete</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function BudgetsPage({ budgets, transactions, financialYear, onAdd, onEdit, onDelete }) {
  return (
    <div className="page">
      <PageHeading eyebrow="SPENDING CONTROL" title="Budgets" subtitle="Set limits and stay in control of your spending." action={<button className="primary-button" onClick={onAdd}>+ Create budget</button>} />
      {budgets.length === 0 ? <section className="card"><EmptyState text="Create your first budget to start tracking spending." /></section> : <GroupedBudgetOverview budgets={budgets} transactions={transactions} financialYear={financialYear} onEdit={onEdit} onDelete={onDelete} />}
    </div>
  );
}

function GroupedBudgetOverview({ budgets, transactions, financialYear, compact = false, onEdit, onDelete }) {
  const filtered = budgets.filter((budget) => {
    if (financialYear === undefined) return true;
    const month = Number(budget.month);
    const year = Number(budget.year);
    return (month >= 4 ? year : year - 1) === Number(financialYear);
  });

  const groups = {};
  filtered.forEach((budget) => {
    const key = `${budget.year}-${budget.month}`;
    if (!groups[key]) groups[key] = { year: Number(budget.year), month: Number(budget.month), budgets: [] };
    groups[key].budgets.push(budget);
  });

  const sortedGroups = Object.values(groups).sort((a, b) => new Date(b.year, b.month - 1) - new Date(a.year, a.month - 1));

  if (sortedGroups.length === 0) return <EmptyState text={financialYear === undefined ? "No budgets created yet." : "No budgets for this financial year."} />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: compact ? "0 20px 20px" : 0 }}>
      {sortedGroups.map((group) => {
        const totalBudget = group.budgets.reduce((sum, b) => sum + Number(b.amount || 0), 0);
        const totalSpent = group.budgets.reduce((sum, b) => sum + getBudgetSpent(b, transactions), 0);
        const remaining = totalBudget - totalSpent;

        return (
          <div className="card" key={`${group.year}-${group.month}`} style={{ padding: 0, overflow: "hidden" }}>
            <div style={{ padding: "16px 18px", borderBottom: "1px solid #edf0f3", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 18 }}>
              <div><span className="category-pill">{new Date(group.year, group.month - 1).toLocaleString("en-IN", { month: "long" })}</span><h3 style={{ margin: "7px 0 0", color: "#2d3340", fontSize: 16 }}>{group.year}</h3></div>
              <div style={{ display: "flex", gap: 22, fontSize: 10 }}>
                <div><span style={{ display: "block", color: "#8a92a1", fontSize: 8 }}>BUDGET</span><strong>{money(totalBudget)}</strong></div>
                <div><span style={{ display: "block", color: "#8a92a1", fontSize: 8 }}>SPENT</span><strong>{money(totalSpent)}</strong></div>
                <div><span style={{ display: "block", color: "#8a92a1", fontSize: 8 }}>REMAINING</span><strong className={remaining < 0 ? "expense-text" : "income-text"}>{money(remaining)}</strong></div>
              </div>
            </div>

            <div style={{ padding: "2px 18px" }}>
              {group.budgets.map((budget) => (
                <div key={budget.id} style={{ padding: "14px 0", borderBottom: "1px solid #f0f1f4" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span className="category-pill">{budget.category}</span>
                    {onEdit && (
                      <div className="budget-actions">
                        <button type="button" onClick={() => onEdit(budget)}>Edit</button>
                        {onDelete && (
                          <button type="button" className="danger-text" onClick={() => onDelete(budget.id)}>Delete</button>
                        )}
                      </div>
                    )}
                  </div>
                  <BudgetProgress budget={budget} transactions={transactions} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RecurringPage({
  recurring,
  onAdd,
  onEdit,
  onDelete,
  onGenerate,
}) {
  return (
    <div className="page">
      <PageHeading
        eyebrow="AUTOMATION"
        title="Recurring transactions"
        subtitle="Keep regular income and expenses organized."
        action={
          <button
            className="primary-button"
            onClick={onAdd}
          >
            + Add recurring
          </button>
        }
      />

      <section className="card">
        {recurring.length === 0 ? (
          <EmptyState text="No recurring transactions configured." />
        ) : (
          <div className="recurring-grid">
            {recurring.map((item) => (
              <div
                className="recurring-card"
                key={item.id}
              >
                <div className="recurring-icon">
                  ↻
                </div>

                <div className="recurring-content">
                  <div className="recurring-top">
                    <div>
                      <span className="category-pill">
                        {item.category}
                      </span>

                      <h3>
                        {item.description}
                      </h3>
                    </div>

                    <strong
                      className={
                        item.type ===
                        "income"
                          ? "income-text"
                          : "expense-text"
                      }
                    >
                      {money(item.amount)}
                    </strong>
                  </div>

                  <div className="recurring-meta">
                    <span>
                      <b>Frequency</b>
                      {item.frequency}
                    </span>

                    <span>
                      <b>Next date</b>
                      {formatDate(
                        item.next_date
                      )}
                    </span>
                  </div>

                  <div className="recurring-actions">
                    <button
                      onClick={() =>
                        onGenerate(
                          item.id
                        )
                      }
                    >
                      Generate now
                    </button>

                    <button
                      onClick={() =>
                        onEdit(item)
                      }
                    >
                      Edit
                    </button>

                    <button
                      className="danger-text"
                      onClick={() =>
                        onDelete(item.id)
                      }
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ReportsPage({ transactions, budgets, financialYear, setFinancialYear, financialYears }) {
  const fyTransactions = (Array.isArray(transactions) ? transactions : []).filter((transaction) =>
    transaction?.date && isDateInFinancialYear(transaction.date, financialYear)
  );

  const income = fyTransactions
    .filter((t) => String(t.type).toLowerCase() === "income")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const expenses = fyTransactions
    .filter((t) => String(t.type).toLowerCase() === "expense")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const balance = income - expenses;
  const savingsRate = income > 0 ? (balance / income) * 100 : 0;

  const monthlyData = financialMonthNames.map((month, index) => {
    const rows = fyTransactions.filter((transaction) =>
      getFinancialMonthIndex(transaction.date, financialYear) === index
    );
    const monthIncome = rows.filter((t) => String(t.type).toLowerCase() === "income")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const monthExpenses = rows.filter((t) => String(t.type).toLowerCase() === "expense")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    return { month, income: monthIncome, expenses: monthExpenses, savings: monthIncome - monthExpenses, count: rows.length };
  });

  const categories = Object.entries(
    fyTransactions.filter((t) => String(t.type).toLowerCase() === "expense").reduce((map, t) => {
      const category = t.category || "Other";
      map[category] = (map[category] || 0) + Number(t.amount || 0);
      return map;
    }, {})
  ).map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  const budgetRows = budgets
    .filter((budget) => isDateInFinancialYear(`${budget.year}-${String(budget.month).padStart(2, "0")}-01`, financialYear))
    .map((budget) => {
      const spent = fyTransactions
        .filter((t) =>
          String(t.type).toLowerCase() === "expense" &&
          String(t.category).toLowerCase() === String(budget.category).toLowerCase() &&
          new Date(t.date).getMonth() + 1 === Number(budget.month) &&
          new Date(t.date).getFullYear() === Number(budget.year)
        )
        .reduce((sum, t) => sum + Number(t.amount || 0), 0);
      const limit = Number(budget.amount || 0);
      return { ...budget, spent, remaining: limit - spent, usage: limit > 0 ? (spent / limit) * 100 : 0 };
    });

  return (
    <div className="page reports-page">
      <div className="reports-header">
        <div>
          <p className="eyebrow">DETAILED ANALYSIS</p>
          <h2>Reports</h2>
          <p className="muted">A financial statement for understanding trends, categories and budget performance.</p>
        </div>
        <div className="fy-selector">
          <span>Financial Year</span>
          <select value={financialYear} onChange={(e) => setFinancialYear(Number(e.target.value))}>
            {financialYears.map((year) => <option key={year} value={year}>{getFinancialYearLabel(year)}</option>)}
          </select>
        </div>
      </div>

      <section className="report-statement-summary">
        <div className="report-statement-title">
          <div><span className="section-kicker">Annual statement</span><h3>{getFinancialYearLabel(financialYear)}</h3></div>
          <span className="report-summary-note">Based on recorded transactions</span>
        </div>
        <div className="report-statement-grid">
          <div><span>Income</span><strong className="income-text">{money(income)}</strong></div>
          <div><span>Expenses</span><strong className="expense-text">{money(expenses)}</strong></div>
          <div><span>Net savings</span><strong>{money(balance)}</strong></div>
          <div><span>Savings rate</span><strong>{Math.max(savingsRate, 0).toFixed(1)}%</strong></div>
        </div>
      </section>

      <div className="reports-insight-strip">
        <div><span>Transactions</span><strong>{fyTransactions.length}</strong><small>recorded this year</small></div>
        <div><span>Top category</span><strong>{categories[0]?.category || "—"}</strong><small>{categories[0] ? money(categories[0].amount) : "No expenses"}</small></div>
        <div><span>Average monthly expense</span><strong>{money(expenses / 12)}</strong><small>April–March average</small></div>
        <div><span>Highest expense month</span><strong>{monthlyData.reduce((best, row) => row.expenses > best.expenses ? row : best, monthlyData[0]).month}</strong><small>{money(monthlyData.reduce((best, row) => row.expenses > best.expenses ? row : best, monthlyData[0]).expenses)}</small></div>
      </div>

      <section className="card report-section-card">
        <div className="report-section-title">
          <div><span className="section-kicker">Cash flow</span><h3>Monthly financial statement</h3><p>Income, expenses and savings across the financial year.</p></div>
        </div>
        <div className="report-table-wrap">
          <table className="report-table">
            <thead><tr><th>Month</th><th>Income</th><th>Expenses</th><th>Net savings</th><th>Transactions</th></tr></thead>
            <tbody>
              {monthlyData.map((row) => (
                <tr key={row.month}>
                  <td><strong>{row.month}</strong></td>
                  <td className="income-text">{money(row.income)}</td>
                  <td className="expense-text">{money(row.expenses)}</td>
                  <td>{money(row.savings)}</td>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="reports-deep-dive-heading">
        <div><span className="section-kicker">Spending intelligence</span><h3>Category analysis</h3></div>
        <span>{categories.length} expense categories</span>
      </div>

      <section className="card report-section-card">
        <div className="report-category-list">
          {categories.length === 0 ? <EmptyState text="No expense data for this financial year." /> : categories.map((item) => {
            const share = expenses > 0 ? (item.amount / expenses) * 100 : 0;
            return (
              <div className="report-category-analysis" key={item.category}>
                <div className="report-category-head"><strong>{item.category}</strong><span>{money(item.amount)} · {share.toFixed(1)}%</span></div>
                <div className="report-rate"><div className="report-rate-track"><div className="report-rate-fill" style={{ width: `${Math.min(share, 100)}%` }} /></div><span>{share.toFixed(0)}%</span></div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="reports-deep-dive-heading">
        <div><span className="section-kicker">Budget control</span><h3>Budget vs actual</h3></div>
        <span>Only budgets in the selected financial year</span>
      </div>

      <section className="card report-section-card">
        <div className="report-table-wrap">
          {budgetRows.length === 0 ? <EmptyState text="No budgets for this financial year." /> : (
            <table className="report-table">
              <thead><tr><th>Month</th><th>Category</th><th>Budget</th><th>Spent</th><th>Remaining</th><th>Usage</th></tr></thead>
              <tbody>
                {budgetRows.map((row) => (
                  <tr key={row.id}>
                    <td>{new Date(row.year, Number(row.month) - 1).toLocaleString("en-IN", { month: "short" })}</td>
                    <td><strong>{row.category}</strong></td>
                    <td>{money(row.amount)}</td>
                    <td className="expense-text">{money(row.spent)}</td>
                    <td className={row.remaining < 0 ? "expense-text" : "income-text"}>{money(row.remaining)}</td>
                    <td><div className="report-rate"><div className="report-rate-track"><div className="report-rate-fill" style={{ width: `${Math.min(Math.max(row.usage, 0), 100)}%` }} /></div><span>{row.usage.toFixed(0)}%</span></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

function getBudgetSpent(budget, transactions) {
  return transactions.filter((transaction) => {
    const transactionDate = new Date(transaction.date);
    return transaction.category === budget.category &&
      String(transaction.type).toLowerCase() === "expense" &&
      transactionDate.getMonth() + 1 === Number(budget.month) &&
      transactionDate.getFullYear() === Number(budget.year);
  }).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
}

function BudgetProgress({
  budget,
  transactions,
}) {
  const spent = transactions
    .filter((transaction) => {
      const transactionDate =
        new Date(transaction.date);

      const transactionMonth =
        transactionDate.getMonth() + 1;

      const transactionYear =
        transactionDate.getFullYear();

      return (
        transaction.category ===
          budget.category &&
        String(
          transaction.type
        ).toLowerCase() ===
          "expense" &&
        transactionMonth ===
          Number(budget.month) &&
        transactionYear ===
          Number(budget.year)
      );
    })
    .reduce(
      (sum, transaction) =>
        sum +
        Number(
          transaction.amount || 0
        ),
      0
    );

  const limit = Number(
    budget.amount || 0
  );

  const percentage = limit
    ? (spent / limit) * 100
    : 0;

  let tone = "normal";

  if (percentage >= 90) {
    tone = "danger";
  } else if (percentage >= 70) {
    tone = "warning";
  }

  return (
    <div className="budget-progress">
      <div className="progress-header">
        <span>
          {money(spent)} spent
        </span>

        <strong>
          {money(limit)}
        </strong>
      </div>

      <div className="progress-track" aria-label={`${percentage.toFixed(0)}% of budget used`}>
        <div
          className={`progress-fill ${tone}`}
          style={{
            width: `${Math.min(Math.max(percentage, 0), 100)}%`,
            minWidth: percentage > 0 ? "3px" : "0",
          }}
        />
      </div>

      <div className="progress-footer">
        <span>
          {percentage.toFixed(0)}% used
        </span>

        <span>
          {percentage > 100
            ? `${money(
                spent - limit
              )} over`
            : `${money(
                limit - spent
              )} remaining`}
        </span>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon,
  tone,
}) {
  return (
    <div className="metric-card">
      <div
        className={`metric-icon ${tone}`}
      >
        {icon}
      </div>

      <div>
        <span className="metric-label">
          {label}
        </span>

        <h3>{value}</h3>
      </div>
    </div>
  );
}

function ReportMetric({
  label,
  value,
  change,
  tone,
}) {
  return (
    <div
      className={`report-metric ${tone}`}
    >
      <span>{label}</span>

      <strong>{value}</strong>

      <small>{change}</small>
    </div>
  );
}

function TransactionRow({
  transaction,
}) {
  return (
    <div className="mini-row">
      <div className="transaction-main">
        <div className="transaction-icon">
          {transaction.type ===
          "income"
            ? "↗"
            : "↘"}
        </div>

        <div>
          <strong>
            {transaction.description ||
              "Transaction"}
          </strong>

          <span>
            {transaction.category}
          </span>
        </div>
      </div>

      <strong
        className={
          transaction.type ===
          "income"
            ? "income-text"
            : "expense-text"
        }
      >
        {transaction.type ===
        "income"
          ? "+"
          : "-"}

        {money(transaction.amount)}
      </strong>
    </div>
  );
}

function PageHeading({
  eyebrow,
  title,
  subtitle,
  action,
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">
          {eyebrow}
        </p>

        <h2>{title}</h2>

        <p className="muted">
          {subtitle}
        </p>
      </div>

      {action}
    </div>
  );
}

function CardHeader({
  title,
  subtitle,
  action,
}) {
  return (
    <div className="card-header">
      <div>
        <h2>{title}</h2>

        <p>{subtitle}</p>
      </div>

      {action}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        ◌
      </div>

      <strong>{text}</strong>

      <span>
        Data will appear here once you
        add some activity.
      </span>
    </div>
  );
}

function DatePicker({ label, value, onChange }) {
  const inputRef = useRef(null);

  const openCalendar = (event) => {
    event.preventDefault();
    const input = inputRef.current;
    if (!input) return;

    if (typeof input.showPicker === "function") {
      input.showPicker();
    } else {
      input.focus();
      input.click();
    }
  };

  return (
    <label className="date-picker-field">
      <span>{label}</span>
      <div className="date-picker-control">
        <input
          ref={inputRef}
          type="date"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          required={false}
        />
        <button type="button" onClick={openCalendar} aria-label={`Choose ${label}`}>
          📅
        </button>
      </div>
    </label>
  );
}

function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>

      {children}
    </label>
  );
}

function Modal({
  title,
  subtitle,
  children,
  onClose,
}) {
  return (
    <div
      className="modal-backdrop"
      onMouseDown={onClose}
    >
      <div
        className="modal"
        onMouseDown={(e) =>
          e.stopPropagation()
        }
      >
        <div className="modal-header">
          <div>
            <h2>{title}</h2>

            <p>{subtitle}</p>
          </div>

          <button
            className="modal-close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}

function ModalActions({
  onCancel,
  submit,
}) {
  return (
    <div className="modal-actions">
      <button
        type="button"
        className="secondary-button"
        onClick={onCancel}
      >
        Cancel
      </button>

      <button
        type="submit"
        className="primary-button"
      >
        {submit}
      </button>
    </div>
  );
}

export default App;