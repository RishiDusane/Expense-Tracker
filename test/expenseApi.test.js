const assert = require("node:assert/strict");
const { once } = require("node:events");
const { test } = require("node:test");
const { pool } = require("../db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { assertJwtConfig } = require("../config/jwt");
const { assertRazorpayConfig } = require("../config/razorpay");
const razorpayGateway = require("../services/razorpayGateway");
const requirePremium = require("../middleware/requirePremium");

let expenses = [];
let nextId = 1;
let users = [];
let nextUserId = 1;
let orders = [];
let premiumUpdateCount = 0;
let successfulOrderUpdateCount = 0;

function decimalToCents(value) {
	const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
	assert.ok(match, `Invalid test decimal: ${value}`);
	const cents = BigInt(match[2]) * 100n + BigInt((match[3] || "").padEnd(2, "0") || "0");
	return match[1] ? -cents : cents;
}

function centsToDecimal(cents) {
	const negative = cents < 0n;
	const absolute = negative ? -cents : cents;
	return `${negative ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}

pool.execute = async (query, values = []) => {
	if (query.includes("INSERT INTO users")) {
		const [name, email, password] = values;
		if (users.some((user) => user.email === email)) {
			const error = new Error("Duplicate email");
			error.code = "ER_DUP_ENTRY";
			throw error;
		}
		const id = nextUserId++;
		users.push({ id, name, email, password, isPremium: 0, totalExpense: "0.00" });
		return [{ insertId: id }, []];
	}

	if (query.includes("FROM users WHERE id = ?")) {
		const user = users.find((item) => item.id === values[0]);
		return [user ? [{
			id: user.id,
			name: user.name,
			email: user.email,
			isPremium: user.isPremium,
			totalExpense: user.totalExpense
		}] : [], []];
	}

	if (query.includes("UPDATE users SET totalExpense")) {
		const [delta, userId] = values;
		const user = users.find((item) => item.id === userId);
		if (!user) return [{ affectedRows: 0 }, []];
		user.totalExpense = centsToDecimal(
			decimalToCents(user.totalExpense) + decimalToCents(delta)
		);
		return [{ affectedRows: 1 }, []];
	}

	if (query.includes("UPDATE users SET isPremium = TRUE")) {
		const user = users.find((item) => item.id === values[0]);
		if (!user) return [{ affectedRows: 0 }, []];
		user.isPremium = 1;
		premiumUpdateCount += 1;
		return [{ affectedRows: 1 }, []];
	}

	if (query.includes("FROM users WHERE email = ?")) {
		const user = users.find((item) => item.email === values[0]);
		return [user ? [{
			id: user.id,
			name: user.name,
			email: user.email,
			password: user.password,
			isPremium: user.isPremium,
			totalExpense: user.totalExpense
		}] : [], []];
	}

	if (query.includes("INSERT INTO orders")) {
		const [orderId, amount, currency, userId] = values;
		orders.push({
			id: orders.length + 1,
			orderId,
			paymentId: null,
			amount,
			currency,
			status: "PENDING",
			userId
		});
		return [{ insertId: orders.length }, []];
	}

	if (query.includes("FROM orders WHERE orderId = ? AND userId = ?")) {
		const order = orders.find(
			(item) => item.orderId === values[0] && item.userId === values[1]
		);
		return [order ? [{ ...order }] : [], []];
	}

	if (query.includes("UPDATE orders SET status = 'FAILED'")) {
		const order = orders.find(
			(item) => item.orderId === values[0] &&
				item.userId === values[1] &&
				item.status === "PENDING"
		);
		if (order) order.status = "FAILED";
		return [{ affectedRows: order ? 1 : 0 }, []];
	}

	if (query.includes("UPDATE orders SET status = 'SUCCESSFUL'")) {
		const [paymentId, orderId, userId] = values;
		const order = orders.find(
			(item) => item.orderId === orderId &&
				item.userId === userId &&
				item.status !== "SUCCESSFUL"
		);
		if (order) {
			Object.assign(order, { status: "SUCCESSFUL", paymentId });
			successfulOrderUpdateCount += 1;
		}
		return [{ affectedRows: order ? 1 : 0 }, []];
	}

	if (query.includes("SELECT COUNT(*) AS total FROM Expense WHERE userId = ?")) {
		return [[{ total: expenses.filter((item) => item.userId === values[0]).length }], []];
	}

	if (query.includes("FROM Expense WHERE userId = ? ORDER BY id DESC LIMIT ? OFFSET ?")) {
		const [userId, limit, offset] = values;
		const rows = expenses
			.filter((item) => item.userId === userId)
			.sort((left, right) => right.id - left.id)
			.slice(offset, offset + limit);
		return [rows, []];
	}

	if (query.includes("FROM Expense WHERE userId = ? ORDER BY id DESC")) {
		return [[...expenses]
			.filter((item) => item.userId === values[0])
			.sort((left, right) => right.id - left.id), []];
	}

	if (query.includes("INSERT INTO Expense")) {
		const [userId, amount, description, category] = values;
		const id = nextId++;
		expenses.push({
			id,
			userId,
			amount: String(amount),
			description,
			category,
			created_at: new Date()
		});
		return [{ insertId: id }, []];
	}

	if (query.includes("UPDATE Expense")) {
		const [amount, description, category, id, userId] = values;
		const expense = expenses.find((item) => item.id === id && item.userId === userId);
		if (expense) Object.assign(expense, { amount: String(amount), description, category });
		return [{ affectedRows: expense ? 1 : 0 }, []];
	}

	if (query.includes("DELETE FROM Expense")) {
		const [id, userId] = values;
		const previousLength = expenses.length;
		expenses = expenses.filter((item) => item.id !== id || item.userId !== userId);
		return [{ affectedRows: previousLength - expenses.length }, []];
	}

	if (query.includes("FROM Expense WHERE id = ? AND userId = ?")) {
		const expense = expenses.find((item) => item.id === values[0] && item.userId === values[1]);
		return [expense ? [{ ...expense }] : [], []];
	}

	if (query.includes("ORDER BY id DESC")) {
		return [[...expenses].sort((left, right) => right.id - left.id), []];
	}

	throw new Error(`Unexpected SQL in API test: ${query}`);
};

pool.getConnection = async () => ({
	execute: (...args) => pool.execute(...args),
	beginTransaction: async () => {},
	commit: async () => {},
	rollback: async () => {},
	release: () => {}
});

const { app } = require("../server");

function startTestServer(t) {
	const server = app.listen(0, "127.0.0.1");
	return once(server, "listening").then(() => {
		t.after(() => new Promise((resolve, reject) => {
			server.close((error) => error ? reject(error) : resolve());
		}));
		return `http://127.0.0.1:${server.address().port}`;
	});
}

