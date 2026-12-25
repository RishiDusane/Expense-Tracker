require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { test } = require("node:test");
const { pool } = require("../db");
const { buildFinancialSummary } = require("../services/aiService");

process.env.JWT_SECRET = process.env.JWT_SECRET || "remaining-features-test-secret";
process.env.RAZORPAY_KEY_ID = "rzp_test_fixture";
process.env.RAZORPAY_KEY_SECRET = "test-signature-secret";

const state = {
	users: [],
	expenses: [],
	orders: [],
	passwordRequests: [],
	downloads: [],
	failTotalUpdate: false,
	failPremiumUpdate: false,
	failHealth: false
};

function resetState({ users = [], expenses = [], orders = [], passwordRequests = [] } = {}) {
	state.users = users;
	state.expenses = expenses;
	state.orders = orders;
	state.passwordRequests = passwordRequests;
	state.downloads = [];
	state.failTotalUpdate = false;
	state.failPremiumUpdate = false;
	state.failHealth = false;
}

function clone(value) {
	return JSON.parse(JSON.stringify(value));
}

function rowForUser(user) {
	return {
		id: user.id,
		name: user.name,
		email: user.email,
		isPremium: user.isPremium,
		totalExpense: user.totalExpense,
		createdAt: user.createdAt,
		updatedAt: user.updatedAt
	};
}

function publicExpense(item) {
	return {
		id: item.id,
		amount: item.amount,
		description: item.description,
		category: item.category,
		created_at: item.created_at
	};
}

