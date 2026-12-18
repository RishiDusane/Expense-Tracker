const { pool } = require("../db");

async function createDownload(userId, fileName) {
	const [result] = await pool.execute(
		"INSERT INTO files_downloaded (userId, fileName) VALUES (?, ?)",
		[userId, fileName]
	);
	return Number(result.insertId);
}

async function findDownloadsByUserId(userId) {
	const [rows] = await pool.execute(
		"SELECT id, fileName, createdAt FROM files_downloaded WHERE userId = ? ORDER BY createdAt DESC, id DESC",
		[userId]
	);
	return rows;
}

async function findDownloadByIdAndUserId(id, userId) {
	const [rows] = await pool.execute(
		"SELECT id, fileName, createdAt FROM files_downloaded WHERE id = ? AND userId = ?",
		[id, userId]
	);
	return rows[0] || null;
}

module.exports = { createDownload, findDownloadByIdAndUserId, findDownloadsByUserId };
