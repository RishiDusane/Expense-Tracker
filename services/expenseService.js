const expenseModel = require("../models/expenseModel");
const { adjustTotalExpense } = require("../models/userModel");
const { withTransaction } = require("./transactionService");

function toCents(value) {
	const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
	if (!match) throw new Error("Expense amount is not a valid decimal.");

	const cents = BigInt(match[2]) * 100n + BigInt((match[3] || "").padEnd(2, "0") || "0");
	return match[1] ? -cents : cents;
}

function fromCents(cents) {
	const negative = cents < 0n;
	const absolute = negative ? -cents : cents;
	return `${negative ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}

function databaseAmount(amount) {
	return Number(amount).toFixed(2);
}

function parsePagination(query = {}) {
	const pageValue = query.page === undefined ? "1" : String(query.page);
	const limitValue = query.limit === undefined ? "10" : String(query.limit);
	if (!/^[1-9]\d*$/.test(pageValue) || !/^[1-9]\d*$/.test(limitValue)) {
		return { error: "Page and limit must be positive integers." };
	}
	const page = Number(pageValue);
	const limit = Number(limitValue);
	if (!Number.isSafeInteger(page) || ![5, 10, 25, 50].includes(limit)) {
		return { error: "Page must be a positive integer and limit must be 5, 10, 25, or 50." };
	}
	return { page, limit };
}

async function listUserExpenses(userId, query = {}) {
	const pagination = parsePagination(query);
	if (pagination.error) return pagination;

	const total = await expenseModel.countByUserId(userId);
	const lastPage = Math.max(1, Math.ceil(total / pagination.limit));
	const currentPage = Math.min(pagination.page, lastPage);
	const rows = await expenseModel.findPageByUserId(
		userId,
		pagination.limit,
		(currentPage - 1) * pagination.limit
	);
	return {
		expenses: rows,
		currentPage,
		hasNextPage: currentPage < lastPage,
		hasPreviousPage: currentPage > 1,
		nextPage: currentPage < lastPage ? currentPage + 1 : null,
		previousPage: currentPage > 1 ? currentPage - 1 : null,
		lastPage,
		total
	};
}

async function createUserExpense(userId, expense) {
	const amount = databaseAmount(expense.amount);
	return withTransaction(async (connection) => {
		const id = await expenseModel.createForUser({
			userId,
			amount,
			description: expense.description,
			category: expense.category
		}, connection);
		await adjustTotalExpense(userId, amount, connection);
		return expenseModel.findByIdAndUserId(id, userId, connection);
	});
}

async function updateUserExpense(userId, id, expense) {
	return withTransaction(async (connection) => {
		const current = await expenseModel.findForUpdateByIdAndUserId(id, userId, connection);
		if (!current) return null;

		const amount = databaseAmount(expense.amount);
		const updated = await expenseModel.updateForUser({
			id,
			userId,
			amount,
			description: expense.description,
			category: expense.category
		}, connection);
		if (!updated) return null;

		const delta = fromCents(toCents(amount) - toCents(current.amount));
		await adjustTotalExpense(userId, delta, connection);
		return updated;
	});
}

async function deleteUserExpense(userId, id) {
	return withTransaction(async (connection) => {
		const current = await expenseModel.findForUpdateByIdAndUserId(id, userId, connection);
		if (!current) return false;

		const deleted = await expenseModel.deleteForUser(id, userId, connection);
		if (!deleted) return false;
		await adjustTotalExpense(userId, fromCents(-toCents(current.amount)), connection);
		return true;
	});
}

module.exports = {
	createUserExpense,
	deleteUserExpense,
	listUserExpenses,
	parsePagination,
	updateUserExpense
};