pool.execute = async (query, values = []) => {
	if (query.includes("SELECT 1")) {
		if (state.failHealth) throw new Error("test database unavailable");
		return [[{ 1: 1 }], []];
	}

	if (query.includes("INSERT INTO users")) {
		const [name, email, password] = values;
		if (state.users.some((item) => item.email === email)) {
			const error = new Error("Duplicate email");
			error.code = "ER_DUP_ENTRY";
			throw error;
		}
		const id = state.users.reduce((max, item) => Math.max(max, item.id), 0) + 1;
		state.users.push({
			id,
			name,
			email,
			password,
			isPremium: 0,
			totalExpense: "0.00",
			createdAt: new Date().toISOString(),
			updatedAt: new Date().toISOString()
		});
		return [{ insertId: id }, []];
	}

	if (query.includes("SELECT name, totalExpense FROM users ORDER BY totalExpense DESC LIMIT 20")) {
		return [state.users
			.slice()
			.sort((left, right) => Number(right.totalExpense) - Number(left.totalExpense))
			.slice(0, 20)
			.map(({ name, totalExpense }) => ({ name, totalExpense })), []];
	}

	if (query.includes("SELECT id, name, email, isPremium, totalExpense, createdAt, updatedAt FROM users WHERE id = ?")) {
		const user = state.users.find((item) => item.id === values[0]);
		return [user ? [rowForUser(user)] : [], []];
	}

	if (query.includes("FROM users WHERE email = ?")) {
		const user = state.users.find((item) => item.email === values[0]);
		return [user ? [{
			id: user.id,
			name: user.name,
			email: user.email,
			password: user.password,
			isPremium: user.isPremium
		}] : [], []];
	}

	if (query.includes("UPDATE users SET totalExpense")) {
		if (state.failTotalUpdate) throw new Error("injected total update failure");
		const [delta, userId] = values;
		const user = state.users.find((item) => item.id === userId);
		if (!user) return [{ affectedRows: 0 }, []];
		const current = Math.round(Number(user.totalExpense) * 100);
		const change = Math.round(Number(delta) * 100);
		user.totalExpense = ((current + change) / 100).toFixed(2);
		return [{ affectedRows: 1 }, []];
	}

	if (query.includes("UPDATE users SET isPremium = TRUE")) {
		if (state.failPremiumUpdate) throw new Error("injected premium update failure");
		const user = state.users.find((item) => item.id === values[0]);
		if (!user) return [{ affectedRows: 0 }, []];
		user.isPremium = 1;
		return [{ affectedRows: 1 }, []];
	}

	if (query.includes("UPDATE users SET password = ? WHERE id = ?")) {
		const [password, userId] = values;
		const user = state.users.find((item) => item.id === userId);
		if (!user) return [{ affectedRows: 0 }, []];
		user.password = password;
		return [{ affectedRows: 1 }, []];
	}

	if (query.includes("SELECT id, userId, expiresAt FROM forgot_password_requests")) {
		const request = state.passwordRequests.find((item) =>
			item.id === values[0] && item.isActive && new Date(item.expiresAt) > new Date()
		);
		return [request ? [{ ...request }] : [], []];
	}

	if (query.includes("INSERT INTO forgot_password_requests")) {
		const [id, userId] = values;
		state.passwordRequests.push({
			id,
			userId,
			isActive: true,
			expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString()
		});
		return [{ affectedRows: 1 }, []];
	}

	if (query.includes("UPDATE forgot_password_requests SET isActive = FALSE")) {
		const request = state.passwordRequests.find((item) =>
			item.id === values[0] && item.isActive && new Date(item.expiresAt) > new Date()
		);
		if (request) request.isActive = false;
		return [{ affectedRows: request ? 1 : 0 }, []];
	}

	if (query.includes("SELECT category, SUM(amount) AS total") && query.includes("created_at >= DATE_FORMAT")) {
		const currentMonth = new Date().toISOString().slice(0, 7);
		const totals = new Map();
		for (const expense of state.expenses) {
			if (expense.userId !== values[0] || expense.category === "Salary" ||
				new Date(expense.created_at).toISOString().slice(0, 7) !== currentMonth) continue;
			totals.set(expense.category, (totals.get(expense.category) || 0) + Number(expense.amount));
		}
		return [[...totals].map(([category, total]) => ({ category, total }))
			.sort((left, right) => right.total - left.total), []];
	}

	if (query.includes("COALESCE(SUM(CASE") && query.includes("AS currentMonth")) {
		const currentMonth = new Date().toISOString().slice(0, 7);
		const previousDate = new Date();
		previousDate.setUTCMonth(previousDate.getUTCMonth() - 1);
		const previousMonth = previousDate.toISOString().slice(0, 7);
		const rows = state.expenses.filter((item) => item.userId === values[0]);
		return [[{
			daysElapsed: new Date().getDate(),
			currentMonth: rows
				.filter((item) => item.category !== "Salary" &&
					new Date(item.created_at).toISOString().slice(0, 7) === currentMonth)
				.reduce((sum, item) => sum + Number(item.amount), 0),
			previousMonth: rows
				.filter((item) => item.category !== "Salary" &&
					new Date(item.created_at).toISOString().slice(0, 7) === previousMonth)
				.reduce((sum, item) => sum + Number(item.amount), 0)
		}], []];
	}

	if (query.includes("SELECT id, amount, description, category, created_at FROM Expense WHERE userId = ? AND created_at >= ? AND created_at < ?")) {
		const [userId, start, end] = values;
		return [state.expenses.filter((item) =>
			item.userId === userId && new Date(item.created_at) >= new Date(start) && new Date(item.created_at) < new Date(end)
		).sort((left, right) => new Date(right.created_at) - new Date(left.created_at)).map(publicExpense), []];
	}

	if (query.includes("SELECT category, SUM(amount) AS total FROM Expense WHERE userId = ? AND created_at >= ? AND created_at < ?")) {
		const [userId, start, end] = values;
		const totals = new Map();
		for (const expense of state.expenses) {
			if (expense.userId !== userId || new Date(expense.created_at) < new Date(start) ||
				new Date(expense.created_at) >= new Date(end)) continue;
			totals.set(expense.category, (totals.get(expense.category) || 0) + Number(expense.amount));
		}
		return [[...totals].map(([category, total]) => ({ category, total })), []];
	}

	if (query.includes("SELECT COALESCE(SUM(amount), 0) AS total FROM Expense WHERE userId = ?")) {
		const [userId, start, end] = values;
		const total = state.expenses
			.filter((item) => item.userId === userId && new Date(item.created_at) >= new Date(start) &&
				new Date(item.created_at) < new Date(end))
			.reduce((sum, item) => sum + Number(item.amount), 0);
		return [[{ total }], []];
	}

	if (query.includes("INSERT INTO files_downloaded")) {
		const [userId, fileName] = values;
		const id = state.downloads.length + 1;
		state.downloads.push({ id, userId, fileName, createdAt: new Date().toISOString() });
		return [{ insertId: id }, []];
	}

	if (query.includes("SELECT id, fileName, createdAt FROM files_downloaded WHERE userId = ? ORDER BY")) {
		return [state.downloads.filter((item) => item.userId === values[0]), []];
	}

	if (query.includes("SELECT id, fileName, createdAt FROM files_downloaded WHERE id = ? AND userId = ?")) {
		const item = state.downloads.find((download) => download.id === values[0] && download.userId === values[1]);
		return [item ? [item] : [], []];
	}

	if (query.includes("SELECT COUNT(*) AS total FROM Expense WHERE userId = ?")) {
		return [[{ total: state.expenses.filter((item) => item.userId === values[0]).length }], []];
	}

	if (query.includes("FROM Expense WHERE userId = ? ORDER BY id DESC LIMIT ? OFFSET ?")) {
		const [userId, limit, offset] = values;
		return [state.expenses.filter((item) => item.userId === userId)
			.sort((left, right) => right.id - left.id)
			.slice(offset, offset + limit)
			.map(publicExpense), []];
	}

	if (query.includes("FROM Expense WHERE userId = ? ORDER BY id DESC")) {
		return [state.expenses.filter((item) => item.userId === values[0])
			.sort((left, right) => right.id - left.id)
			.map(publicExpense), []];
	}

	if (query.startsWith("SELECT") && query.includes("FROM Expense WHERE id = ? AND userId = ?")) {
		const item = state.expenses.find((expense) => expense.id === values[0] && expense.userId === values[1]);
		return [item ? [item] : [], []];
	}

	if (query.includes("INSERT INTO Expense")) {
		const [userId, amount, description, category] = values;
		const id = state.expenses.reduce((max, item) => Math.max(max, item.id), 0) + 1;
		state.expenses.push({ id, userId, amount: String(amount), description, category, created_at: new Date() });
		return [{ insertId: id }, []];
	}

	if (query.includes("UPDATE Expense SET amount")) {
		const [amount, description, category, id, userId] = values;
		const item = state.expenses.find((expense) => expense.id === id && expense.userId === userId);
		if (item) Object.assign(item, { amount: String(amount), description, category });
		return [{ affectedRows: item ? 1 : 0 }, []];
	}

	if (query.includes("DELETE FROM Expense")) {
		const [id, userId] = values;
		const previousLength = state.expenses.length;
		state.expenses = state.expenses.filter((item) => item.id !== id || item.userId !== userId);
		return [{ affectedRows: previousLength - state.expenses.length }, []];
	}

	if (query.includes("UPDATE orders SET status = 'SUCCESSFUL'")) {
		const [paymentId, orderId, userId] = values;
		const order = state.orders.find((item) =>
			item.orderId === orderId && item.userId === userId && item.status !== "SUCCESSFUL"
		);
		if (order) Object.assign(order, { status: "SUCCESSFUL", paymentId });
		return [{ affectedRows: order ? 1 : 0 }, []];
	}

	if (query.includes("FROM orders WHERE orderId = ? AND userId = ?")) {
		const order = state.orders.find((item) => item.orderId === values[0] && item.userId === values[1]);
		return [order ? [{ ...order }] : [], []];
	}

	throw new Error(`Unexpected SQL in feature test: ${query}`);
};

