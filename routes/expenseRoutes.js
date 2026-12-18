const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
	getExpenses,
	createExpense,
	updateExpense,
	deleteExpense,
	suggestExpenseCategory
} = require("../controllers/expenseController");

const router = express.Router();
router.use(authMiddleware);

router.route("/")
	.get(getExpenses)
	.post(createExpense);

router.post("/suggest-category", suggestExpenseCategory);

router.route("/:id")
	.put(updateExpense)
	.delete(deleteExpense);

module.exports = router;