function useTestRazorpayConfig(t, pricePaise) {
	const oldValues = {
		keyId: process.env.RAZORPAY_KEY_ID,
		keySecret: process.env.RAZORPAY_KEY_SECRET,
		price: process.env.PREMIUM_PRICE_PAISE
	};
	process.env.RAZORPAY_KEY_ID = "rzp_test_fixture";
	process.env.RAZORPAY_KEY_SECRET = "test-only-signature-secret";
	if (pricePaise === undefined) delete process.env.PREMIUM_PRICE_PAISE;
	else process.env.PREMIUM_PRICE_PAISE = String(pricePaise);

	t.after(() => {
		if (oldValues.keyId === undefined) delete process.env.RAZORPAY_KEY_ID;
		else process.env.RAZORPAY_KEY_ID = oldValues.keyId;
		if (oldValues.keySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
		else process.env.RAZORPAY_KEY_SECRET = oldValues.keySecret;
		if (oldValues.price === undefined) delete process.env.PREMIUM_PRICE_PAISE;
		else process.env.PREMIUM_PRICE_PAISE = oldValues.price;
	});
}

function mockRazorpaySdk(t) {
	const originalCreateOrder = razorpayGateway.createOrder;
	const requests = [];
	let nextOrderNumber = 1;
	razorpayGateway.createOrder = async (data) => {
		requests.push({ ...data });
		return { id: `order_test_${nextOrderNumber++}`, ...data };
	};
	t.after(() => {
		razorpayGateway.createOrder = originalCreateOrder;
	});
	return requests;
}

function paymentUser(id, email, isPremium = 0) {
	return {
		id,
		name: `User ${id}`,
		email,
		password: "unused-test-hash",
		isPremium,
		totalExpense: "0.00"
	};
}

function tokenFor(user) {
	return jwt.sign(
		{ id: user.id, email: user.email, isPremium: Boolean(user.isPremium) },
		process.env.JWT_SECRET,
		{ expiresIn: "1h" }
	);
}

function paymentSignature(orderId, paymentId) {
	return require("node:crypto")
		.createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
		.update(`${orderId}|${paymentId}`)
		.digest("hex");
}

async function postJson(url, body, token) {
	const headers = { "Content-Type": "application/json" };
	if (token) headers.Authorization = `Bearer ${token}`;
	return fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
}

test("signup validates input, stores a bcrypt hash, and never returns it", async (t) => {
	users = [];
	nextUserId = 1;
	const baseUrl = await startTestServer(t);
	const url = `${baseUrl}/api/auth/signup`;
	const invalidResponse = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			name: "Rishi",
			email: "rishi@example.com",
			password: "password1",
			confirmPassword: "different1"
		})
	});
	assert.equal(invalidResponse.status, 400);
	assert.equal((await invalidResponse.json()).success, false);
	assert.equal(users.length, 0);

	const signupResponse = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			name: "Rishi",
			email: "RISHI@example.com",
			password: "password1",
			confirmPassword: "password1"
		})
	});
	assert.equal(signupResponse.status, 201);
	const result = await signupResponse.json();
	assert.equal(result.success, true);
	assert.equal(result.data.email, "rishi@example.com");
	assert.equal(Object.hasOwn(result.data, "password"), false);
	assert.notEqual(users[0].password, "password1");
	assert.equal(await bcrypt.compare("password1", users[0].password), true);

	const duplicateResponse = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({
			name: "Rishi",
			email: "rishi@example.com",
			password: "password1",
			confirmPassword: "password1"
		})
	});
	assert.equal(duplicateResponse.status, 409);
	assert.equal((await duplicateResponse.json()).success, false);
	assert.equal(users.length, 1);
});

