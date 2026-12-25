const amountInput = document.querySelector("#amount");
const descriptionInput = document.querySelector("#description");
const categoryInput = document.querySelector("#category");
const expenseForm = document.querySelector("#expense-form");
const submitButton = document.querySelector("#submit-button");
const cancelEditButton = document.querySelector("#cancel-edit");
const statusMessage = document.querySelector("#status");
const expenseList = document.querySelector("#expense-list");
const currentUser = document.querySelector("#current-user");
const totalExpenses = document.querySelector("#total-expenses");
const logoutButton = document.querySelector("#logout-button");
const premiumBadge = document.querySelector("#premium-badge");
const freePlanBadge = document.querySelector("#free-plan-badge");
const userAvatar = document.querySelector("#user-avatar");
const buyPremiumButton = document.querySelector("#buy-premium-button");
const premiumTools = document.querySelector("#premium-tools");
const premiumOnlyHint = document.querySelector("#premium-only-hint");
const rowsPerPage = document.querySelector("#rows-per-page");
const previousPageButton = document.querySelector("#previous-page");
const nextPageButton = document.querySelector("#next-page");
const pageStatus = document.querySelector("#page-status");
const pageNumbers = document.querySelector("#page-numbers");
const categorySuggestionStatus = document.querySelector("#category-suggestion-status");
const leaderboardButton = document.querySelector("#leaderboard-button");
const leaderboardPanel = document.querySelector("#leaderboard-panel");
const leaderboardList = document.querySelector("#leaderboard-list");
const insightsButton = document.querySelector("#insights-button");
const insightsPanel = document.querySelector("#insights-panel");
const insightsSummary = document.querySelector("#insights-summary");
const insightsTips = document.querySelector("#insights-tips");
const reportType = document.querySelector("#report-type");
const reportForm = document.querySelector("#report-form");
const reportDate = document.querySelector("#report-date");
const reportMonth = document.querySelector("#report-month");
const reportYear = document.querySelector("#report-year");
const reportRangeFields = document.querySelector("#report-range-fields");
const reportStart = document.querySelector("#report-start");
const reportEnd = document.querySelector("#report-end");
const reportResults = document.querySelector("#report-results");
const reportTotal = document.querySelector("#report-total");
const reportIncomeExpense = document.querySelector("#report-income-expense");
const reportCategories = document.querySelector("#report-categories");
const reportExpenses = document.querySelector("#report-expenses");
const downloadReportButton = document.querySelector("#download-report-button");
const emailReportButton = document.querySelector("#email-report-button");
const downloadHistory = document.querySelector("#download-history");
const dashboardSkeletons = document.querySelector("#dashboard-skeletons");
const expenseLoading = document.querySelector("#expense-loading");
const expenseSearch = document.querySelector("#expense-search");
const expenseCategoryFilter = document.querySelector("#expense-category-filter");
const expenseEmptyState = document.querySelector("#expense-empty-state");
const expenseEmptyTitle = document.querySelector("#expense-empty-title");
const expenseEmptyDescription = document.querySelector("#expense-empty-description");
const summaryThisMonth = document.querySelector("#summary-this-month");
const summaryDailyAverage = document.querySelector("#summary-daily-average");
const summaryTopCategory = document.querySelector("#summary-top-category");
const summaryTopCategoryNote = document.querySelector("#summary-top-category-note");
const categoryChartEmpty = document.querySelector("#category-chart-empty");
const categoryChartContent = document.querySelector("#category-chart-content");
const categoryDonut = document.querySelector("#category-donut");
const categoryLegend = document.querySelector("#category-legend");
const donutTotal = document.querySelector("#donut-total");
const trendChartEmpty = document.querySelector("#trend-chart-empty");
const monthlyTrendChart = document.querySelector("#monthly-trend-chart");
const recentExpensesList = document.querySelector("#recent-expenses-list");
const recentEmptyState = document.querySelector("#recent-empty-state");
const leaderboardLoading = document.querySelector("#leaderboard-loading");
const leaderboardEmpty = document.querySelector("#leaderboard-empty");
const insightsLoading = document.querySelector("#insights-loading");
const confirmModal = document.querySelector("#confirm-modal");
const themeToggle = document.querySelector("#theme-toggle");

const API_URL = "/api/expenses";
const TOKEN_KEY = "expenseTrackerToken";
const PAGE_SIZE_KEY = "expenseTrackerRowsPerPage";
const THEME_KEY = "expenseTrackerTheme";
const SVG_NS = "http://www.w3.org/2000/svg";
const CATEGORY_COLORS = {
	Food: "#f59e0b",
	Travel: "#6366f1",
	Rent: "#14b8a6",
	Shopping: "#ec4899",
	Salary: "#22a06b",
	Other: "#94a3b8"
};
let token = localStorage.getItem(TOKEN_KEY);
let expenses = [];
let editingId = null;
let loggedInUser = null;
let currentPage = 1;
let lastPage = 1;
let suggestionSequence = 0;
let suggestionTimer = null;
let manuallySelectedCategory = false;
let currentReportFilters = null;
let toastTimer = null;