pool.getConnection = async () => {
	let snapshot;
	return {
		execute: (...args) => pool.execute(...args),
		beginTransaction: async () => {
			snapshot = {
				users: clone(state.users),
				expenses: clone(state.expenses),
				orders: clone(state.orders)
			};
		},
		commit: async () => { snapshot = null; },
		rollback: async () => {
			if (snapshot) {
				state.users = snapshot.users;
				state.expenses = snapshot.expenses;
				state.orders = snapshot.orders;
			}
		},
		release: () => {}
	};
};

const { app } = require("../server");
const emailService = require("../services/emailService");

function makeUser(id, isPremium = 0, totalExpense = "0.00") {
	return {
		id,
		name: `User ${id}`,
		email: `user${id}@example.com`,
		password: "old-password-hash",
		isPremium,
		totalExpense,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString()
	};
}

function createExpense(id, userId, amount, description, category, createdAt = new Date()) {
	return { id, userId, amount: String(amount), description, category, created_at: createdAt };
}

test("welcome email delivery failure does not fail registration", async (t) => {
	resetState();
	const previousSend = emailService.sendWelcomeEmail;
	emailService.sendWelcomeEmail = async () => {
		throw new Error("injected SMTP failure");
	};
	t.after(() => { emailService.sendWelcomeEmail = previousSend; });
	const baseUrl = await startTestServer(t);
	const response = await requestJson(`${baseUrl}/api/auth/signup`, {
		method: "POST",
		body: {
			name: "New User",
			email: "new-user@example.com",
			password: "valid-password-123",
			confirmPassword: "valid-password-123"
		}
	});
	assert.equal(response.status, 201);
	assert.equal(state.users.length, 1);
});

