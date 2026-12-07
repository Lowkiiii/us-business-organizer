"use strict";

const REQUIRED_COLUMNS = ["name", "city", "state"];
const VALID_STATES = new Set([
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
  "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana",
  "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
  "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
  "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina",
  "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania",
  "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas",
  "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin",
  "Wyoming",
]);

const elements = {
  search: document.querySelector("#search-input"),
  sortBy: document.querySelector("#sort-by"),
  sortOrder: document.querySelector("#sort-order"),
  tableButton: document.querySelector("#table-view-button"),
  gridButton: document.querySelector("#grid-view-button"),
  exportButton: document.querySelector("#export-button"),
  filters: document.querySelector("#state-filters"),
  resultCount: document.querySelector("#result-count"),
  loading: document.querySelector("#directory-loading"),
  loadingMessage: document.querySelector("#loading-message"),
  empty: document.querySelector("#empty-results"),
  table: document.querySelector("#business-table-body"),
  tableView: document.querySelector("#table-view"),
  gridView: document.querySelector("#grid-view"),
  error: document.querySelector("#error-message"),
  total: document.querySelector("#total-businesses"),
  states: document.querySelector("#number-of-states"),
  average: document.querySelector("#average-per-state"),
  maximum: document.querySelector("#most-in-state"),
};

let businesses = [];
let selectedState = "All";
let activeView = "table";
let updateTimer = null;
let updateVersion = 0;
let updatePending = false;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let inQuotes = false;
  let closedQuote = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          inQuotes = false;
          closedQuote = true;
        }
      } else {
        value += character;
      }
      continue;
    }

    if (character === '"') {
      if (value.length !== 0 || closedQuote) {
        throw new Error("Invalid CSV format: unexpected quote in an unquoted field.");
      }
      inQuotes = true;
    } else if (character === ",") {
      row.push(value.trim());
      value = "";
      closedQuote = false;
    } else if (character === "\n" || character === "\r") {
      row.push(value.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
      value = "";
      closedQuote = false;
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    } else {
      if (closedQuote) {
        throw new Error("Invalid CSV format: unexpected text after a closing quote.");
      }
      value += character;
    }
  }

  if (inQuotes) throw new Error("Invalid CSV format: an opening quote was not closed.");
  if (value.length > 0 || row.length > 0 || closedQuote) {
    row.push(value.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);
  }

  if (rows.length === 0) throw new Error("CSV is empty or missing its header row.");
  if (rows[0].length !== REQUIRED_COLUMNS.length ||
      !REQUIRED_COLUMNS.every((column, index) => rows[0][index] === column)) {
    throw new Error("CSV must contain exactly these columns in order: name, city, state.");
  }

  const records = rows.slice(1).map((cells, rowIndex) => {
    if (cells.length !== REQUIRED_COLUMNS.length) {
      throw new Error(`Row ${rowIndex + 2} must contain exactly 3 columns.`);
    }
    const record = Object.fromEntries(REQUIRED_COLUMNS.map((column, index) => [column, cells[index]]));
    for (const column of REQUIRED_COLUMNS) {
      if (!record[column]) throw new Error(`Row ${rowIndex + 2}: '${column}' must not be blank.`);
    }
    if (!VALID_STATES.has(record.state)) {
      throw new Error(`Row ${rowIndex + 2}: '${record.state}' is not a valid full US state name.`);
    }
    return record;
  });

  if (records.length !== 10) {
    throw new Error(`CSV must contain exactly 10 business records; found ${records.length}.`);
  }
  return records;
}

function compareText(left, right) {
  return left.localeCompare(right, "en", { sensitivity: "base" });
}