if (!token) window.location.replace("/login.html");

function setStatus(message, isError = false) {
	statusMessage.textContent = message;
	statusMessage.classList.toggle("toast-error", isError);
	statusMessage.classList.toggle("toast-success", !isError && Boolean(message));
	statusMessage.hidden = !message;
	window.clearTimeout(toastTimer);
	if (message) {
		toastTimer = window.setTimeout(() => {
			statusMessage.hidden = true;
		}, isError ? 6500 : 4000);
	}
}

function applyTheme(theme) {
	const root = document.documentElement;
	root.dataset.theme = theme;
	const isDark = theme === "dark" ||
		(theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
	themeToggle.setAttribute("aria-pressed", String(isDark));
	themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
}

applyTheme(localStorage.getItem(THEME_KEY) || "system");
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
	if (!localStorage.getItem(THEME_KEY) || localStorage.getItem(THEME_KEY) === "system") applyTheme("system");
});
themeToggle.addEventListener("click", () => {
	const isDark = themeToggle.getAttribute("aria-pressed") === "true";
	const nextTheme = isDark ? "light" : "dark";
	localStorage.setItem(THEME_KEY, nextTheme);
	applyTheme(nextTheme);
});

function handleUnauthorized() {
	localStorage.removeItem(TOKEN_KEY);
	window.location.replace("/login.html");
}

async function request(url, options = {}) {
	const response = await fetch(url, {
		...options,
		headers: {
			...(options.headers || {}),
			Authorization: `Bearer ${token}`
		}
	});
	if (response.status === 401) {
		handleUnauthorized();
		throw new Error("Your session has expired. Please log in again.");
	}
	if (response.status === 204) return null;

	const result = await response.json();
	if (!response.ok) {
		throw new Error(result.error || result.message || "The request could not be completed.");
	}
	return result;
}

function createActionButton(label, action) {
	const button = document.createElement("button");
	button.type = "button";
	button.className = "button button-secondary";
	button.setAttribute("aria-label", label);
	button.title = label;
	button.textContent = label;
	button.addEventListener("click", () => action());
	return button;
}

function formatCurrency(value, compact = false) {
	return new Intl.NumberFormat("en-IN", {
		style: "currency",
		currency: "INR",
		minimumFractionDigits: compact ? 0 : 2,
		maximumFractionDigits: compact ? 0 : 2,
		notation: compact ? "compact" : "standard"
	}).format(Number(value) || 0);
}

function initialsFor(name) {
	return String(name || "SpendWise")
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((part) => part.charAt(0).toUpperCase())
		.join("") || "SW";
}

function updateTotal() {
	const cents = Math.round(Number(loggedInUser && loggedInUser.totalExpense || 0) * 100);
	totalExpenses.textContent = formatCurrency(cents / 100);
}

function updatePremiumUI() {
	if (!loggedInUser) return;
	currentUser.textContent = loggedInUser.name;
	userAvatar.textContent = initialsFor(loggedInUser.name);
	const isPremium = Boolean(loggedInUser.isPremium);
	premiumBadge.hidden = !isPremium;
	freePlanBadge.hidden = isPremium;
	buyPremiumButton.hidden = isPremium;
	premiumTools.hidden = !isPremium;
	premiumOnlyHint.hidden = isPremium;
	document.querySelector("#leaderboard-nav").hidden = !isPremium;
	document.querySelector("#reports-nav").hidden = !isPremium;
	document.querySelector("#insights-nav").hidden = !isPremium;
	updateTotal();
}