function tokenFor(user) {
	return jwt.sign(
		{ id: user.id, email: user.email, isPremium: Boolean(user.isPremium) },
		process.env.JWT_SECRET,
		{ expiresIn: "1h" }
	);
}

async function startTestServer(t) {
	const server = app.listen(0, "127.0.0.1");
	const { once } = require("node:events");
	await once(server, "listening");
	t.after(() => new Promise((resolve, reject) => {
		server.close((error) => error ? reject(error) : resolve());
	}));
	return `http://127.0.0.1:${server.address().port}`;
}

async function requestJson(url, { method = "GET", token, body } = {}) {
	const headers = {};
	if (token) headers.Authorization = `Bearer ${token}`;
	if (body !== undefined) headers["Content-Type"] = "application/json";
	return fetch(url, {
		method,
		headers,
		body: body === undefined ? undefined : JSON.stringify(body)
	});
}

test("category suggestions are local, case-insensitive, and paginated expenses remain user-scoped", async (t) => {
	const firstUser = makeUser(1);
	const secondUser = makeUser(2);
	resetState({
		users: [firstUser, secondUser],
		expenses: [
			...Array.from({ length: 6 }, (_, index) =>
				createExpense(index + 1, 1, index + 1, `Item ${index + 1}`, "Other")),
			createExpense(7, 2, 99, "Private item", "Other")
		]
	});
	const baseUrl = await startTestServer(t);
	const firstToken = tokenFor(firstUser);

	const suggestion = await requestJson(`${baseUrl}/api/expenses/suggest-category`, {
		method: "POST",
		token: firstToken,
		body: { description: "Lunch with a friend" }
	});
	assert.deepEqual(await suggestion.json(), { category: "Food" });
	const unknownSuggestion = await requestJson(`${baseUrl}/api/expenses/suggest-category`, {
		method: "POST",
		token: firstToken,
		body: { description: "miscellaneous payment" }
	});
	assert.deepEqual(await unknownSuggestion.json(), { category: "Other" });

	const page = await requestJson(`${baseUrl}/api/expenses?page=2&limit=5`, { token: firstToken });
	assert.equal(page.status, 200);
	const pageData = await page.json();
	assert.deepEqual({
		currentPage: pageData.currentPage,
		hasNextPage: pageData.hasNextPage,
		hasPreviousPage: pageData.hasPreviousPage,
		nextPage: pageData.nextPage,
		previousPage: pageData.previousPage,
		lastPage: pageData.lastPage,
		total: pageData.total
	}, {
		currentPage: 2,
		hasNextPage: false,
		hasPreviousPage: true,
		nextPage: null,
		previousPage: 1,
		lastPage: 2,
		total: 6
	});
	assert.equal(pageData.expenses.length, 1);
	assert.equal(pageData.expenses[0].userId, undefined);
	assert.equal((await requestJson(`${baseUrl}/api/expenses?limit=7`, { token: firstToken })).status, 400);
	assert.equal((await requestJson(`${baseUrl}/api/expenses?page=0`, { token: firstToken })).status, 400);
	const beyondLastPage = await requestJson(`${baseUrl}/api/expenses?page=20&limit=5`, {
		token: firstToken
	});
	assert.equal((await beyondLastPage.json()).currentPage, 2);
	const otherUserPage = await requestJson(`${baseUrl}/api/expenses`, { token: tokenFor(secondUser) });
	const otherUserData = await otherUserPage.json();
	assert.equal(otherUserData.total, 1);
	assert.equal(otherUserData.expenses[0].description, "Private item");
});