test("login validates credentials and returns a signed token without password data", async (t) => {
	users = [{
		id: 42,
		name: "Rishi",
		email: "rishi@example.com",
		password: await bcrypt.hash("correct-password", 12),
		isPremium: 1,
		totalExpense: "0.00"
	}];
	const baseUrl = await startTestServer(t);
	const url = `${baseUrl}/api/auth/login`;
	const dashboardResponse = await fetch(`${baseUrl}/index.html`);
	assert.equal(dashboardResponse.status, 200);
	assert.match(await dashboardResponse.text(), /expense-form/);
	const csp = dashboardResponse.headers.get("content-security-policy");
	assert.match(csp, /script-src[^;]*https:\/\/checkout\.razorpay\.com/);
	assert.match(csp, /frame-src[^;]*https:\/\/api\.razorpay\.com/);
	assert.match(csp, /connect-src[^;]*https:\/\/lumberjack\.razorpay\.com/);
	const requestLogin = (body) => fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body)
	});

	const invalidResponse = await requestLogin({ email: "not-an-email", password: "pass" });
	assert.equal(invalidResponse.status, 400);
	assert.equal((await invalidResponse.json()).message, "Enter a valid email address.");

	const unknownResponse = await requestLogin({
		email: "unknown@example.com",
		password: "correct-password"
	});
	assert.equal(unknownResponse.status, 404);
	assert.equal((await unknownResponse.json()).message, "User not found");

	const incorrectResponse = await requestLogin({
		email: "RISHI@example.com",
		password: "incorrect-password"
	});
	assert.equal(incorrectResponse.status, 401);
	assert.equal((await incorrectResponse.json()).message, "Incorrect password");

	const loginResponse = await requestLogin({
		email: " RISHI@example.com ",
		password: "correct-password"
	});
	assert.equal(loginResponse.status, 200);
	const result = await loginResponse.json();
	assert.equal(result.success, true);
	assert.equal(result.data.user.id, 42);
	assert.equal(result.data.user.email, "rishi@example.com");
	assert.equal(result.data.user.isPremium, true);
	assert.equal(Object.hasOwn(result.data.user, "password"), false);
	assert.equal(JSON.stringify(result).includes(users[0].password), false);
	assert.deepEqual(
		((({ iat, exp, ...claims }) => claims)(jwt.verify(result.data.token, process.env.JWT_SECRET))),
		{ id: 42, email: "rishi@example.com", isPremium: true }
	);
});