function createSvgIcon(name, className = "") {
	const icons = {
		food: "M4 3v7m4-7v7M6 3v18m12-18v18m0-18c-2.2 2-3 4.2-3 7h3",
		travel: "M3 12h18m-3-3 3 3-3 3M5 5h4v4H5zm10 10h4v4h-4z",
		rent: "M3 11 12 4l9 7M5 10v10h14V10M9 20v-6h6v6",
		shopping: "M5 8h14l-1 12H6L5 8Zm4 0a3 3 0 0 1 6 0",
		salary: "M12 3v18m5-14H9.5a3 3 0 0 0 0 6h5a3 3 0 0 1 0 6H6",
		other: "M12 5h.01M12 12h.01M12 19h.01",
		edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z",
		delete: "M4 7h16M9 7V4h6v3m3 0-.8 13H6.8L6 7m4 4v5m4-5v5",
		download: "M12 3v12m0 0 4-4m-4 4-4-4M5 17v3h14v-3"
	};
	const svg = document.createElementNS(SVG_NS, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	svg.setAttribute("fill", "none");
	svg.setAttribute("stroke", "currentColor");
	svg.setAttribute("stroke-width", "1.8");
	svg.setAttribute("stroke-linecap", "round");
	svg.setAttribute("stroke-linejoin", "round");
	svg.setAttribute("aria-hidden", "true");
	if (className) svg.setAttribute("class", className);
	const path = document.createElementNS(SVG_NS, "path");
	path.setAttribute("d", icons[name] || icons.other);
	svg.append(path);
	return svg;
}

function categoryIconName(category) {
	const names = {
		Food: "food",
		Travel: "travel",
		Rent: "rent",
		Shopping: "shopping",
		Salary: "salary"
	};
	return names[category] || "other";
}

function expenseDate(expense) {
	const date = new Date(expense.created_at);
	return Number.isNaN(date.getTime()) ? null : date;
}

function renderSummary() {
	updateTotal();
	const now = new Date();
	const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
	const monthExpenses = expenses.filter((expense) => {
		const date = expenseDate(expense);
		return date && `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` === currentMonth;
	});
	const monthTotalCents = monthExpenses.reduce((sum, expense) =>
		sum + Math.round(Number(expense.amount) * 100), 0);
	summaryThisMonth.textContent = formatCurrency(monthTotalCents / 100);

	const dates = expenses.map(expenseDate).filter(Boolean).map((date) => new Date(
		date.getFullYear(), date.getMonth(), date.getDate()
	));
	if (dates.length) {
		const minDate = Math.min(...dates.map((date) => date.getTime()));
		const maxDate = Math.max(...dates.map((date) => date.getTime()));
		const days = Math.max(1, Math.round((maxDate - minDate) / 86400000) + 1);
		const pageTotalCents = expenses.reduce((sum, expense) =>
			sum + Math.round(Number(expense.amount) * 100), 0);
		summaryDailyAverage.textContent = formatCurrency(pageTotalCents / 100 / days);
	} else {
		summaryDailyAverage.textContent = formatCurrency(0);
	}

	const categoryTotals = new Map();
	expenses.forEach((expense) => {
		const category = expense.category || "Other";
		categoryTotals.set(category, (categoryTotals.get(category) || 0) +
			Math.round(Number(expense.amount) * 100));
	});
	const topCategory = [...categoryTotals.entries()].sort((left, right) => right[1] - left[1])[0];
	summaryTopCategory.textContent = topCategory ? topCategory[0] : "—";
	summaryTopCategoryNote.textContent = topCategory
		? `${formatCurrency(topCategory[1] / 100)} on this page`
		: "Add an expense to get started";
}

function renderCategoryChart() {
	const totals = new Map();
	categoryLegend.replaceChildren();
	expenses.forEach((expense) => {
		const category = expense.category || "Other";
		totals.set(category, (totals.get(category) || 0) +
			Math.round(Number(expense.amount) * 100));
	});
	const entries = [...totals.entries()].sort((left, right) => right[1] - left[1]);
	const hasEntries = entries.length > 0;
	categoryChartEmpty.hidden = hasEntries;
	categoryChartContent.hidden = !hasEntries;
	if (!hasEntries) return;

	const circumference = 2 * Math.PI * 43;
	const totalCents = entries.reduce((sum, entry) => sum + entry[1], 0);
	donutTotal.textContent = formatCurrency(totalCents / 100, true);
	categoryDonut.replaceChildren();
	const backgroundRing = document.createElementNS(SVG_NS, "circle");
	backgroundRing.setAttribute("cx", "60");
	backgroundRing.setAttribute("cy", "60");
	backgroundRing.setAttribute("r", "43");
	backgroundRing.setAttribute("class", "donut-track");
	categoryDonut.append(backgroundRing);
	let offset = 0;
	entries.forEach(([category, cents]) => {
		const length = circumference * (cents / totalCents);
		const segment = document.createElementNS(SVG_NS, "circle");
		segment.setAttribute("cx", "60");
		segment.setAttribute("cy", "60");
		segment.setAttribute("r", "43");
		segment.setAttribute("class", "donut-segment");
		segment.setAttribute("stroke", CATEGORY_COLORS[category] || CATEGORY_COLORS.Other);
		segment.setAttribute("stroke-dasharray", `${length} ${circumference - length}`);
		segment.setAttribute("stroke-dashoffset", String(-offset));
		segment.setAttribute("transform", "rotate(-90 60 60)");
		segment.setAttribute("aria-label", `${category}: ${formatCurrency(cents / 100)}`);
		categoryDonut.append(segment);
		offset += length;

		const legendItem = document.createElement("li");
		const dot = document.createElement("span");
		dot.className = "legend-dot";
		dot.style.setProperty("--category-color", CATEGORY_COLORS[category] || CATEGORY_COLORS.Other);
		const label = document.createElement("span");
		label.className = "legend-label";
		label.textContent = category;
		const amount = document.createElement("strong");
		amount.textContent = formatCurrency(cents / 100);
		legendItem.append(dot, label, amount);
		categoryLegend.append(legendItem);
	});
}

function renderTrendChart() {
	const hasExpenses = expenses.length > 0;
	trendChartEmpty.hidden = hasExpenses;
	if (hasExpenses) monthlyTrendChart.removeAttribute("hidden");
	else monthlyTrendChart.setAttribute("hidden", "");
	if (!hasExpenses) return;

	const now = new Date();
	const months = [];
	for (let offset = 5; offset >= 0; offset -= 1) {
		const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
		months.push({
			key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
			label: date.toLocaleDateString(undefined, { month: "short" }),
			total: 0
		});
	}
	const totalsByMonth = new Map(months.map((month) => [month.key, month]));
	expenses.forEach((expense) => {
		const date = expenseDate(expense);
		if (!date) return;
		const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
		const month = totalsByMonth.get(key);
		if (month) month.total += Number(expense.amount);
	});
	const maxValue = Math.max(...months.map((month) => month.total), 1);
	monthlyTrendChart.replaceChildren();
	const axis = document.createElementNS(SVG_NS, "path");
	axis.setAttribute("d", "M24 142H350");
	axis.setAttribute("class", "trend-axis");
	monthlyTrendChart.append(axis);
	const slotWidth = 326 / months.length;
	months.forEach((month, index) => {
		const height = month.total ? Math.max(4, (month.total / maxValue) * 102) : 0;
		const bar = document.createElementNS(SVG_NS, "rect");
		bar.setAttribute("x", String(32 + index * slotWidth));
		bar.setAttribute("y", String(142 - height));
		bar.setAttribute("width", "28");
		bar.setAttribute("height", String(height));
		bar.setAttribute("rx", "5");
		bar.setAttribute("class", "trend-bar");
		bar.setAttribute("aria-label", `${month.label}: ${formatCurrency(month.total)}`);
		monthlyTrendChart.append(bar);
		const label = document.createElementNS(SVG_NS, "text");
		label.setAttribute("x", String(46 + index * slotWidth));
		label.setAttribute("y", "164");
		label.setAttribute("text-anchor", "middle");
		label.setAttribute("class", "trend-label");
		label.textContent = month.label;
		monthlyTrendChart.append(label);
	});
}

function renderRecentExpenses() {
	recentExpensesList.replaceChildren();
	recentEmptyState.hidden = expenses.length > 0;
	expenses.slice(0, 4).forEach((expense) => {
		const item = document.createElement("li");
		item.className = "recent-expense-row";
		const iconWrap = document.createElement("span");
		iconWrap.className = `category-icon category-${String(expense.category || "Other").toLowerCase()}`;
		iconWrap.append(createSvgIcon(categoryIconName(expense.category)));
		const copy = document.createElement("span");
		copy.className = "recent-expense-copy";
		const description = document.createElement("strong");
		description.textContent = expense.description;
		const subline = document.createElement("small");
		subline.textContent = `${expense.category} · ${expenseDate(expense)?.toLocaleDateString() || "Date unavailable"}`;
		copy.append(description, subline);
		const amount = document.createElement("strong");
		amount.className = "money-value";
		amount.textContent = formatCurrency(expense.amount);
		item.append(iconWrap, copy, amount);
		recentExpensesList.append(item);
	});
}

function filteredExpenses() {
	const query = expenseSearch.value.trim().toLocaleLowerCase();
	const category = expenseCategoryFilter.value;
	return expenses.filter((expense) => {
		const matchesQuery = !query ||
			`${expense.description} ${expense.category}`.toLocaleLowerCase().includes(query);
		return matchesQuery && (!category || expense.category === category);
	});
}

function renderExpenses() {
	expenseList.replaceChildren();
	const visibleExpenses = filteredExpenses();
	visibleExpenses.forEach((expense) => {
		const item = document.createElement("li");
		item.className = "expense-row";
		const categoryCell = document.createElement("span");
		categoryCell.className = "expense-category-cell";
		const iconWrap = document.createElement("span");
		iconWrap.className = `category-icon category-${String(expense.category || "Other").toLowerCase()}`;
		iconWrap.append(createSvgIcon(categoryIconName(expense.category)));
		const category = document.createElement("span");
		category.className = `category-pill category-${String(expense.category || "Other").toLowerCase()}`;
		category.textContent = expense.category;
		categoryCell.append(iconWrap, category);

		const description = document.createElement("span");
		description.className = "expense-description";
		description.textContent = expense.description;
		const date = document.createElement("time");
		date.className = "expense-date";
		const parsedDate = expenseDate(expense);
		date.textContent = parsedDate ? parsedDate.toLocaleDateString(undefined, {
			month: "short",
			day: "numeric",
			year: "numeric"
		}) : "—";
		if (parsedDate) date.dateTime = parsedDate.toISOString();
		const amount = document.createElement("strong");
		amount.className = "expense-amount money-value";
		amount.textContent = formatCurrency(expense.amount);
		const actions = document.createElement("span");
		actions.className = "expense-row-actions";
		const editButton = createActionButton("Edit expense", () => startEditing(expense.id));
		editButton.classList.add("button-icon-action");
		editButton.textContent = "";
		editButton.append(createSvgIcon("edit"));
		const deleteButton = createActionButton("Delete expense", async () => deleteExpense(expense.id));
		deleteButton.classList.add("button-icon-action");
		deleteButton.classList.add("button-danger-ghost");
		deleteButton.textContent = "";
		deleteButton.append(createSvgIcon("delete"));
		actions.append(editButton, deleteButton);
		item.append(categoryCell, description, date, amount, actions);
		expenseList.append(item);
	});
	const hasVisibleExpenses = visibleExpenses.length > 0;
	expenseList.hidden = !hasVisibleExpenses;
	expenseEmptyState.hidden = hasVisibleExpenses;
	if (!hasVisibleExpenses) {
		const hasFilters = Boolean(expenseSearch.value.trim() || expenseCategoryFilter.value);
		expenseEmptyTitle.textContent = hasFilters ? "No matching expenses" : "No expenses yet";
		expenseEmptyDescription.textContent = hasFilters
			? "Try another search or clear the category filter."
			: "Your transactions will show up here once you add them.";
	}
}

function renderPagination() {
	pageStatus.textContent = `Page ${currentPage} of ${lastPage}`;
	previousPageButton.disabled = currentPage <= 1;
	nextPageButton.disabled = currentPage >= lastPage;
	pageNumbers.replaceChildren();

	const firstPage = Math.max(1, Math.min(currentPage - 2, lastPage - 4));
	const finalPage = Math.min(lastPage, firstPage + 4);
	for (let page = firstPage; page <= finalPage; page += 1) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "page-number";
		button.textContent = String(page);
		button.setAttribute("aria-current", page === currentPage ? "page" : "false");
		button.setAttribute("aria-label", `Page ${page}`);
		button.disabled = page === currentPage;
		button.addEventListener("click", async () => {
			currentPage = page;
			await loadExpenses();
		});
		pageNumbers.append(button);
	}
}