function getGroupedRecords(source) {
  const grouped = new Map();
  for (const business of source) {
    if (!grouped.has(business.state)) grouped.set(business.state, []);
    grouped.get(business.state).push(business);
  }

  const sortBy = elements.sortBy.value;
  const descending = elements.sortOrder.value === "desc";
  const states = [...grouped.keys()].sort(compareText);
  if (sortBy === "state" && descending) states.reverse();

  return states.map((state) => {
    const items = grouped.get(state).slice();
    const key = sortBy === "state" ? "name" : sortBy;
    items.sort((left, right) => compareText(left[key], right[key]) * (descending ? -1 : 1));
    return { state, businesses: items };
  });
}

function getVisibleBusinesses() {
  const query = elements.search.value.trim().toLocaleLowerCase();
  return businesses.filter((business) => {
    const matchesState = selectedState === "All" || business.state === selectedState;
    const matchesSearch = !query || [business.name, business.city, business.state]
      .some((field) => field.toLocaleLowerCase().includes(query));
    return matchesState && matchesSearch;
  });
}

function setText(node, text) {
  node.textContent = text;
}

function renderSummary() {
  const stateCounts = new Map();
  businesses.forEach(({ state }) => stateCounts.set(state, (stateCounts.get(state) || 0) + 1));
  const counts = [...stateCounts.values()];
  const average = counts.length ? businesses.length / counts.length : 0;
  setText(elements.total, String(businesses.length));
  setText(elements.states, String(stateCounts.size));
  setText(elements.average, new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(average));
  setText(elements.maximum, String(counts.length ? Math.max(...counts) : 0));

  elements.filters.replaceChildren();
  const allButton = createFilterButton("All", businesses.length);
  elements.filters.append(allButton);
  [...stateCounts.keys()].sort(compareText).forEach((state) => {
    elements.filters.append(createFilterButton(state, stateCounts.get(state)));
  });
  updateSelectedChip();
}

function createFilterButton(state, count) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "filter-chip";
  button.dataset.state = state;
  button.setAttribute("aria-pressed", "false");
  button.append(document.createTextNode(state));
  const badge = document.createElement("span");
  badge.className = "chip-count";
  badge.textContent = String(count);
  badge.setAttribute("aria-hidden", "true");
  button.append(badge);
  button.addEventListener("click", () => {
    selectedState = state;
    updateSelectedChip();
    scheduleDirectoryUpdate();
  });
  return button;
}