test("auth middleware rejects missing, malformed, and expired JWTs and /me returns a safe profile", async (t) => {
	users = [{
		id: 42,
		name: "Rishi",
		email: "rishi@example.com",
		password: "never-return-this-hash",
		isPremium: 0,
		totalExpense: "0.00"
	}];
	const baseUrl = await startTestServer(t);
	const url = `${baseUrl}/api/auth/me`;
	const validToken = jwt.sign(
		{ id: 42, email: "rishi@example.com", isPremium: false },
		process.env.JWT_SECRET,
		{ expiresIn: "1h" }
	);
	const expiredToken = jwt.sign(
		{ id: 42, email: "rishi@example.com", isPremium: false },
		process.env.JWT_SECRET,
		{ expiresIn: "-1s" }
	);

	for (const authorization of [null, "Bearer malformed-token", `Bearer ${expiredToken}`]) {
		const response = await fetch(url, {
			headers: authorization ? { Authorization: authorization } : {}
		});
		assert.equal(response.status, 401);
		assert.equal((await response.json()).success, false);
	}

	const profileResponse = await fetch(url, {
		headers: { Authorization: `Bearer ${validToken}` }
	});
	assert.equal(profileResponse.status, 200);
	const profile = await profileResponse.json();
	assert.deepEqual(profile.data, {
		id: 42,
		name: "Rishi",
		email: "rishi@example.com",
		isPremium: false,
		totalExpense: 0
	});
	assert.equal(JSON.stringify(profile).includes(users[0].password), false);
});

test("startup JWT configuration fails fast when the secret is missing", () => {
	const originalSecret = process.env.JWT_SECRET;
	delete process.env.JWT_SECRET;
	try {
		assert.throws(assertJwtConfig, /JWT_SECRET must be configured/);
	} finally {
		process.env.JWT_SECRET = originalSecret;
	}
});

test("expense API supports persistent CRUD behavior and validates input", async (t) => {
	expenses = [];
	nextId = 1;
	users = [{
		id: 42,
		name: "Rishi",
		email: "rishi@example.com",
		password: "unused-test-hash",
		isPremium: 0,
		totalExpense: "0.00"
	}];
	const serverUrl = await startTestServer(t);
	const baseUrl = `${serverUrl}/api/expenses`;
	const headers = {
		Authorization: `Bearer ${jwt.sign(
			{ id: 42, email: "rishi@example.com", isPremium: false },
			process.env.JWT_SECRET,
			{ expiresIn: "1h" }
		)}`
	};
	const listResponse = await fetch(baseUrl, { headers });
	assert.equal(listResponse.status, 200);
	assert.deepEqual((await listResponse.json()).expenses, []);

	const createResponse = await fetch(baseUrl, {
		method: "POST",
		headers: { ...headers, "Content-Type": "application/json" },
		body: JSON.stringify({ amount: 12.5, description: "Lunch", category: "Food" })
	});
	assert.equal(createResponse.status, 201);
	const created = await createResponse.json();
	assert.equal(created.id, 1);
	assert.equal(created.amount, 12.5);
	assert.equal(created.description, "Lunch");

	const persistedResponse = await fetch(baseUrl, { headers });
	assert.equal((await persistedResponse.json()).expenses.length, 1);

	const updateResponse = await fetch(`${baseUrl}/1`, {
		method: "PUT",
		headers: { ...headers, "Content-Type": "application/json" },
		body: JSON.stringify({ amount: 13.75, description: "Dinner", category: "Food" })
	});
	assert.equal(updateResponse.status, 200);
	assert.equal((await updateResponse.json()).description, "Dinner");

	const invalidResponse = await fetch(baseUrl, {
		method: "POST",
		headers: { ...headers, "Content-Type": "application/json" },
		body: JSON.stringify({ amount: 1.001, description: "Invalid", category: "Food" })
	});
	assert.equal(invalidResponse.status, 400);

	const deleteResponse = await fetch(`${baseUrl}/1`, { method: "DELETE", headers });
	assert.equal(deleteResponse.status, 204);
	assert.equal((await fetch(`${baseUrl}/1`, { method: "DELETE", headers })).status, 404);
	assert.deepEqual((await (await fetch(baseUrl, { headers })).json()).expenses, []);
});