function clearInputs() {
	amountInput.value = "";
	descriptionInput.value = "";
	categoryInput.selectedIndex = 0;
	manuallySelectedCategory = false;
	categorySuggestionStatus.textContent = "";
	editingId = null;
	submitButton.lastChild.textContent = " Add expense";
	cancelEditButton.hidden = true;
}

function startEditing(id) {
	const expense = expenses.find((item) => item.id === id);
	if (!expense) return;

	amountInput.value = expense.amount;
	descriptionInput.value = expense.description;
	categoryInput.value = expense.category;
	manuallySelectedCategory = false;
	editingId = id;
	submitButton.lastChild.textContent = " Save changes";
	cancelEditButton.hidden = false;
	setActiveView("expenses-view");
	document.querySelector("#add-expense-card").scrollIntoView({ behavior: "smooth", block: "start" });
	amountInput.focus();
}

async function loadProfile() {
	const response = await request("/api/auth/me");
	loggedInUser = response.data;
	updatePremiumUI();
}

async function loadExpenses() {
	expenseLoading.hidden = false;
	try {
		const query = new URLSearchParams({
			page: String(currentPage),
			limit: rowsPerPage.value
		});
		const result = await request(`${API_URL}?${query.toString()}`);
		expenses = result.expenses;
		currentPage = result.currentPage;
		lastPage = result.lastPage;
		renderExpenses();
		renderSummary();
		renderCategoryChart();
		renderTrendChart();
		renderRecentExpenses();
		renderPagination();
		setStatus("");
	} catch (error) {
		setStatus(`Could not load expenses: ${error.message}`, true);
	} finally {
		expenseLoading.hidden = true;
	}
}

