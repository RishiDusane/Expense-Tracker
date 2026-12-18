const { pool } = require("../db");

async function findLeaderboard() {
	// Reading the maintained indexed total avoids regrouping every Expense row on each leaderboard request.
	const [rows] = await pool.execute(
		"SELECT name, totalExpense FROM users ORDER BY totalExpense DESC LIMIT 20"
	);
	return rows;
}

async function findCurrentMonthCategoryTotals(userId) {
	const [rows] = await pool.execute(`
		SELECT category, SUM(amount) AS total
		FROM Expense
		WHERE userId = ? AND created_at >= DATE_FORMAT(CURRENT_DATE, '%Y-%m-01')
			AND created_at < DATE_ADD(DATE_FORMAT(CURRENT_DATE, '%Y-%m-01'), INTERVAL 1 MONTH)
			AND category <> 'Salary'
		GROUP BY category
		ORDER BY total DESC
	`, [userId]);
	return rows;
}

async function findMonthOverMonthTotals(userId) {
	const [rows] = await pool.execute(`
		SELECT
			DAY(CURRENT_DATE) AS daysElapsed,
			COALESCE(SUM(CASE
				WHEN created_at >= DATE_FORMAT(CURRENT_DATE, '%Y-%m-01') AND category <> 'Salary' THEN amount
				ELSE 0
			END), 0) AS currentMonth,
			COALESCE(SUM(CASE
				WHEN created_at >= DATE_FORMAT(DATE_SUB(CURRENT_DATE, INTERVAL 1 MONTH), '%Y-%m-01')
					AND created_at < DATE_FORMAT(CURRENT_DATE, '%Y-%m-01')
					AND category <> 'Salary' THEN amount
				ELSE 0
			END), 0) AS previousMonth
		FROM Expense
		WHERE userId = ?
			AND created_at >= DATE_FORMAT(DATE_SUB(CURRENT_DATE, INTERVAL 1 MONTH), '%Y-%m-01')
			AND created_at < DATE_ADD(DATE_FORMAT(CURRENT_DATE, '%Y-%m-01'), INTERVAL 1 MONTH)
	`, [userId]);
	return rows[0];
}

async function findExpensesForRange(userId, start, endExclusive) {
	const [rows] = await pool.execute(
		"SELECT id, amount, description, category, created_at FROM Expense WHERE userId = ? AND created_at >= ? AND created_at < ? ORDER BY created_at DESC, id DESC",
		[userId, start, endExclusive]
	);
	return rows;
}

async function findCategoryTotalsForRange(userId, start, endExclusive) {
	const [rows] = await pool.execute(
		"SELECT category, SUM(amount) AS total FROM Expense WHERE userId = ? AND created_at >= ? AND created_at < ? GROUP BY category ORDER BY total DESC",
		[userId, start, endExclusive]
	);
	return rows;
}

async function findTotalForRange(userId, start, endExclusive) {
	const [rows] = await pool.execute(
		"SELECT COALESCE(SUM(amount), 0) AS total FROM Expense WHERE userId = ? AND created_at >= ? AND created_at < ?",
		[userId, start, endExclusive]
	);
	return rows[0].total;
}

module.exports = {
	findCategoryTotalsForRange,
	findCurrentMonthCategoryTotals,
	findExpensesForRange,
	findLeaderboard,
	findMonthOverMonthTotals,
	findTotalForRange
};