test("expense routes require authentication and isolate data while syncing decimal totals", async (t) => {
	expenses = [];
	nextId = 1;
	users = [
		{
			id: 101,
			name: "User One",
			email: "one@example.com",
			password: "unused-test-hash-1",
			isPremium: 0,
			totalExpense: "0.00"
		},
		{
			id: 202,
			name: "User Two",
			email: "two@example.com",
			password: "unused-test-hash-2",
			isPremium: 0,
			totalExpense: "0.00"
		}
	];
	const serverUrl = await startTestServer(t);
	const baseUrl = `${serverUrl}/api/expenses`;
	const headersFor = (id, email) => ({
		Authorization: `Bearer ${jwt.sign(
			{ id, email, isPremium: false },
			process.env.JWT_SECRET,
			{ expiresIn: "1h" }
		)}`
	});
	const userOneHeaders = headersFor(101, "one@example.com");
	const userTwoHeaders = headersFor(202, "two@example.com");
	const expenseBody = (amount, userId) => ({
		amount,
		description: "Coffee",
		category: "Food",
		userId
	});

	const unauthorizedRequests = [
		fetch(baseUrl),
		fetch(baseUrl, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(expenseBody(1, 101))
		}),
		fetch(`${baseUrl}/1`, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(expenseBody(2, 101))
		}),
		fetch(`${baseUrl}/1`, { method: "DELETE" }),
		fetch(`${baseUrl}/suggest-category`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ description: "Lunch" })
		})
	];
	for (const response of await Promise.all(unauthorizedRequests)) {
		assert.equal(response.status, 401);
	}

	const createOne = await fetch(baseUrl, {
		method: "POST",
		headers: { ...userOneHeaders, "Content-Type": "application/json" },
		body: JSON.stringify(expenseBody(12.34, 202))
	});
	assert.equal(createOne.status, 201);
	const createdOne = await createOne.json();
	assert.equal(expenses[0].userId, 101);
	assert.equal(users.find((user) => user.id === 101).totalExpense, "12.34");

	assert.deepEqual((await (await fetch(baseUrl, { headers: userTwoHeaders })).json()).expenses, []);
	assert.equal((await fetch(`${baseUrl}/${createdOne.id}`, {
		method: "PUT",
		headers: { ...userTwoHeaders, "Content-Type": "application/json" },
		body: JSON.stringify(expenseBody(99, 202))
	})).status, 404);
	assert.equal((await fetch(`${baseUrl}/${createdOne.id}`, {
		method: "DELETE",
		headers: userTwoHeaders
	})).status, 404);

	const createTwo = await fetch(baseUrl, {
		method: "POST",
		headers: { ...userTwoHeaders, "Content-Type": "application/json" },
		body: JSON.stringify(expenseBody(1.99, 101))
	});
	assert.equal(createTwo.status, 201);
	const createdTwo = await createTwo.json();
	assert.equal(expenses[1].userId, 202);
	assert.equal(users.find((user) => user.id === 202).totalExpense, "1.99");
	assert.deepEqual(
		(await (await fetch(baseUrl, { headers: userOneHeaders })).json()).expenses.map((item) => item.id),
		[createdOne.id]
	);
	assert.deepEqual(
		(await (await fetch(baseUrl, { headers: userTwoHeaders })).json()).expenses.map((item) => item.id),
		[createdTwo.id]
	);

	const updateOne = await fetch(`${baseUrl}/${createdOne.id}`, {
		method: "PUT",
		headers: { ...userOneHeaders, "Content-Type": "application/json" },
		body: JSON.stringify(expenseBody(9.99, 202))
	});
	assert.equal(updateOne.status, 200);
	assert.equal(users.find((user) => user.id === 101).totalExpense, "9.99");

	assert.equal((await fetch(`${baseUrl}/${createdOne.id}`, {
		method: "DELETE",
		headers: userOneHeaders
	})).status, 204);
	assert.equal(users.find((user) => user.id === 101).totalExpense, "0.00");
	assert.equal(users.find((user) => user.id === 202).totalExpense, "1.99");
});