async function reloadAfterExpenseChange() {
	await loadProfile();
	await loadExpenses();
}

function confirmDelete() {
	return new Promise((resolve) => {
		const onClose = () => {
			confirmModal.removeEventListener("close", onClose);
			resolve(confirmModal.returnValue === "confirm");
		};
		confirmModal.addEventListener("close", onClose);
		confirmModal.showModal();
	});
}

async function deleteExpense(id) {
	if (!await confirmDelete()) return;
	try {
		await request(`${API_URL}/${id}`, { method: "DELETE" });
		if (editingId === id) clearInputs();
		await reloadAfterExpenseChange();
		if (!expenses.length && currentPage > lastPage) {
			currentPage = lastPage;
			await loadExpenses();
		}
		setStatus("Expense deleted.");
	} catch (error) {
		setStatus(error.message, true);
	}
}

expenseForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	const expenseData = {
		amount: Number(amountInput.value),
		description: descriptionInput.value.trim(),
		category: categoryInput.value
	};
	const isEditing = editingId !== null;
	submitButton.disabled = true;
	try {
		await request(
			isEditing ? `${API_URL}/${editingId}` : API_URL,
			{
				method: isEditing ? "PUT" : "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(expenseData)
			}
		);
		if (!isEditing) currentPage = 1;
		clearInputs();
		await reloadAfterExpenseChange();
		setStatus(isEditing ? "Expense updated." : "Expense added.");
	} catch (error) {
		setStatus(error.message, true);
	} finally {
		submitButton.disabled = false;
	}
});

