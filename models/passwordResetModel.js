const { pool } = require("../db");

async function createRequest(id, userId, connection = pool) {
	await connection.execute(
		"INSERT INTO forgot_password_requests (id, userId, isActive, expiresAt) VALUES (?, ?, TRUE, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE))",
		[id, userId]
	);
}

async function findActiveRequest(id, connection = pool) {
	const [rows] = await connection.execute(
		"SELECT id, userId, expiresAt FROM forgot_password_requests WHERE id = ? AND isActive = TRUE AND expiresAt > CURRENT_TIMESTAMP",
		[id]
	);
	return rows[0] || null;
}

async function deactivateRequest(id, connection = pool) {
	const [result] = await connection.execute(
		"UPDATE forgot_password_requests SET isActive = FALSE WHERE id = ? AND isActive = TRUE AND expiresAt > CURRENT_TIMESTAMP",
		[id]
	);
	return result.affectedRows > 0;
}

module.exports = { createRequest, deactivateRequest, findActiveRequest };