test("Razorpay order creation uses server pricing and checks premium status from the database", async (t) => {
	useTestRazorpayConfig(t);
	const sdkRequests = mockRazorpaySdk(t);
	orders = [];
	users = [paymentUser(301, "buyer@example.com"), paymentUser(302, "premium@example.com", 1)];
	const baseUrl = await startTestServer(t);
	const url = `${baseUrl}/api/purchase/create-order`;

	assert.equal((await postJson(url, { amount: 1 })).status, 401);
	assert.equal((await postJson(`${baseUrl}/api/purchase/verify`, {})).status, 401);
	assert.equal((await postJson(`${baseUrl}/api/purchase/failed`, {})).status, 401);

	const buyerToken = tokenFor(users[0]);
	const response = await postJson(url, { amount: 1, currency: "USD" }, buyerToken);
	assert.equal(response.status, 201);
	const result = await response.json();
	assert.equal(result.success, true);
	assert.deepEqual(
		{ amount: result.data.amount, currency: result.data.currency, keyId: result.data.keyId },
		{ amount: 49900, currency: "INR", keyId: "rzp_test_fixture" }
	);
	assert.equal(JSON.stringify(result).includes(process.env.RAZORPAY_KEY_SECRET), false);
	assert.equal(sdkRequests.length, 1);
	assert.equal(sdkRequests[0].amount, 49900);
	assert.equal(sdkRequests[0].currency, "INR");
	assert.match(sdkRequests[0].receipt, /^prem-[\da-f]{32}$/);
	assert.ok(sdkRequests[0].receipt.length <= 40);
	assert.deepEqual(
		{ orderId: orders[0].orderId, amount: orders[0].amount, currency: orders[0].currency, status: orders[0].status, userId: orders[0].userId },
		{ orderId: result.data.orderId, amount: 49900, currency: "INR", status: "PENDING", userId: 301 }
	);

	const premiumTokenThatClaimsNonPremium = tokenFor({ ...users[1], isPremium: 0 });
	const premiumResponse = await postJson(
		url,
		{},
		premiumTokenThatClaimsNonPremium
	);
	assert.equal(premiumResponse.status, 400);
	assert.equal((await premiumResponse.json()).message, "Already a premium user");
	assert.equal(sdkRequests.length, 1);
});

test("payment verification validates ownership/signature, activates premium, and is idempotent", async (t) => {
	useTestRazorpayConfig(t, 72900);
	const sdkRequests = mockRazorpaySdk(t);
	orders = [];
	premiumUpdateCount = 0;
	successfulOrderUpdateCount = 0;
	users = [
		paymentUser(401, "first@example.com"),
		paymentUser(402, "second@example.com")
	];
	const baseUrl = await startTestServer(t);
	const createUrl = `${baseUrl}/api/purchase/create-order`;
	const verifyUrl = `${baseUrl}/api/purchase/verify`;
	const firstToken = tokenFor(users[0]);
	const secondToken = tokenFor(users[1]);

	const firstOrderResponse = await postJson(createUrl, {}, firstToken);
	assert.equal(firstOrderResponse.status, 201);
	const firstOrder = (await firstOrderResponse.json()).data;
	const verifyBody = (orderId, paymentId, signature) => ({
		razorpay_order_id: orderId,
		razorpay_payment_id: paymentId,
		razorpay_signature: signature
	});

	assert.equal((await postJson(verifyUrl, {}, firstToken)).status, 400);
	assert.equal((await postJson(verifyUrl, verifyBody(
		firstOrder.orderId,
		"pay_not_owned",
		paymentSignature(firstOrder.orderId, "pay_not_owned")
	), secondToken)).status, 404);

	const invalidResponse = await postJson(
		verifyUrl,
		verifyBody(firstOrder.orderId, "pay_invalid", "not-a-valid-signature"),
		firstToken
	);
	assert.equal(invalidResponse.status, 400);
	assert.equal(orders[0].status, "FAILED");
	assert.equal(users[0].isPremium, 0);

	const secondOrderResponse = await postJson(createUrl, {}, secondToken);
	assert.equal(secondOrderResponse.status, 201);
	const secondOrder = (await secondOrderResponse.json()).data;
	const paymentId = "pay_successful";
	const validBody = verifyBody(
		secondOrder.orderId,
		paymentId,
		paymentSignature(secondOrder.orderId, paymentId)
	);
	const successResponse = await postJson(verifyUrl, validBody, secondToken);
	assert.equal(successResponse.status, 200);
	const success = await successResponse.json();
	assert.equal(success.data.user.isPremium, true);
	assert.equal(orders[1].status, "SUCCESSFUL");
	assert.equal(orders[1].paymentId, paymentId);
	assert.equal(users[1].isPremium, 1);
	assert.equal(premiumUpdateCount, 1);
	assert.equal(jwt.verify(success.data.token, process.env.JWT_SECRET).isPremium, true);

	const repeatedResponse = await postJson(verifyUrl, validBody, secondToken);
	assert.equal(repeatedResponse.status, 200);
	assert.equal((await repeatedResponse.json()).data.user.isPremium, true);
	assert.equal(successfulOrderUpdateCount, 1);
	assert.equal(premiumUpdateCount, 1);

	const meResponse = await fetch(`${baseUrl}/api/auth/me`, {
		headers: { Authorization: `Bearer ${success.data.token}` }
	});
	assert.equal((await meResponse.json()).data.isPremium, true);

	users[1].password = await bcrypt.hash("valid-login-password", 12);
	const loginResponse = await postJson(`${baseUrl}/api/auth/login`, {
		email: users[1].email,
		password: "valid-login-password"
	});
	assert.equal((await loginResponse.json()).data.user.isPremium, true);
	assert.equal(sdkRequests.length, 2);
	assert.equal(sdkRequests[0].amount, 72900);
});

