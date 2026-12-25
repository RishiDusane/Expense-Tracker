const Groq = require("groq-sdk");
const { findAllByUserId } = require("../models/expenseModel");
const { logger } = require("../config/logger");

function monthKey(date) {
	return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function toAmount(value) {
	const number = Number(value);
	return Number.isFinite(number) ? number : 0;
}

function roundMoney(value) {
	return Number(value.toFixed(2));
}

function tableCells(line) {
	if (!line.includes("|")) return null;
	return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function isTableSeparator(cells) {
	return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function stripInlineMarkdown(line) {
	return line
		.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
		.replace(/`([^`]+)`/g, "$1")
		.replace(/\*\*(.*?)\*\*/g, "$1")
		.replace(/__([^_]+)__/g, "$1")
		.replace(/\*([^*\n]+)\*/g, "$1")
		.replace(/(^|\s)_([^_\n]+)_(?=\s|$|[.,!?])/g, "$1$2")
		.replace(/~~([^~]+)~~/g, "$1");
}

function cleanReply(value) {
	const lines = String(value || "").replace(/```(?:[a-z0-9_-]+)?/gi, "").split(/\r?\n/);
	const cleaned = [];

	for (let index = 0; index < lines.length; index += 1) {
		const original = lines[index].trim();
		if (!original) {
			cleaned.push("");
			continue;
		}

		const cells = tableCells(original);
		if (cells && isTableSeparator(cells)) continue;
		if (cells) {
			const nextCells = lines[index + 1] ? tableCells(lines[index + 1].trim()) : null;
			if (nextCells && isTableSeparator(nextCells)) continue;
			const row = stripInlineMarkdown(cells.join(" — "));
			if (row) cleaned.push(`• ${row}`);
			continue;
		}

		let line = original
			.replace(/^>\s?/, "")
			.replace(/^#{1,6}\s+/, "")
			.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "• ");
		line = stripInlineMarkdown(line).replace(/\s*\|\s*/g, " — ").trim();
		if (line) cleaned.push(line);
	}

	return cleaned.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function buildFinancialSummary(userId) {
	return findAllByUserId(userId).then((expenses) => {
		const now = new Date();
		const currentKey = monthKey(now);
		const previous = new Date(now.getFullYear(), now.getMonth() - 1, 1);
		const previousKey = monthKey(previous);
		const spending = expenses.filter((item) => item.category !== "Salary");
		const current = spending.filter((item) => {
			const date = new Date(item.created_at);
			return !Number.isNaN(date.getTime()) && monthKey(date) === currentKey;
		});
		const previousExpenses = spending.filter((item) => {
			const date = new Date(item.created_at);
			return !Number.isNaN(date.getTime()) && monthKey(date) === previousKey;
		});
		const currentTotal = roundMoney(current.reduce((sum, item) => sum + toAmount(item.amount), 0));
		const previousTotal = roundMoney(previousExpenses.reduce((sum, item) => sum + toAmount(item.amount), 0));
		const categoryTotals = new Map();
		const monthlyTotals = new Map();

		for (const item of spending) {
			const amount = toAmount(item.amount);
			const date = new Date(item.created_at);
			if (!Number.isNaN(date.getTime())) {
				const key = monthKey(date);
				monthlyTotals.set(key, roundMoney((monthlyTotals.get(key) || 0) + amount));
			}
		}
		for (const item of current) {
			const category = item.category || "Other";
			categoryTotals.set(category, roundMoney((categoryTotals.get(category) || 0) + toAmount(item.amount)));
		}

		const categories = [...categoryTotals.entries()]
			.map(([category, total]) => ({ category, total }))
			.sort((left, right) => right.total - left.total);
		const largest = [...current]
			.sort((left, right) => toAmount(right.amount) - toAmount(left.amount))
			.slice(0, 5)
			.map((item) => ({
				amount: roundMoney(toAmount(item.amount)),
				description: item.description,
				category: item.category,
				date: new Date(item.created_at).toISOString().slice(0, 10)
			}));
		const recent = [...spending]
			.sort((left, right) => new Date(right.created_at) - new Date(left.created_at))
			.slice(0, 5)
			.map((item) => ({
				amount: roundMoney(toAmount(item.amount)),
				description: item.description,
				category: item.category,
				date: new Date(item.created_at).toISOString().slice(0, 10)
			}));
		const monthlyTrend = [...monthlyTotals.entries()]
			.sort((left, right) => left[0].localeCompare(right[0]))
			.slice(-6)
			.map(([month, total]) => ({ month, total }));
		const topCategory = categories[0] || null;
		const changePercent = previousTotal === 0
			? null
			: roundMoney(((currentTotal - previousTotal) / previousTotal) * 100);
		const discretionaryCategories = categories.filter((item) =>
			!["Rent", "Salary"].includes(item.category));
		const potentialSavings = roundMoney(discretionaryCategories
			.reduce((sum, item) => sum + item.total, 0) * 0.10);

		return {
			currency: "INR",
			period: {
				currentMonth: currentKey,
				previousMonth: previousKey
			},
			currentMonthTotal: currentTotal,
			previousMonthTotal: previousTotal,
			monthOverMonthChangePercent: changePercent,
			categoryTotals: categories,
			topCategory,
			largestTransactionsThisMonth: largest,
			recentTransactions: recent,
			monthlyTrend,
			potentialMonthlySavingsEstimate: potentialSavings,
			transactionCountThisMonth: current.length,
			dataAvailable: expenses.length > 0
		};
	});
}

async function generateResponse(userId, message, history = []) {
	const apiKey = process.env.GROQ_API_KEY;
	if (!apiKey) {
		const error = new Error("GROQ_API_KEY is not configured.");
		error.status = 503;
		throw error;
	}

	const financialSummary = await buildFinancialSummary(userId);
	const systemPrompt =
		"You are FinBot, a personal finance assistant. Answer only from the structured financial data provided. " +
		"Use plain conversational text: no headings, Markdown emphasis, tables, or pipes. Write one short summary sentence, " +
		"then at most 3 concise points, each on its own line starting with '• ', then one short closing tip. Keep the reply " +
		"under 80 words. Never infer what a category contains (for example, do not assume 'Other' means movies); use only " +
		"recorded descriptions, categories, dates, and amounts. Distinguish facts from general suggestions. Never invent " +
		"missing data or claim access to income, balances, or other users. Do not create, update, or delete transactions.";
	const messages = [
		{ role: "system", content: systemPrompt },
		{
			role: "system",
			content: `Structured financial summary for the authenticated user:\n${JSON.stringify(financialSummary)}`
		},
		...history.map((item) => ({ role: item.role, content: item.content })),
		{ role: "user", content: message }
	];

	const groq = new Groq({ apiKey });
	const request = groq.chat.completions.create({
		messages,
		model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
		temperature: 0.2,
		reasoning_effort: "low",
		max_completion_tokens: 1024
	});
	const timeout = new Promise((_, reject) => {
		const timer = setTimeout(() => {
			const error = new Error("The AI request timed out.");
			error.status = 504;
			reject(error);
		}, Number(process.env.GROQ_TIMEOUT_MS || 20000));
		request.finally(() => clearTimeout(timer)).catch(() => {});
	});

	let response;
	try {
		response = await Promise.race([request, timeout]);
	} catch (error) {
		const status = error.status || error.statusCode || error.response?.status;
		const errorMessage = error instanceof Error ? error.message : "Unknown Groq error.";
		logger.error("Groq request failed.", {
			status: Number.isInteger(status) ? status : null,
			message: apiKey ? errorMessage.split(apiKey).join("[redacted]") : errorMessage
		});
		const mapped = new Error("AI provider request failed.");
		mapped.status = status;
		throw mapped;
	}
	const reply = response?.choices?.[0]?.message?.content;
	if (typeof reply !== "string" || !reply.trim()) {
		return "I could not generate a useful response. Please try again.";
	}
	return cleanReply(reply) || "I could not generate a useful response. Please try again.";
}

module.exports = { generateResponse, buildFinancialSummary, cleanReply };