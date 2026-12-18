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
const downloadHistory = document.querySelector("#download-history");

const API_URL = "/api/expenses";
const TOKEN_KEY = "expenseTrackerToken";
const PAGE_SIZE_KEY = "expenseTrackerRowsPerPage";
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

if (!token) window.location.replace("/login.html");

function setStatus(message, isError = false) {
	statusMessage.textContent = message;
	statusMessage.classList.toggle("error", isError);
}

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
	button.textContent = label;
	button.addEventListener("click", () => action());
	return button;
}

function updateTotal() {
	const cents = Math.round(Number(loggedInUser && loggedInUser.totalExpense || 0) * 100);
	totalExpenses.textContent = `Total expenses: ₹${(cents / 100).toFixed(2)}`;
}

function updatePremiumUI() {
	if (!loggedInUser) return;
	currentUser.textContent = `Logged in as ${loggedInUser.name}`;
	const isPremium = Boolean(loggedInUser.isPremium);
	premiumBadge.hidden = !isPremium;
	buyPremiumButton.hidden = isPremium;
	premiumTools.hidden = !isPremium;
	premiumOnlyHint.hidden = isPremium;
	updateTotal();
}

function renderExpenses() {
	expenseList.replaceChildren();

	expenses.forEach((expense) => {
		const item = document.createElement("li");
		const amount = document.createElement("span");
		const category = document.createElement("span");
		const description = document.createElement("span");
		amount.textContent = `₹${Number(expense.amount).toFixed(2)}`;
		category.textContent = expense.category;
		description.textContent = expense.description;
		item.append(
			amount,
			document.createTextNode(" - "),
			category,
			document.createTextNode(" - "),
			description,
			document.createTextNode(" ")
		);
		item.append(
			createActionButton("Delete Expense", async () => deleteExpense(expense.id)),
			createActionButton("Edit Expense", () => startEditing(expense.id))
		);
		expenseList.append(item);
	});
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
		button.textContent = String(page);
		button.setAttribute("aria-current", page === currentPage ? "page" : "false");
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
	submitButton.textContent = "Add Expense";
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
	submitButton.textContent = "Save Changes";
	cancelEditButton.hidden = false;
	amountInput.focus();
}

async function loadProfile() {
	const response = await request("/api/auth/me");
	loggedInUser = response.data;
	updatePremiumUI();
}

async function loadExpenses() {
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
		renderPagination();
		setStatus("");
	} catch (error) {
		setStatus(`Could not load expenses: ${error.message}`, true);
	}
}

async function reloadAfterExpenseChange() {
	await loadProfile();
	await loadExpenses();
}

async function deleteExpense(id) {
	try {
		await request(`${API_URL}/${id}`, { method: "DELETE" });
		if (editingId === id) clearInputs();
		await reloadAfterExpenseChange();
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
	try {
		const result = await request("/api/premium/leaderboard");
		leaderboardList.replaceChildren();
		result.leaderboard.forEach((entry) => {
			const item = document.createElement("li");
			item.textContent = `${entry.name} — ₹${Number(entry.totalExpense).toFixed(2)}`;
			leaderboardList.append(item);
		});
		leaderboardPanel.hidden = false;
	} catch (error) {
		setStatus(error.message, true);
	}
}

async function loadInsights() {
	try {
		const result = await request("/api/premium/insights");
		const insights = result.insights;
		const topCategory = insights.topCategory
			? `${insights.topCategory.category} (₹${Number(insights.topCategory.total).toFixed(2)})`
			: "No spending recorded this month";
		const monthChange = insights.monthOverMonthChangePercent === null
			? "No previous-month comparison is available."
			: `${insights.monthOverMonthChangePercent}% compared with last month.`;
		insightsSummary.textContent =
			`Top category: ${topCategory}. Average daily spend this month: ₹${Number(insights.averageDailySpend).toFixed(2)}. ${monthChange}`;
		insightsTips.replaceChildren();
		insights.savingTips.forEach((tip) => {
			const item = document.createElement("li");
			item.textContent = tip;
			insightsTips.append(item);
		});
		insightsPanel.hidden = false;
	} catch (error) {
		setStatus(error.message, true);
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
		`${report.startDate} through ${report.endDate} — Total: ₹${Number(report.total).toFixed(2)}`;
	reportIncomeExpense.textContent =
		`Income (Salary): ₹${Number(report.incomeTotal).toFixed(2)}; expenses: ₹${Number(report.expenseTotal).toFixed(2)}.`;
	reportCategories.replaceChildren();
	report.categoryTotals.forEach((entry) => {
		const item = document.createElement("li");
		item.textContent = `${entry.category}: ₹${Number(entry.total).toFixed(2)}`;
		reportCategories.append(item);
	});
	reportExpenses.replaceChildren();
	report.expenses.forEach((expense) => {
		const item = document.createElement("li");
		item.textContent =
			`${new Date(expense.created_at).toLocaleDateString()} — ${expense.category} — ${expense.description} — ₹${Number(expense.amount).toFixed(2)}`;
		reportExpenses.append(item);
	});
	reportResults.hidden = false;
	downloadReportButton.disabled = false;
}

reportType.addEventListener("change", setReportFieldVisibility);
reportForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	currentReportFilters = readReportFilters();
	downloadReportButton.disabled = true;
	try {
		const result = await request(`/api/premium/reports?${reportQuery(currentReportFilters)}`);
		renderReport(result.report);
	} catch (error) {
		setStatus(error.message, true);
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
		const label = document.createElement("span");
		label.textContent = new Date(download.createdAt).toLocaleString();
		const button = createActionButton("Download again", async () => {
			try {
				await downloadFile(download.id);
			} catch (error) {
				setStatus(error.message, true);
			}
		});
		item.append(label, document.createTextNode(" "), button);
		downloadHistory.append(item);
	});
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
	try {
		await loadProfile();
		await loadExpenses();
		if (loggedInUser.isPremium) await loadDownloadHistory();
	} catch (error) {
		setStatus(`Could not load your account: ${error.message}`, true);
	}
}

initializeReportFilters();
if (token) loadDashboard();