test("failed payments only mark pending orders and never downgrade successful orders", async (t) => {
	useTestRazorpayConfig(t);
	mockRazorpaySdk(t);
	orders = [];
	premiumUpdateCount = 0;
	successfulOrderUpdateCount = 0;
	users = [paymentUser(501, "failed@example.com"), paymentUser(502, "paid@example.com")];
	const baseUrl = await startTestServer(t);
	const createUrl = `${baseUrl}/api/purchase/create-order`;
	const failedUrl = `${baseUrl}/api/purchase/failed`;
	const verifyUrl = `${baseUrl}/api/purchase/verify`;
	const failedToken = tokenFor(users[0]);
	const paidToken = tokenFor(users[1]);

	const pendingOrder = (await (await postJson(createUrl, {}, failedToken)).json()).data;
	const failedResponse = await postJson(
		failedUrl,
		{ razorpay_order_id: pendingOrder.orderId },
		failedToken
	);
	assert.equal(failedResponse.status, 200);
	assert.equal(orders[0].status, "FAILED");

	const paidOrder = (await (await postJson(createUrl, {}, paidToken)).json()).data;
	const paymentId = "pay_paid";
	const signature = paymentSignature(paidOrder.orderId, paymentId);
	assert.equal((await postJson(verifyUrl, {
		razorpay_order_id: paidOrder.orderId,
		razorpay_payment_id: paymentId,
		razorpay_signature: signature
	}, paidToken)).status, 200);
	assert.equal(orders[1].status, "SUCCESSFUL");

	assert.equal((await postJson(failedUrl, {
		razorpay_order_id: paidOrder.orderId
	}, paidToken)).status, 200);
	assert.equal(orders[1].status, "SUCCESSFUL");
});

test("requirePremium uses the database value instead of the JWT claim", async () => {
	users = [paymentUser(601, "basic@example.com"), paymentUser(602, "premium@example.com", 1)];

	function createResponse() {
		return {
			statusCode: 200,
			body: null,
			status(code) {
				this.statusCode = code;
				return this;
			},
			json(body) {
				this.body = body;
				return this;
			}
		};
	}

	const nonPremiumResponse = createResponse();
	let nonPremiumNextCalled = false;
	await requirePremium(
		{ user: { id: 601, isPremium: true } },
		nonPremiumResponse,
		() => { nonPremiumNextCalled = true; }
	);
	assert.equal(nonPremiumResponse.statusCode, 403);
	assert.equal(nonPremiumResponse.body.error, "Premium feature");
	assert.equal(nonPremiumNextCalled, false);

	const premiumResponse = createResponse();
	let premiumNextCalled = false;
	await requirePremium(
		{ user: { id: 602, isPremium: false } },
		premiumResponse,
		() => { premiumNextCalled = true; }
	);
	assert.equal(premiumResponse.statusCode, 200);
	assert.equal(premiumNextCalled, true);
});

test("Razorpay configuration requires test-mode credentials", () => {
	const oldKeyId = process.env.RAZORPAY_KEY_ID;
	const oldKeySecret = process.env.RAZORPAY_KEY_SECRET;
	try {
		delete process.env.RAZORPAY_KEY_ID;
		delete process.env.RAZORPAY_KEY_SECRET;
		assert.throws(assertRazorpayConfig, /RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET/);
		process.env.RAZORPAY_KEY_ID = "rzp_live_not-allowed";
		process.env.RAZORPAY_KEY_SECRET = "test-secret";
		assert.throws(assertRazorpayConfig, /test-mode key/);
	} finally {
		if (oldKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
		else process.env.RAZORPAY_KEY_ID = oldKeyId;
		if (oldKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
		else process.env.RAZORPAY_KEY_SECRET = oldKeySecret;
	}
});