expenseSearch.addEventListener("input", renderExpenses);
expenseCategoryFilter.addEventListener("change", renderExpenses);
document.querySelector("#quick-add-button").addEventListener("click", () => {
	if (editingId !== null) clearInputs();
	setActiveView("expenses-view");
	document.querySelector("#add-expense-card").scrollIntoView({ behavior: "smooth", block: "start" });
	amountInput.focus();
});
document.querySelectorAll("[data-focus-expense-form]").forEach((button) => {
	button.addEventListener("click", () => {
		if (editingId !== null) clearInputs();
		setActiveView("expenses-view");
		document.querySelector("#add-expense-card").scrollIntoView({ behavior: "smooth", block: "start" });
		amountInput.focus();
	});
});

function setActiveView(viewId) {
	if (["leaderboard-view", "reports-view", "insights-view"].includes(viewId) &&
		(!loggedInUser || !loggedInUser.isPremium)) return;
	document.querySelectorAll(".content-view").forEach((view) => {
		const isActive = view.id === viewId;
		view.hidden = !isActive;
		view.classList.toggle("is-visible", isActive);
	});
	document.querySelectorAll("[data-view-target]").forEach((button) => {
		const isActive = button.dataset.viewTarget === viewId;
		button.classList.toggle("is-active", isActive);
		if (isActive) button.setAttribute("aria-current", "page");
		else button.removeAttribute("aria-current");
	});
	if (viewId === "leaderboard-view") loadLeaderboard();
	if (viewId === "insights-view") loadInsights();
	if (viewId === "reports-view") loadDownloadHistory().catch((error) => setStatus(error.message, true));
	window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll("[data-view-target]").forEach((button) => {
	button.addEventListener("click", () => setActiveView(button.dataset.viewTarget));
});

cancelEditButton.addEventListener("click", () => {
	clearInputs();
	setStatus("Edit cancelled.");
});

previousPageButton.addEventListener("click", async () => {
	if (currentPage > 1) {
		currentPage -= 1;
		await loadExpenses();
	}
});

nextPageButton.addEventListener("click", async () => {
	if (currentPage < lastPage) {
		currentPage += 1;
		await loadExpenses();
	}
});

rowsPerPage.value = ["5", "10", "25", "50"].includes(localStorage.getItem(PAGE_SIZE_KEY))
	? localStorage.getItem(PAGE_SIZE_KEY)
	: "10";
rowsPerPage.addEventListener("change", async () => {
	localStorage.setItem(PAGE_SIZE_KEY, rowsPerPage.value);
	currentPage = 1;
	await loadExpenses();
});

categoryInput.addEventListener("change", () => {
	manuallySelectedCategory = true;
});

descriptionInput.addEventListener("input", () => {
	window.clearTimeout(suggestionTimer);
	manuallySelectedCategory = false;
	const description = descriptionInput.value.trim();
	const sequence = ++suggestionSequence;
	if (!description) {
		categorySuggestionStatus.textContent = "";
		return;
	}
	suggestionTimer = window.setTimeout(async () => {
		try {
			const result = await request("/api/expenses/suggest-category", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ description })
			});
			if (sequence !== suggestionSequence || editingId !== null || manuallySelectedCategory) return;
			categoryInput.value = result.category;
			categorySuggestionStatus.textContent = `Suggested category: ${result.category}. You can change it.`;
		} catch (error) {
			if (sequence === suggestionSequence) categorySuggestionStatus.textContent = "";
			if (error.message.includes("session")) setStatus(error.message, true);
		}
	}, 300);
});

async function loadLeaderboard() {
	leaderboardPanel.hidden = false;
	leaderboardLoading.hidden = false;
	leaderboardEmpty.hidden = true;
	leaderboardList.replaceChildren();
	try {
		const result = await request("/api/premium/leaderboard");
		result.leaderboard.forEach((entry, index) => {
			const item = document.createElement("li");
			item.className = "leaderboard-row";
			const rank = document.createElement("span");
			rank.className = `leaderboard-rank${index < 3 ? ` rank-medal rank-${index + 1}` : ""}`;
			rank.textContent = String(entry.rank || index + 1);
			const name = document.createElement("strong");
			name.className = "leaderboard-name";
			name.textContent = entry.name;
			const total = document.createElement("strong");
			total.className = "money-value";
			total.textContent = formatCurrency(entry.totalExpense);
			item.append(rank, name, total);
			leaderboardList.append(item);
		});
		leaderboardEmpty.hidden = result.leaderboard.length > 0;
	} catch (error) {
		setStatus(error.message, true);
	} finally {
		leaderboardLoading.hidden = true;
	}
}

