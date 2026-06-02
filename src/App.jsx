import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownAZ,
  CalendarDays,
  Download,
  HelpCircle,
  Menu,
  Import,
  Moon,
  Pencil,
  Plus,
  Search,
  Settings,
  Sun,
  Terminal,
  Trash2
} from "lucide-react";
import "./styles.css";

const EMPTY_ENTRY = {
  amount: "",
  item: "",
  date: new Date().toISOString().slice(0, 10),
  category: "",
  comment: ""
};

const fallbackApi = {
  loadData: async () => {
    const saved = localStorage.getItem("cmdl-accounting-data");
    if (saved) return JSON.parse(saved);
    const now = new Date().toISOString();
    return {
      version: 1,
      activeAccountId: "cash",
      settings: { darkMode: false, sidebarCollapsed: false },
      accounts: [{ id: "cash", name: "Cash", startingBalance: 0, createdAt: now, entries: [] }]
    };
  },
  saveData: async (data) => {
    localStorage.setItem("cmdl-accounting-data", JSON.stringify(data));
    return data;
  },
  exportData: async (payload) => {
    const blob = new Blob([JSON.stringify(payload.json, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cmdl-accounting-export.json";
    link.click();
    URL.revokeObjectURL(url);
    return { canceled: false, filePath: "browser download" };
  },
  importData: async () => ({ canceled: true })
};

const api = window.cmdlApi ?? fallbackApi;

const VIEW_OPTIONS = ["all", "year", "month", "week", "day"];
const SORT_FIELDS = ["date", "amount", "item", "category"];

function uid(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function money(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  }).format(value || 0);
}

function normalizeDate(input) {
  if (!input) return new Date().toISOString().slice(0, 10);
  if (String(input).toLowerCase() === "today") return new Date().toISOString().slice(0, 10);
  if (String(input).toLowerCase() === "yesterday") {
    const date = new Date();
    date.setDate(date.getDate() - 1);
    return date.toISOString().slice(0, 10);
  }
  if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(input)) {
    const [year, month, day] = input.split("-");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  if (/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(input)) {
    const [month, day, year] = input.split("/");
    const resolvedYear = year ? (year.length === 2 ? `20${year}` : year) : new Date().getFullYear();
    return `${resolvedYear}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString().slice(0, 10) : parsed.toISOString().slice(0, 10);
}

function beginningOfWeek(date) {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = copy.getDate() - day + (day === 0 ? -6 : 1);
  copy.setDate(diff);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function inView(dateText, view) {
  if (view === "all") return true;
  const date = new Date(`${dateText}T00:00:00`);
  const now = new Date();
  if (view === "year") return date.getFullYear() === now.getFullYear();
  if (view === "month") return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  if (view === "day") return date.toDateString() === now.toDateString();
  if (view === "week") {
    return beginningOfWeek(date).toDateString() === beginningOfWeek(now).toDateString();
  }
  return true;
}

function tokenize(input) {
  const tokens = [];
  input.replace(/"([^"]*)"|'([^']*)'|(\S+)/g, (_match, doubleQuoted, singleQuoted, bare) => {
    tokens.push(doubleQuoted ?? singleQuoted ?? bare);
    return "";
  });
  return tokens;
}

function parseKeyValues(tokens) {
  const keyValues = {};
  const rest = [];
  for (const token of tokens) {
    const match = token.match(/^([a-z]+)=(.*)$/i);
    if (match) keyValues[match[1].toLowerCase()] = match[2];
    else rest.push(token);
  }
  return { keyValues, rest };
}

function looksLikeDate(token) {
  return /^(today|yesterday|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?)$/i.test(token);
}

function toCsv(accounts) {
  const rows = [["account", "id", "amount", "item", "date", "category", "comment"]];
  for (const account of accounts) {
    for (const entry of account.entries) {
      rows.push([account.name, entry.id, entry.amount, entry.item, entry.date, entry.category, entry.comment]);
    }
  }
  return rows
    .map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\n");
}

function parseCsv(raw) {
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((header) => header.replaceAll('"', "").trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = line.match(/("([^"]|"")*"|[^,]+)/g)?.map((cell) => cell.replace(/^"|"$/g, "").replaceAll('""', '"')) ?? [];
    return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ""]));
  });
}

function commandHelp() {
  return [
    "add -45 coffee 6/2 food",
    "spent 500 \"rtx 5070\" 6/1 aux",
    "income 1200 paycheck 6/1 work",
    "remove last  |  remove <entry-id>",
    "update <entry-id> amount=-30 item=\"new name\" cat=food date=2026-06-02 comment=\"optional\"",
    "search coffee  |  sortby amount desc  |  sortby date | grep food"
  ];
}

export default function App() {
  const [data, setData] = useState(null);
  const [activeAccountId, setActiveAccountId] = useState("");
  const [view, setView] = useState("month");
  const [searchText, setSearchText] = useState("");
  const [sort, setSort] = useState({ field: "date", direction: "desc" });
  const [form, setForm] = useState(EMPTY_ENTRY);
  const [editingId, setEditingId] = useState(null);
  const [command, setCommand] = useState("");
  const [log, setLog] = useState([{ type: "system", text: "Type help to see examples. Try: spent 12 lunch today food" }]);
  const [accountName, setAccountName] = useState("");
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const commandRef = useRef(null);

  useEffect(() => {
    api.loadData().then((loaded) => {
      setData(loaded);
      setActiveAccountId(loaded.activeAccountId || loaded.accounts[0]?.id || "");
    });
  }, []);

  useEffect(() => {
    if (!data) return;
    api.saveData({ ...data, activeAccountId });
  }, [data, activeAccountId]);

  const activeAccount = useMemo(
    () => data?.accounts.find((account) => account.id === activeAccountId) ?? data?.accounts[0],
    [data, activeAccountId]
  );

  const entries = activeAccount?.entries ?? [];
  const settings = data?.settings ?? { darkMode: false, sidebarCollapsed: false };
  const balance = (activeAccount?.startingBalance ?? 0) + entries.reduce((total, entry) => total + Number(entry.amount), 0);
  const spentInView = entries
    .filter((entry) => inView(entry.date, view))
    .filter((entry) => Number(entry.amount) < 0)
    .reduce((total, entry) => total + Math.abs(Number(entry.amount)), 0);

  const visibleEntries = useMemo(() => {
    const query = searchText.toLowerCase().trim();
    return [...entries]
      .filter((entry) => inView(entry.date, view))
      .filter((entry) => {
        if (!query) return true;
        return [entry.item, entry.category, entry.comment, entry.date, entry.id].some((value) =>
          String(value ?? "").toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        const left = sort.field === "amount" ? Number(a.amount) : String(a[sort.field] ?? "").toLowerCase();
        const right = sort.field === "amount" ? Number(b.amount) : String(b[sort.field] ?? "").toLowerCase();
        const result = left > right ? 1 : left < right ? -1 : 0;
        return sort.direction === "asc" ? result : -result;
      });
  }, [entries, searchText, sort, view]);

  function updateAccount(mutator) {
    setData((current) => ({
      ...current,
      accounts: current.accounts.map((account) => (account.id === activeAccount.id ? mutator(account) : account))
    }));
  }

  function addLog(text, type = "system") {
    setLog((current) => [...current.slice(-40), { type, text }]);
  }

  function saveEntry(event) {
    event?.preventDefault();
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || !form.item.trim()) {
      addLog("Entry needs an amount and an item.", "error");
      return;
    }

    const cleanEntry = {
      id: editingId ?? uid("ent"),
      amount,
      item: form.item.trim(),
      date: normalizeDate(form.date),
      category: form.category.trim() || "uncategorized",
      comment: form.comment.trim(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    updateAccount((account) => ({
      ...account,
      entries: editingId
        ? account.entries.map((entry) => (entry.id === editingId ? { ...entry, ...cleanEntry, createdAt: entry.createdAt } : entry))
        : [cleanEntry, ...account.entries]
    }));
    addLog(`${editingId ? "Updated" : "Added"} ${cleanEntry.item} (${money(cleanEntry.amount)}).`);
    setForm(EMPTY_ENTRY);
    setEditingId(null);
    setEntryModalOpen(false);
  }

  function editEntry(entry) {
    setEditingId(entry.id);
    setForm({
      amount: entry.amount,
      item: entry.item,
      date: entry.date,
      category: entry.category,
      comment: entry.comment
    });
    setEntryModalOpen(true);
  }

  function openNewEntryModal() {
    setEditingId(null);
    setForm(EMPTY_ENTRY);
    setEntryModalOpen(true);
  }

  function closeEntryModal() {
    setEditingId(null);
    setForm(EMPTY_ENTRY);
    setEntryModalOpen(false);
  }

  function updateSettings(nextSettings) {
    setData((current) => ({
      ...current,
      settings: { ...(current.settings ?? {}), ...nextSettings }
    }));
  }

  function removeEntry(id) {
    const entry = entries.find((candidate) => candidate.id === id);
    if (!entry) return;
    updateAccount((account) => ({ ...account, entries: account.entries.filter((candidate) => candidate.id !== id) }));
    addLog(`Removed ${entry.item} (${entry.id}).`);
  }

  function createAccount() {
    const name = accountName.trim();
    if (!name) return;
    const account = {
      id: uid("acc"),
      name,
      startingBalance: 0,
      createdAt: new Date().toISOString(),
      entries: []
    };
    setData((current) => ({ ...current, accounts: [...current.accounts, account] }));
    setActiveAccountId(account.id);
    setAccountName("");
  }

  function deleteAccount(id) {
    if (!data || data.accounts.length <= 1) {
      addLog("Keep at least one account.", "error");
      return;
    }
    const remaining = data.accounts.filter((account) => account.id !== id);
    setData({ ...data, accounts: remaining });
    setActiveAccountId(remaining[0].id);
  }

  function parseAddCommand(action, args) {
    const { keyValues, rest } = parseKeyValues(args);
    let amount = Number(rest.shift());
    if (!Number.isFinite(amount)) throw new Error("Add command needs an amount first.");
    if (action === "spent" && amount > 0) amount *= -1;
    if (action === "income" && amount < 0) amount = Math.abs(amount);

    const dateIndex = rest.findIndex(looksLikeDate);
    const date = normalizeDate(keyValues.date || keyValues.time || (dateIndex >= 0 ? rest.splice(dateIndex, 1)[0] : undefined));
    const category = keyValues.category || keyValues.cat || (rest.length > 1 ? rest.pop() : "uncategorized");
    const item = keyValues.item || rest.join(" ");
    if (!item.trim()) throw new Error("Add command needs an item.");

    return {
      id: uid("ent"),
      amount,
      item: item.trim(),
      date,
      category: category || "uncategorized",
      comment: keyValues.comment || keyValues.note || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  function runCommand(input) {
    const trimmed = input.trim();
    if (!trimmed) return;
    addLog(`> ${trimmed}`, "input");
    setCommand("");

    try {
      const [beforePipe, ...pipeParts] = trimmed.split("|").map((part) => part.trim());
      const grep = pipeParts.find((part) => part.toLowerCase().startsWith("grep "))?.slice(5).trim().toLowerCase();
      const tokens = tokenize(beforePipe);
      const action = tokens.shift()?.toLowerCase();
      const args = tokens;

      if (!action || action === "help") {
        commandHelp().forEach((line) => addLog(line));
        return;
      }

      if (["add", "spent", "income"].includes(action)) {
        const entry = parseAddCommand(action, args);
        updateAccount((account) => ({ ...account, entries: [entry, ...account.entries] }));
        addLog(`Added ${entry.item} (${money(entry.amount)}) to ${activeAccount.name}.`);
        return;
      }

      if (action === "remove" || action === "delete" || action === "rm") {
        const target = args[0] === "last" ? entries[0]?.id : args[0];
        if (!target) throw new Error("Remove needs an entry id or last.");
        removeEntry(target);
        return;
      }

      if (action === "update") {
        const id = args.shift();
        const entry = entries.find((candidate) => candidate.id === id);
        if (!entry) throw new Error("Could not find that entry id.");
        const { keyValues } = parseKeyValues(args);
        const next = {
          ...entry,
          amount: keyValues.amount ? Number(keyValues.amount) : entry.amount,
          item: keyValues.item ?? entry.item,
          date: normalizeDate(keyValues.date || keyValues.time || entry.date),
          category: keyValues.category ?? keyValues.cat ?? entry.category,
          comment: keyValues.comment ?? keyValues.note ?? entry.comment,
          updatedAt: new Date().toISOString()
        };
        updateAccount((account) => ({ ...account, entries: account.entries.map((candidate) => (candidate.id === id ? next : candidate)) }));
        addLog(`Updated ${next.item} (${id}).`);
        return;
      }

      if (action === "search") {
        const query = args.join(" ");
        setSearchText(query);
        addLog(`Searching for "${query}".`);
        return;
      }

      if (action === "sortby") {
        const field = args[0]?.toLowerCase() || "date";
        const direction = args[1]?.toLowerCase() === "asc" ? "asc" : "desc";
        if (!SORT_FIELDS.includes(field)) throw new Error(`Sort field must be one of: ${SORT_FIELDS.join(", ")}.`);
        setSort({ field, direction });
        if (grep) setSearchText(grep);
        addLog(`Sorted by ${field} ${direction}${grep ? ` and filtered by "${grep}"` : ""}.`);
        return;
      }

      if (action === "clear") {
        setSearchText("");
        setView("all");
        addLog("Cleared filters.");
        return;
      }

      throw new Error(`Unknown command "${action}". Type help.`);
    } catch (error) {
      addLog(error.message, "error");
    }
  }

  async function exportData() {
    const result = await api.exportData({ json: data, csv: toCsv(data.accounts) });
    if (!result.canceled) addLog(`Exported to ${result.filePath}.`);
  }

  async function importData() {
    const result = await api.importData();
    if (result.canceled) return;
    if (result.filePath.endsWith(".json")) {
      const parsed = JSON.parse(result.raw);
      setData(parsed);
      setActiveAccountId(parsed.activeAccountId || parsed.accounts[0]?.id || "");
      addLog(`Imported JSON from ${result.filePath}.`);
      return;
    }

    const rows = parseCsv(result.raw);
    const account = {
      id: uid("acc"),
      name: result.filePath.split("/").pop().replace(/\.[^.]+$/, ""),
      startingBalance: 0,
      createdAt: new Date().toISOString(),
      entries: rows.map((row) => ({
        id: row.id || uid("ent"),
        amount: Number(row.amount),
        item: row.item || "Imported entry",
        date: normalizeDate(row.date),
        category: row.category || "uncategorized",
        comment: row.comment || "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }))
    };
    setData((current) => ({ ...current, accounts: [...current.accounts, account], activeAccountId: account.id }));
    setActiveAccountId(account.id);
    addLog(`Imported CSV as ${account.name}.`);
  }

  if (!data || !activeAccount) {
    return <div className="loading">Opening the ledger...</div>;
  }

  return (
    <main className={`app-shell ${settings.darkMode ? "dark" : ""} ${settings.sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="app-icon-mini" aria-hidden="true">CA</div>
          <div className="sidebar-label">
            <h1>CMDL Accounting</h1>
            <p>Personal ledger</p>
          </div>
          <button
            className="sidebar-toggle"
            title={settings.sidebarCollapsed ? "Expand accounts menu" : "Collapse accounts menu"}
            onClick={() => updateSettings({ sidebarCollapsed: !settings.sidebarCollapsed })}
          >
            <Menu size={18} />
          </button>
        </div>

        <section className="accounts">
          <div className="section-title sidebar-label">Accounts</div>
          <div className="account-list">
            {data.accounts.map((account) => (
              <button
                className={account.id === activeAccount.id ? "account active" : "account"}
                key={account.id}
                onClick={() => setActiveAccountId(account.id)}
                title={account.name}
              >
                <span>{account.name}</span>
                <strong>{money(account.startingBalance + account.entries.reduce((sum, entry) => sum + Number(entry.amount), 0))}</strong>
              </button>
            ))}
          </div>
          <div className="new-account">
            <input value={accountName} onChange={(event) => setAccountName(event.target.value)} placeholder="New account" />
            <button title="Add account" onClick={createAccount}>
              <Plus size={17} />
            </button>
          </div>
          <button className="danger ghost" onClick={() => deleteAccount(activeAccount.id)}>
            <Trash2 size={16} /> Delete selected
          </button>
        </section>

        <button className="settings-button" onClick={() => setSettingsOpen(true)} title="Settings">
          <Settings size={17} />
          <span className="sidebar-label">Settings</span>
        </button>

        <section className="import-export">
          <button onClick={importData}>
            <Import size={16} /> Import
          </button>
          <button onClick={exportData}>
            <Download size={16} /> Export
          </button>
        </section>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Active account</p>
            <h2>{activeAccount.name}</h2>
          </div>
          <div className="summary-strip">
            <div>
              <span>Balance</span>
              <strong className={balance < 0 ? "negative" : "positive"}>{money(balance)}</strong>
            </div>
            <div>
              <span>Spent this {view}</span>
              <strong>{money(spentInView)}</strong>
            </div>
            <div>
              <span>Entries</span>
              <strong>{entries.length}</strong>
            </div>
          </div>
        </header>

        <div className="content-grid">
          <section className="ledger-panel">
            <div className="toolbar">
              <button className="primary-action" onClick={openNewEntryModal}>
                <Plus size={17} /> Add entry
              </button>
              <div className="segmented">
                {VIEW_OPTIONS.map((option) => (
                  <button className={view === option ? "selected" : ""} key={option} onClick={() => setView(option)}>
                    {option}
                  </button>
                ))}
              </div>
              <label className="search-box">
                <Search size={16} />
                <input value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Search entries" />
              </label>
              <button
                className="icon-button"
                title="Toggle sort direction"
                onClick={() => setSort((current) => ({ ...current, direction: current.direction === "asc" ? "desc" : "asc" }))}
              >
                <ArrowDownAZ size={18} />
              </button>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Comment</th>
                    <th className="amount">Amount</th>
                    <th className="actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <span className="date-cell">
                          <CalendarDays size={14} />
                          {entry.date}
                        </span>
                      </td>
                      <td>
                        <strong>{entry.item}</strong>
                        <small>{entry.id}</small>
                      </td>
                      <td>{entry.category}</td>
                      <td>{entry.comment}</td>
                      <td className={Number(entry.amount) < 0 ? "amount negative" : "amount positive"}>{money(Number(entry.amount))}</td>
                      <td className="actions">
                        <button title="Edit" onClick={() => editEntry(entry)}>
                          <Pencil size={15} />
                        </button>
                        <button title="Delete" onClick={() => removeEntry(entry.id)}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!visibleEntries.length && (
                    <tr>
                      <td className="empty-state" colSpan="6">
                        No entries match this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <aside className="command-panel">
            <div className="command-head">
              <Terminal size={19} />
              <div>
                <h3>Command line</h3>
                <p>Changes reflect instantly</p>
              </div>
              <button title="Help" onClick={() => commandHelp().forEach((line) => addLog(line))}>
                <HelpCircle size={17} />
              </button>
            </div>
            <div className="terminal-log" onClick={() => commandRef.current?.focus()}>
              {log.map((line, index) => (
                <div className={`log-line ${line.type}`} key={`${line.text}-${index}`}>
                  {line.text}
                </div>
              ))}
            </div>
            <form
              className="command-input"
              onSubmit={(event) => {
                event.preventDefault();
                runCommand(command);
              }}
            >
              <span>$</span>
              <input
                ref={commandRef}
                value={command}
                onChange={(event) => setCommand(event.target.value)}
                placeholder='spent 18 "noodles" today food'
              />
            </form>
          </aside>
        </div>
      </section>

      {entryModalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeEntryModal}>
          <section className="modal" role="dialog" aria-modal="true" aria-label={editingId ? "Edit entry" : "Add entry"} onMouseDown={(event) => event.stopPropagation()}>
            <header className="modal-head">
              <div>
                <p className="eyebrow">{activeAccount.name}</p>
                <h3>{editingId ? "Edit entry" : "Add entry"}</h3>
              </div>
              <button title="Close" onClick={closeEntryModal}>x</button>
            </header>
            <form className="entry-modal-form" onSubmit={saveEntry}>
              <label>
                <span>Amount</span>
                <input
                  autoFocus
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                  placeholder="-12.50"
                  inputMode="decimal"
                />
              </label>
              <label>
                <span>Item or source</span>
                <input value={form.item} onChange={(event) => setForm({ ...form, item: event.target.value })} placeholder="Coffee, paycheck, rent" />
              </label>
              <label>
                <span>Date</span>
                <input type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
              </label>
              <label>
                <span>Category</span>
                <input value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} placeholder="food" />
              </label>
              <label className="wide">
                <span>Comment</span>
                <input value={form.comment} onChange={(event) => setForm({ ...form, comment: event.target.value })} placeholder="Optional note" />
              </label>
              <footer className="modal-actions">
                <button type="button" className="secondary-action" onClick={closeEntryModal}>Cancel</button>
                <button type="submit" className="primary-action">
                  {editingId ? <Pencil size={17} /> : <Plus size={17} />}
                  {editingId ? "Save entry" : "Create entry"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {settingsOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setSettingsOpen(false)}>
          <section className="settings-modal" role="dialog" aria-modal="true" aria-label="Settings" onMouseDown={(event) => event.stopPropagation()}>
            <header className="modal-head">
              <div>
                <p className="eyebrow">Preferences</p>
                <h3>Settings</h3>
              </div>
              <button title="Close" onClick={() => setSettingsOpen(false)}>x</button>
            </header>
            <div className="setting-row">
              <div>
                <strong>Dark mode</strong>
                <span>Switch the app to a darker workspace.</span>
              </div>
              <button
                className={`theme-toggle ${settings.darkMode ? "on" : ""}`}
                onClick={() => updateSettings({ darkMode: !settings.darkMode })}
                title="Toggle dark mode"
              >
                {settings.darkMode ? <Moon size={17} /> : <Sun size={17} />}
                <span>{settings.darkMode ? "On" : "Off"}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