test("report filters validate and produce exclusive SQL date boundaries", () => {
	const { resolveReportRange } = require("../services/premiumService");
	assert.deepEqual(resolveReportRange({ type: "daily", date: "2024-02-29" }), {
		type: "daily",
		start: "2024-02-29",
		endExclusive: "2024-03-01"
	});
	assert.deepEqual(resolveReportRange({ type: "monthly", date: "2024-12" }), {
		type: "monthly",
		start: "2024-12-01",
		endExclusive: "2025-01-01"
	});
	assert.deepEqual(resolveReportRange({ type: "yearly", date: "2024" }), {
		type: "yearly",
		start: "2024-01-01",
		endExclusive: "2025-01-01"
	});
	assert.deepEqual(resolveReportRange({
		type: "range",
		startDate: "2024-01-01",
		endDate: "2024-01-31"
	}), {
		type: "range",
		start: "2024-01-01",
		endExclusive: "2024-02-01"
	});
	assert.ok(resolveReportRange({ type: "daily", date: "2023-02-29" }).error);
	assert.ok(resolveReportRange({
		type: "range",
		startDate: "2024-02-01",
		endDate: "2024-01-31"
	}).error);
});

test("premium routes protect access, return private-data-free leaderboard, insights, and scoped reports", async (t) => {
	const premiumUser = makeUser(10, 1, "25.00");
	const basicUser = makeUser(11, 0, "500.00");
	const otherPremiumUser = makeUser(12, 1, "0.00");
	const currentDate = new Date();
	const previousMonth = new Date(currentDate);
	previousMonth.setUTCMonth(previousMonth.getUTCMonth() - 1);
	resetState({
		users: [premiumUser, basicUser, otherPremiumUser],
		expenses: [
			createExpense(1, 10, "12.50", "=1+1", "Food", currentDate),
			createExpense(2, 10, "12.50", "Salary", "Salary", currentDate),
			createExpense(3, 10, "10.00", "Last month", "Travel", previousMonth),
			createExpense(4, 11, "500.00", "Not yours", "Other", currentDate)
		]
	});
	const baseUrl = await startTestServer(t);
	const premiumToken = tokenFor(premiumUser);
	const basicToken = tokenFor(basicUser);

	assert.equal((await requestJson(`${baseUrl}/api/premium/leaderboard`, { token: basicToken })).status, 403);
	assert.equal((await requestJson(`${baseUrl}/api/premium/insights`, { token: basicToken })).status, 403);
	assert.equal((await requestJson(`${baseUrl}/api/premium/reports?type=daily&date=2026-01-01`, {
		token: basicToken
	})).status, 403);

	const leaderboardResponse = await requestJson(`${baseUrl}/api/premium/leaderboard`, { token: premiumToken });
	assert.equal(leaderboardResponse.status, 200);
	const leaderboard = (await leaderboardResponse.json()).leaderboard;
	assert.equal(leaderboard[0].name, "User 11");
	assert.deepEqual(Object.keys(leaderboard[0]).sort(), ["name", "rank", "totalExpense"]);
	assert.equal(JSON.stringify(leaderboard).includes("user11@example.com"), false);
	assert.equal(JSON.stringify(leaderboard).includes('"id"'), false);

	const insightsResponse = await requestJson(`${baseUrl}/api/premium/insights`, { token: premiumToken });
	assert.equal(insightsResponse.status, 200);
	const insights = (await insightsResponse.json()).insights;
	assert.equal(insights.topCategory.category, "Food");
	assert.equal(insights.monthOverMonthChangePercent, 25);
	assert.equal(insights.savingTips.length, 3);
	assert.equal(typeof insights.averageDailySpend, "number");

	const date = currentDate.toISOString().slice(0, 10);
	const reportResponse = await requestJson(
		`${baseUrl}/api/premium/reports?type=daily&date=${date}`,
		{ token: premiumToken }
	);
	assert.equal(reportResponse.status, 200);
	const report = (await reportResponse.json()).report;
	assert.equal(report.expenses.length, 2);
	assert.equal(report.total, 25);
	assert.equal(report.incomeTotal, 12.5);
	assert.equal(report.expenseTotal, 12.5);
	assert.equal(report.expenses.some((item) => item.description === "Not yours"), false);

	const downloadResponse = await requestJson(`${baseUrl}/api/premium/reports/download`, {
		method: "POST",
		token: premiumToken,
		body: { type: "daily", date }
	});
	assert.equal(downloadResponse.status, 201);
	const download = (await downloadResponse.json()).data;
	assert.match(download.fileName, /^[a-f0-9]{64}\.csv$/);
	const filePath = path.join(__dirname, "..", "reports", download.fileName);
	t.after(async () => {
		await fs.unlink(filePath).catch(() => {});
	});
	const csv = await fs.readFile(filePath, "utf8");
	assert.match(csv, /"'=1\+1"/);

	const historyResponse = await requestJson(`${baseUrl}/api/premium/reports/downloads`, { token: premiumToken });
	assert.equal((await historyResponse.json()).downloads.length, 1);
	assert.equal((await requestJson(`${baseUrl}/api/premium/reports/download/${download.id}`, {
		token: basicToken
	})).status, 403);
	assert.equal((await requestJson(`${baseUrl}/api/premium/reports/download/${download.id}`, {
		token: tokenFor(otherPremiumUser)
	})).status, 404);
	assert.equal((await (await requestJson(`${baseUrl}/api/premium/reports/downloads`, {
		token: tokenFor(otherPremiumUser)
	})).json()).downloads.length, 0);
});

