const { pool } = require("../db");

async function createOrder({ orderId, amount, currency, userId }, connection = pool) {
	await connection.execute(
		"INSERT INTO orders (orderId, amount, currency, status, userId) VALUES (?, ?, ?, 'PENDING', ?)",
		[orderId, amount, currency, userId]
	);
}

async function findByOrderIdAndUserId(orderId, userId, connection = pool) {
	const [rows] = await connection.execute(
		"SELECT id, orderId, paymentId, amount, currency, status, userId FROM orders WHERE orderId = ? AND userId = ?",
		[orderId, userId]
	);
	return rows[0] || null;
}

async function markFailed(orderId, userId, connection = pool) {
	await connection.execute(
		"UPDATE orders SET status = 'FAILED' WHERE orderId = ? AND userId = ? AND status = 'PENDING'",
		[orderId, userId]
	);
}

async function markSuccessful(orderId, paymentId, userId, connection = pool) {
	await connection.execute(
		"UPDATE orders SET status = 'SUCCESSFUL', paymentId = ? WHERE orderId = ? AND userId = ? AND status <> 'SUCCESSFUL'",
		[paymentId, orderId, userId]
	);
}

module.exports = { createOrder, findByOrderIdAndUserId, markFailed, markSuccessful };
