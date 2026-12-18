const { pool } = require("../db");

const EXPENSE_COLUMNS = "id, amount, description, category, created_at";

// Expense belongs to User via userId; this scoped query is the hasMany side.
async function findAllByUserId(userId, connection = pool) {
	const [rows] = await connection.execute(
		`SELECT ${EXPENSE_COLUMNS} FROM Expense WHERE userId = ? ORDER BY id DESC`,
		[userId]
	);
	return rows;
}

async function findPageByUserId(userId, limit, offset) {
	const [rows] = await pool.execute(
		`SELECT ${EXPENSE_COLUMNS} FROM Expense WHERE userId = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
		[userId, limit, offset]
	);
	return rows;
}

async function countByUserId(userId) {
	const [rows] = await pool.execute(
		"SELECT COUNT(*) AS total FROM Expense WHERE userId = ?",
		[userId]
	);
	return Number(rows[0].total);
}

async function findByIdAndUserId(id, userId, connection = pool) {
	const [rows] = await connection.execute(
		`SELECT ${EXPENSE_COLUMNS} FROM Expense WHERE id = ? AND userId = ?`,
		[id, userId]
	);
	return rows[0] || null;
}

async function findForUpdateByIdAndUserId(id, userId, connection) {
	const [rows] = await connection.execute(
		`SELECT ${EXPENSE_COLUMNS} FROM Expense WHERE id = ? AND userId = ? FOR UPDATE`,
		[id, userId]
	);
	return rows[0] || null;
}

async function createForUser({ userId, amount, description, category }, connection = pool) {
	const [result] = await connection.execute(
		"INSERT INTO Expense (userId, amount, description, category) VALUES (?, ?, ?, ?)",
		[userId, amount, description, category]
	);
	return Number(result.insertId);
}

async function updateForUser({ id, userId, amount, description, category }, connection = pool) {
	await connection.execute(
		"UPDATE Expense SET amount = ?, description = ?, category = ? WHERE id = ? AND userId = ?",
		[amount, description, category, id, userId]
	);
	return findByIdAndUserId(id, userId, connection);
}

async function deleteForUser(id, userId, connection = pool) {
	const [result] = await connection.execute(
		"DELETE FROM Expense WHERE id = ? AND userId = ?",
		[id, userId]
	);
	return result.affectedRows > 0;
}

module.exports = {
	createForUser,
	countByUserId,
	deleteForUser,
	findAllByUserId,
	findByIdAndUserId,
	findForUpdateByIdAndUserId,
	findPageByUserId,
	updateForUser
};