async function loadInsights() {
	insightsPanel.hidden = false;
	insightsLoading.hidden = false;
	try {
		const result = await request("/api/premium/insights");
		const insights = result.insights;
		const topCategory = insights.topCategory
			? `${insights.topCategory.category} (${formatCurrency(insights.topCategory.total)})`
			: "No spending recorded this month";
		const monthChange = insights.monthOverMonthChangePercent === null
			? "No previous-month comparison is available."
			: `${insights.monthOverMonthChangePercent}% compared with last month.`;
		insightsSummary.textContent =
			`Top category: ${topCategory}. Average daily spend this month: ${formatCurrency(insights.averageDailySpend)}. ${monthChange}`;
		insightsTips.replaceChildren();
		insights.savingTips.forEach((tip) => {
			const item = document.createElement("li");
			item.textContent = tip;
			insightsTips.append(item);
		});
	} catch (error) {
		setStatus(error.message, true);
	} finally {
		insightsLoading.hidden = true;
	}
}

leaderboardButton.addEventListener("click", loadLeaderboard);
insightsButton.addEventListener("click", loadInsights);

function setReportFieldVisibility() {
	const type = reportType.value;
	const daily = type === "daily";
	const monthly = type === "monthly";
	const yearly = type === "yearly";
	reportDate.hidden = !daily;
	reportDate.previousElementSibling.hidden = !daily;
	reportMonth.hidden = !monthly;
	reportMonth.previousElementSibling.hidden = !monthly;
	reportYear.hidden = !yearly;
	reportYear.previousElementSibling.hidden = !yearly;
	reportRangeFields.hidden = type !== "range";
}

function readReportFilters() {
	const type = reportType.value;
	if (type === "daily") return { type, date: reportDate.value };
	if (type === "monthly") return { type, date: reportMonth.value };
	if (type === "yearly") return { type, date: reportYear.value };
	return { type, startDate: reportStart.value, endDate: reportEnd.value };
}

function reportQuery(filters) {
	const query = new URLSearchParams();
	Object.entries(filters).forEach(([key, value]) => query.set(key, value));
	return query.toString();
}

function renderReport(report) {
	reportTotal.textContent =
		`${report.startDate} through ${report.endDate} — Total: ${formatCurrency(report.total)}`;
	reportIncomeExpense.textContent =
		`Income (Salary): ${formatCurrency(report.incomeTotal)}; expenses: ${formatCurrency(report.expenseTotal)}.`;
	reportCategories.replaceChildren();
	report.categoryTotals.forEach((entry) => {
		const item = document.createElement("li");
		item.className = "report-category-row";
		const category = document.createElement("span");
		category.textContent = entry.category;
		const total = document.createElement("strong");
		total.textContent = formatCurrency(entry.total);
		item.append(category, total);
		reportCategories.append(item);
	});
	reportExpenses.replaceChildren();
	report.expenses.forEach((expense) => {
		const item = document.createElement("li");
		item.className = "report-expense-row";
		const copy = document.createElement("span");
		const description = document.createElement("strong");
		description.textContent = expense.description;
		const meta = document.createElement("small");
		meta.textContent = `${expenseDate(expense)?.toLocaleDateString() || "—"} · ${expense.category}`;
		copy.append(description, meta);
		const amount = document.createElement("strong");
		amount.className = "money-value";
		amount.textContent = formatCurrency(expense.amount);
		item.append(copy, amount);
		reportExpenses.append(item);
	});
	reportResults.hidden = false;
	downloadReportButton.disabled = false;
	emailReportButton.disabled = false;
}

reportType.addEventListener("change", setReportFieldVisibility);
reportForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	currentReportFilters = readReportFilters();
	downloadReportButton.disabled = true;
	emailReportButton.disabled = true;
	try {
		const result = await request(`/api/premium/reports?${reportQuery(currentReportFilters)}`);
		renderReport(result.report);
	} catch (error) {
		setStatus(error.message, true);
	}
});

emailReportButton.addEventListener("click", async () => {
	if (!currentReportFilters) return;
	emailReportButton.disabled = true;
	try {
		await request("/api/premium/reports/email", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(currentReportFilters)
		});
		setStatus("Report sent to your account email address.");
	} catch (error) {
		setStatus(error.message, true);
	} finally {
		emailReportButton.disabled = false;
	}
});

async function downloadFile(id) {
	const response = await fetch(`/api/premium/reports/download/${encodeURIComponent(id)}`, {
		headers: { Authorization: `Bearer ${token}` }
	});
	if (response.status === 401) {
		handleUnauthorized();
		throw new Error("Your session has expired. Please log in again.");
	}
	if (!response.ok) {
		let message = "Could not download the report.";
		try {
			const result = await response.json();
			message = result.error || result.message || message;
		} catch {
			// Keep the generic download error if the server response is not JSON.
		}
		throw new Error(message);
	}
	const blob = await response.blob();
	const objectUrl = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = objectUrl;
	anchor.download = `expense-report-${id}.csv`;
	document.body.append(anchor);
	anchor.click();
	anchor.remove();
	window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

async function loadDownloadHistory() {
	const result = await request("/api/premium/reports/downloads");
	downloadHistory.replaceChildren();
	result.downloads.forEach((download) => {
		const item = document.createElement("li");
		item.className = "download-history-row";
		const label = document.createElement("span");
		label.className = "download-history-date";
		label.textContent = new Date(download.createdAt).toLocaleString();
		const button = createActionButton("Download again", async () => {
			try {
				await downloadFile(download.id);
				setStatus("CSV report downloaded.");
			} catch (error) {
				setStatus(error.message, true);
			}
		});
		button.classList.add("button-small");
		button.textContent = "";
		button.append(createSvgIcon("download"), document.createTextNode(" Download again"));
		item.append(label, document.createTextNode(" "), button);
		downloadHistory.append(item);
	});
	if (!result.downloads.length) {
		const empty = document.createElement("li");
		empty.className = "history-empty";
		empty.textContent = "Your downloaded reports will appear here.";
		downloadHistory.append(empty);
	}
}

downloadReportButton.addEventListener("click", async () => {
	if (!currentReportFilters) return;
	downloadReportButton.disabled = true;
	try {
		const result = await request("/api/premium/reports/download", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(currentReportFilters)
		});
		await downloadFile(result.data.id);
		await loadDownloadHistory();
		setStatus("CSV report downloaded.");
	} catch (error) {
		setStatus(error.message, true);
	} finally {
		downloadReportButton.disabled = false;
	}
});