test("expense and payment transactions roll back earlier writes if the second write fails", async (t) => {
	const user = makeUser(20);
	resetState({ users: [user] });
	const baseUrl = await startTestServer(t);
	const token = tokenFor(user);
	state.failTotalUpdate = true;
	const createResponse = await requestJson(`${baseUrl}/api/expenses`, {
		method: "POST",
		token,
		body: { amount: 12.5, description: "Rollback", category: "Food" }
	});
	assert.equal(createResponse.status, 500);
	assert.equal(state.expenses.length, 0);
	assert.equal(state.users[0].totalExpense, "0.00");
	state.failTotalUpdate = false;

	const successfulCreate = await requestJson(`${baseUrl}/api/expenses`, {
		method: "POST",
		token,
		body: { amount: 12.5, description: "Rollback update", category: "Food" }
	});
	assert.equal(successfulCreate.status, 201);
	state.failTotalUpdate = true;
	const updateResponse = await requestJson(`${baseUrl}/api/expenses/1`, {
		method: "PUT",
		token,
		body: { amount: 20, description: "Updated", category: "Food" }
	});
	assert.equal(updateResponse.status, 500);
	assert.equal(state.expenses[0].amount, "12.50");
	assert.equal(state.users[0].totalExpense, "12.50");
	const deleteResponse = await requestJson(`${baseUrl}/api/expenses/1`, {
		method: "DELETE",
		token
	});
	assert.equal(deleteResponse.status, 500);
	assert.equal(state.expenses.length, 1);
	assert.equal(state.users[0].totalExpense, "12.50");
	state.failTotalUpdate = false;

	state.orders.push({
		id: 1,
		orderId: "order_test_rollback",
		paymentId: null,
		status: "PENDING",
		userId: user.id
	});
	state.failPremiumUpdate = true;
	const paymentId = "pay_test_rollback";
	const signature = crypto.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
		.update(`order_test_rollback|${paymentId}`)
		.digest("hex");
	const verifyResponse = await requestJson(`${baseUrl}/api/purchase/verify`, {
		method: "POST",
		token,
		body: {
			razorpay_order_id: "order_test_rollback",
			razorpay_payment_id: paymentId,
			razorpay_signature: signature
		}
	});
	assert.equal(verifyResponse.status, 500);
	assert.equal(state.orders[0].status, "PENDING");
	assert.equal(state.users[0].isPremium, 0);
});

