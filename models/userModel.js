const { pool } = require("../db");

async function adjustTotalExpense(userId, amountDelta, connection = pool) {
	await connection.execute(
		"UPDATE users SET totalExpense = totalExpense + CAST(? AS DECIMAL(12, 2)) WHERE id = ?",
		[amountDelta, userId]
	);
}

async function setUserPremium(userId, connection = pool) {
	await connection.execute("UPDATE users SET isPremium = TRUE WHERE id = ?", [userId]);
}

async function updatePassword(userId, passwordHash, connection = pool) {
	const [result] = await connection.execute(
		"UPDATE users SET password = ? WHERE id = ?",
		[passwordHash, userId]
	);
	return result.affectedRows > 0;
}

async function createUser({ name, email, password }) {
	const [result] = await pool.execute(
		"INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
		[name, email, password]
	);
	return Number(result.insertId);
}

async function findPublicUserById(id, connection = pool) {
	const [rows] = await connection.execute(
		"SELECT id, name, email, isPremium, totalExpense, createdAt, updatedAt FROM users WHERE id = ?",
		[id]
	);
	return rows[0] || null;
}

async function findUserByEmail(email, connection = pool) {
	const [rows] = await connection.execute(
		"SELECT id, name, email, password, isPremium, totalExpense FROM users WHERE email = ?",
		[email]
	);
	return rows[0] || null;
}

module.exports = {
	adjustTotalExpense,
	createUser,
	findPublicUserById,
	findUserByEmail,
	setUserPremium,
	updatePassword
};