function initializeReportFilters() {
	const today = new Date();
	const year = today.getFullYear();
	const month = String(today.getMonth() + 1).padStart(2, "0");
	const day = String(today.getDate()).padStart(2, "0");
	reportDate.value = `${year}-${month}-${day}`;
	reportMonth.value = `${year}-${month}`;
	reportYear.value = String(year);
	reportStart.value = `${year}-${month}-01`;
	reportEnd.value = `${year}-${month}-${day}`;
	setReportFieldVisibility();
}

async function beginPremiumPurchase() {
	buyPremiumButton.disabled = true;
	let orderId = null;
	let checkoutOpened = false;
	let paymentCompleted = false;
	let verificationInProgress = false;
	let failureReportPromise = null;

	function reportPaymentFailure(message) {
		if (!orderId || paymentCompleted) return Promise.resolve();
		if (!failureReportPromise) {
			failureReportPromise = (async () => {
				try {
					await request("/api/purchase/failed", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({ razorpay_order_id: orderId })
					});
					setStatus(message);
				} catch (error) {
					setStatus(`Could not update payment status: ${error.message}`, true);
				}
			})();
		}
		return failureReportPromise;
	}

	try {
		if (typeof window.Razorpay !== "function") {
			throw new Error("Razorpay Checkout could not be loaded. Please try again.");
		}

		const result = await request("/api/purchase/create-order", { method: "POST" });
		orderId = result.data.orderId;
		const checkout = new window.Razorpay({
			key: result.data.keyId,
			amount: result.data.amount,
			currency: result.data.currency,
			name: "Expense Tracker",
			description: "Premium account",
			order_id: result.data.orderId,
			prefill: { name: loggedInUser.name, email: loggedInUser.email },
			handler: async (payment) => {
				paymentCompleted = true;
				verificationInProgress = true;
				buyPremiumButton.disabled = true;
				try {
					const verification = await request("/api/purchase/verify", {
						method: "POST",
						headers: { "Content-Type": "application/json" },
						body: JSON.stringify({
							razorpay_order_id: payment.razorpay_order_id,
							razorpay_payment_id: payment.razorpay_payment_id,
							razorpay_signature: payment.razorpay_signature
						})
					});
					token = verification.data.token;
					localStorage.setItem(TOKEN_KEY, token);
					loggedInUser = verification.data.user;
					updatePremiumUI();
					setStatus("Premium activated successfully.");
					await loadDownloadHistory();
				} catch (error) {
					setStatus(`Payment verification failed: ${error.message}`, true);
				} finally {
					verificationInProgress = false;
					buyPremiumButton.disabled = false;
				}
			},
			modal: {
				ondismiss: async () => {
					if (!paymentCompleted) {
						await reportPaymentFailure("Payment cancelled. You are still logged in.");
					}
					if (!verificationInProgress) buyPremiumButton.disabled = false;
				}
			}
		});

		checkout.on("payment.failed", () => {
			reportPaymentFailure("Payment failed. You are still logged in.");
		});
		checkout.open();
		checkoutOpened = true;
	} catch (error) {
		if (orderId && !paymentCompleted) {
			await reportPaymentFailure("Payment could not be started. You are still logged in.");
		} else {
			setStatus(error.message, true);
		}
	} finally {
		if (!checkoutOpened) buyPremiumButton.disabled = false;
	}
}

buyPremiumButton.addEventListener("click", beginPremiumPurchase);
logoutButton.addEventListener("click", () => {
	localStorage.removeItem(TOKEN_KEY);
	window.location.replace("/login.html");
});

async function loadDashboard() {
	dashboardSkeletons.hidden = false;
	try {
		await loadProfile();
		await loadExpenses();
		if (loggedInUser.isPremium) await loadDownloadHistory();
	} catch (error) {
		setStatus(`Could not load your account: ${error.message}`, true);
	} finally {
		dashboardSkeletons.hidden = true;
	}
}

initializeReportFilters();
if (token) loadDashboard();