test("forgot/reset password gives a generic response and enforces expiry and one-time use", async (t) => {
	const user = makeUser(30);
	resetState({ users: [user] });
	const sentMessages = [];
	const previousSend = emailService.sendPasswordResetEmail;
	emailService.sendPasswordResetEmail = async (email, link) => sentMessages.push({ email, link });
	const previousNotice = emailService.sendPasswordChangedEmail;
	emailService.sendPasswordChangedEmail = async () => {
		throw new Error("injected SMTP failure");
	};
	t.after(() => {
		emailService.sendPasswordResetEmail = previousSend;
		emailService.sendPasswordChangedEmail = previousNotice;
	});
	const baseUrl = await startTestServer(t);

	const knownResponse = await requestJson(`${baseUrl}/api/password/forgot`, {
		method: "POST",
		body: { email: user.email }
	});
	const knownBody = await knownResponse.json();
	assert.equal(knownResponse.status, 200);
	assert.match(knownBody.message, /If an account exists/);
	assert.equal(sentMessages.length, 1);
	const resetId = sentMessages[0].link.split("/").pop();
	assert.match(resetId, /^[A-Za-z0-9_-]{43}$/);
	assert.match(state.passwordRequests[0].id, /^[a-f0-9]{36}$/);
	assert.notEqual(state.passwordRequests[0].id, resetId);

	const unknownResponse = await requestJson(`${baseUrl}/api/password/forgot`, {
		method: "POST",
		body: { email: "missing@example.com" }
	});
	assert.deepEqual(await unknownResponse.json(), knownBody);
	assert.equal(sentMessages.length, 1);
	assert.equal((await fetch(`${baseUrl}/api/password/reset/not-a-uuid`)).status, 400);
	assert.equal((await fetch(`${baseUrl}/api/password/reset/${resetId}`, {
		redirect: "manual"
	})).status, 302);

	const mismatchedResponse = await requestJson(`${baseUrl}/api/password/reset/${resetId}`, {
		method: "POST",
		body: { password: "new-password-123", confirmPassword: "different-password" }
	});
	assert.equal(mismatchedResponse.status, 400);
	const weakResponse = await requestJson(`${baseUrl}/api/password/reset/${resetId}`, {
		method: "POST",
		body: { password: "short", confirmPassword: "short" }
	});
	assert.equal(weakResponse.status, 400);
	const resetResponse = await requestJson(`${baseUrl}/api/password/reset/${resetId}`, {
		method: "POST",
		body: { password: "new-password-123", confirmPassword: "new-password-123" }
	});
	assert.equal(resetResponse.status, 200);
	assert.equal(JSON.stringify(await resetResponse.json()).includes("new-password-123"), false);
	assert.equal(await bcrypt.compare("new-password-123", state.users[0].password), true);
	assert.equal(state.passwordRequests[0].isActive, false);
	assert.equal((await requestJson(`${baseUrl}/api/password/reset/${resetId}`, {
		method: "POST",
		body: { password: "another-password", confirmPassword: "another-password" }
	})).status, 400);

	const expiredId = "5ad592d2-59e4-4fa2-941e-c33d5403f130";
	state.passwordRequests.push({
		id: expiredId,
		userId: user.id,
		isActive: true,
		expiresAt: new Date(Date.now() - 1000).toISOString()
	});
	assert.equal((await fetch(`${baseUrl}/api/password/reset/${expiredId}`)).status, 400);
	assert.equal((await requestJson(`${baseUrl}/api/password/reset/not-a-uuid`, {
		method: "POST",
		body: { password: "new-password-123", confirmPassword: "new-password-123" }
	})).status, 400);
});

test("premium report email uses the authenticated account and is rate limited", async (t) => {
	const premiumUser = makeUser(70, 1);
	const freeUser = makeUser(71, 0);
	resetState({
		users: [premiumUser, freeUser],
		expenses: [createExpense(1, premiumUser.id, 20, "Meal", "Food")]
	});
	const sentEmails = [];
	const previousSend = emailService.sendExpenseReportEmail;
	emailService.sendExpenseReportEmail = async (...args) => sentEmails.push(args);
	t.after(() => { emailService.sendExpenseReportEmail = previousSend; });
	const baseUrl = await startTestServer(t);
	const filters = {
		type: "monthly",
		date: new Date().toISOString().slice(0, 7),
		email: "attacker@example.com"
	};

	const denied = await requestJson(`${baseUrl}/api/premium/reports/email`, {
		method: "POST",
		token: tokenFor(freeUser),
		body: filters
	});
	assert.equal(denied.status, 403);

	for (let attempt = 0; attempt < 3; attempt += 1) {
		const response = await requestJson(`${baseUrl}/api/premium/reports/email`, {
			method: "POST",
			token: tokenFor(premiumUser),
			body: filters
		});
		assert.equal(response.status, 200);
	}
	const limited = await requestJson(`${baseUrl}/api/premium/reports/email`, {
		method: "POST",
		token: tokenFor(premiumUser),
		body: filters
	});
	assert.equal(limited.status, 429);
	assert.equal(sentEmails.length, 3);
	assert.equal(sentEmails[0][0], premiumUser.email);
	assert.equal(sentEmails[0][1].total, 20);
	assert.match(sentEmails[0][2], /Meal/);
});