function updateSelectedChip() {
  elements.filters.querySelectorAll(".filter-chip").forEach((button) => {
    const selected = button.dataset.state === selectedState;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function renderTable(groups) {
  elements.table.replaceChildren();
  const fragment = document.createDocumentFragment();
  let totalVisible = 0;
  groups.forEach((group) => {
    if (!group.businesses.length) return;
    totalVisible += group.businesses.length;
    const heading = document.createElement("tr");
    heading.className = "group-row";
    const headingCell = document.createElement("td");
    headingCell.colSpan = 3;
    headingCell.textContent = `${group.state} (${group.businesses.length} ${group.businesses.length === 1 ? "business" : "businesses"})`;
    heading.append(headingCell);
    fragment.append(heading);

    group.businesses.forEach((business) => {
      const row = document.createElement("tr");
      [business.name, business.city, business.state].forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      fragment.append(row);
    });
  });
  if (totalVisible === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.className = "empty-state";
    cell.colSpan = 3;
    cell.textContent = "No businesses match your search.";
    row.append(cell);
    fragment.append(row);
  }
  elements.table.append(fragment);
}

function renderGrid(groups) {
  elements.gridView.replaceChildren();
  let totalVisible = 0;
  groups.forEach((group) => {
    if (!group.businesses.length) return;
    totalVisible += group.businesses.length;
    const heading = document.createElement("h3");
    heading.className = "business-group-title";
    heading.textContent = `${group.state} (${group.businesses.length} ${group.businesses.length === 1 ? "business" : "businesses"})`;
    elements.gridView.append(heading);
    group.businesses.forEach((business) => {
      const card = document.createElement("article");
      card.className = "business-card";
      const name = document.createElement("h3");
      name.textContent = business.name;
      const city = document.createElement("p");
      city.textContent = business.city;
      const state = document.createElement("p");
      state.className = "card-state";
      state.textContent = business.state;
      card.append(name, city, state);
      elements.gridView.append(card);
    });
  });
  if (totalVisible === 0) {
    const empty = document.createElement("p");
    empty.className = "grid-empty";
    empty.textContent = "No businesses match your search.";
    elements.gridView.append(empty);
  }
}

function renderDirectory() {
  const visible = getVisibleBusinesses();
  const count = visible.length;
  setText(elements.resultCount, `Showing ${count} of ${businesses.length} businesses`);
  if (count === 0) {
    elements.empty.hidden = false;
    elements.tableView.hidden = true;
    elements.gridView.hidden = true;
    return;
  }

  elements.empty.hidden = true;
  const groups = getGroupedRecords(visible);
  renderTable(groups);
  renderGrid(groups);
  elements.tableView.hidden = activeView !== "table";
  elements.gridView.hidden = activeView !== "grid";
}

function scheduleDirectoryUpdate(delay = 90) {
  window.clearTimeout(updateTimer);
  const version = ++updateVersion;
  updatePending = true;
  elements.loadingMessage.textContent = "Updating results…";
  elements.loading.hidden = false;
  elements.empty.hidden = true;
  elements.tableView.hidden = true;
  elements.gridView.hidden = true;
  elements.error.hidden = true;
  setText(elements.resultCount, "Updating results…");

  updateTimer = window.setTimeout(() => {
    if (version !== updateVersion) return;
    renderDirectory();
    updatePending = false;
    updateTimer = null;
    elements.loading.hidden = true;
  }, delay);
}

function setActiveView(view) {
  activeView = view;
  elements.tableButton.classList.toggle("is-active", view === "table");
  elements.gridButton.classList.toggle("is-active", view === "grid");
  elements.tableButton.setAttribute("aria-pressed", String(view === "table"));
  elements.gridButton.setAttribute("aria-pressed", String(view === "grid"));
  if (!updatePending) renderDirectory();
}

function exportCsv() {
  const visible = getGroupedRecords(getVisibleBusinesses()).flatMap((group) => group.businesses);
  const escapeCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const csv = [REQUIRED_COLUMNS.join(","), ...visible.map((business) =>
    REQUIRED_COLUMNS.map((column) => escapeCell(business[column])).join(","))].join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "businesses.csv";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function showError(message) {
  elements.loading.hidden = true;
  elements.empty.hidden = true;
  elements.tableView.hidden = true;
  elements.gridView.hidden = true;
  elements.error.hidden = false;
  elements.error.textContent = `Unable to load the business directory. ${message}`;
  setText(elements.resultCount, "Directory unavailable");
  elements.table.replaceChildren();
  elements.filters.replaceChildren();
  const all = document.createElement("button");
  all.type = "button";
  all.className = "filter-chip is-selected";
  all.textContent = "All";
  all.disabled = true;
  elements.filters.append(all);
}

function enableControls() {
  [elements.search, elements.sortBy, elements.sortOrder, elements.tableButton,
    elements.gridButton, elements.exportButton].forEach((control) => { control.disabled = false; });
}

elements.search.addEventListener("input", () => scheduleDirectoryUpdate(280));
elements.sortBy.addEventListener("change", () => scheduleDirectoryUpdate());
elements.sortOrder.addEventListener("change", () => scheduleDirectoryUpdate());
elements.tableButton.addEventListener("click", () => setActiveView("table"));
elements.gridButton.addEventListener("click", () => setActiveView("grid"));
elements.exportButton.addEventListener("click", exportCsv);

async function start() {
  try {
    const response = await fetch("./businesses.csv");
    if (!response.ok) throw new Error(`CSV request failed (${response.status}).`);
    businesses = parseCsv(await response.text());
    renderSummary();
    enableControls();
    renderDirectory();
    elements.loading.hidden = true;
  } catch (error) {
    showError(error instanceof Error ? error.message : "An unexpected error occurred.");
  }
}

start();
