const {
	createUserExpense,
	deleteUserExpense,
	listUserExpenses,
	updateUserExpense
} = require("../services/expenseService");
const { suggestCategory } = require("../services/categoryService");

const MAX_AMOUNT = 99999999.99;

function validateExpense(body = {}) {
	if (!body || typeof body !== "object") body = {};
	const amount = Number(body.amount);
	const description = typeof body.description === "string" ? body.description.trim() : "";
	const category = typeof body.category === "string" ? body.category.trim() : "";

	if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT ||
		Number(amount.toFixed(2)) !== amount) {
		return { error: "Amount must be a positive value with no more than two decimal places." };
	}
	if (!description || description.length > 255) {
		return { error: "Description is required and must be 255 characters or fewer." };
	}
	if (!category || category.length > 100) {
		return { error: "Category is required and must be 100 characters or fewer." };
	}

	return { amount, description, category };
}

function parseId(value) {
	const id = Number(value);
	return Number.isSafeInteger(id) && id > 0 && id <= 4294967295 ? id : null;
}

async function getExpenses(req, res, next) {
	try {
		const result = await listUserExpenses(req.user.id, req.query);
		if (result.error) return res.status(400).json({ error: result.error });
		res.json({
			...result,
			expenses: result.expenses.map((row) => ({
				...row,
				id: Number(row.id),
				amount: Number(row.amount)
			}))
		});
	} catch (error) {
		next(error);
	}
}

function suggestExpenseCategory(req, res) {
	const description = req.body && typeof req.body.description === "string"
		? req.body.description.trim()
		: "";
	if (!description || description.length > 255) {
		return res.status(400).json({ error: "Description is required and must be 255 characters or fewer." });
	}
	return res.json({ category: suggestCategory(description) });
}

async function createExpense(req, res, next) {
	try {
		const expense = validateExpense(req.body);
		if (expense.error) return res.status(400).json({ error: expense.error });

		const row = await createUserExpense(req.user.id, expense);
		res.status(201).json({ ...row, id: Number(row.id), amount: Number(row.amount) });
	} catch (error) {
		next(error);
	}
}

async function updateExpense(req, res, next) {
	try {
		const id = parseId(req.params.id);
		if (id === null) return res.status(400).json({ error: "Expense ID must be a positive integer." });

		const expense = validateExpense(req.body);
		if (expense.error) return res.status(400).json({ error: expense.error });

		const row = await updateUserExpense(req.user.id, id, expense);
		if (!row) return res.status(404).json({ error: "Expense not found." });

		res.json({ ...row, id: Number(row.id), amount: Number(row.amount) });
	} catch (error) {
		next(error);
	}
}

async function deleteExpense(req, res, next) {
	try {
		const id = parseId(req.params.id);
		if (id === null) return res.status(400).json({ error: "Expense ID must be a positive integer." });

		const deleted = await deleteUserExpense(req.user.id, id);
		if (!deleted) return res.status(404).json({ error: "Expense not found." });
		res.status(204).end();
	} catch (error) {
		next(error);
	}
}

module.exports = { getExpenses, createExpense, updateExpense, deleteExpense, suggestExpenseCategory };