test("FinBot requires authentication and validates chat input", async (t) => {
	const now = new Date();
	const currentExpense = createExpense(1, 1, 125.50, "Groceries", "Food", now);
	const privateExpense = createExpense(2, 2, 9999, "Private purchase", "Shopping", now);
	resetState({ users: [makeUser(1), makeUser(2)], expenses: [currentExpense, privateExpense] });
	const baseUrl = await startTestServer(t);
	const unauthenticated = await fetch(`${baseUrl}/api/chat`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ message: "How much did I spend?" })
	});
	assert.equal(unauthenticated.status, 401);

	const user = makeUser(1);
	const token = tokenFor(user);
	const empty = await requestJson(`${baseUrl}/api/chat`, {
		method: "POST",
		token,
		body: { message: "   " }
	});
	assert.equal(empty.status, 400);

	const tooLong = await requestJson(`${baseUrl}/api/chat`, {
		method: "POST",
		token,
		body: { message: "x".repeat(1001) }
	});
	assert.equal(tooLong.status, 400);

	const summary = await buildFinancialSummary(1);
	assert.equal(summary.currentMonthTotal, 125.5);
	assert.equal(summary.recentTransactions.length, 1);
	assert.equal(summary.recentTransactions[0].description, "Groceries");

	const previousKey = process.env.GROQ_API_KEY;
	process.env.GROQ_API_KEY = "";
	try {
		const unavailable = await requestJson(`${baseUrl}/api/chat`, {
			method: "POST",
			token,
			body: { message: "Give me a monthly spending summary." }
		});
		assert.equal(unavailable.status, 503);
		assert.equal(typeof (await unavailable.json()).error, "string");
	} finally {
		process.env.GROQ_API_KEY = previousKey;
	}
});

test("health reports database availability", async (t) => {
	resetState();
	const baseUrl = await startTestServer(t);
	const healthy = await fetch(`${baseUrl}/health`);
	assert.equal(healthy.status, 200);
	assert.deepEqual(await healthy.json(), { success: true, status: "ok" });
	state.failHealth = true;
	const unavailable = await fetch(`${baseUrl}/health`);
	assert.equal(unavailable.status, 503);
	assert.deepEqual(await unavailable.json(), { success: false, status: "unavailable" });
});

test("migration runner records versions and skips applied scripts on repeat runs", async (t) => {
	const { runMigrations } = require("../migrations/runner");
	const directory = await fs.mkdtemp(path.join(os.tmpdir(), "expense-migrations-"));
	t.after(() => fs.rm(directory, { recursive: true, force: true }));
	await fs.writeFile(path.join(directory, "001_first.up.sql"), "CREATE TABLE first_table (id INT);");
	await fs.writeFile(path.join(directory, "002_second.up.sql"), "CREATE TABLE second_table (id INT);");
	const applied = new Set();
	const statements = [];
	const fakePool = {
		async execute(query, values = []) {
			if (query.includes("SELECT migrationName FROM schema_migrations")) {
				return [[...applied].map((migrationName) => ({ migrationName })), []];
			}
			if (query.includes("SELECT COUNT(*) AS orphanCount FROM Expense")) {
				return [[{ orphanCount: 0 }], []];
			}
			return [{ affectedRows: 0 }, []];
		},
		async getConnection() {
			return {
				async query(statement) { statements.push(statement); },
				async execute(_query, values) {
					applied.add(values[0]);
					return [{ affectedRows: 1 }, []];
				},
				release() {}
			};
		}
	};

	await runMigrations(fakePool, directory);
	await runMigrations(fakePool, directory);
	assert.equal(statements.length, 2);
	assert.equal(applied.size, 2);
});
