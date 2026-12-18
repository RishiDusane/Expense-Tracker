const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const premiumModel = require("../models/premiumModel");
const downloadModel = require("../models/downloadModel");

const REPORTS_DIRECTORY = path.join(__dirname, "..", "reports");
const REPORT_TYPES = new Set(["daily", "monthly", "yearly", "range"]);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoDate(value) {
	if (typeof value !== "string" || !DATE_PATTERN.test(value)) return null;
	const date = new Date(`${value}T00:00:00.000Z`);
	return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : value;
}

function nextIsoDate(value) {
	const date = new Date(`${value}T00:00:00.000Z`);
	date.setUTCDate(date.getUTCDate() + 1);
	return date.toISOString().slice(0, 10);
}

function resolveReportRange(filters = {}) {
	const type = filters.type;
	if (!REPORT_TYPES.has(type)) return { error: "Report type is invalid." };

	if (type === "daily") {
		const date = parseIsoDate(filters.date);
		return date
			? { type, start: date, endExclusive: nextIsoDate(date) }
			: { error: "A valid date (YYYY-MM-DD) is required." };
	}
	if (type === "monthly") {
		if (typeof filters.date !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(filters.date)) {
			return { error: "A valid month (YYYY-MM) is required." };
		}
		const [year, month] = filters.date.split("-").map(Number);
		if (year < 1000 || year > 9998) return { error: "Month is out of range." };
		const nextMonth = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
		return { type, start: `${filters.date}-01`, endExclusive: `${nextMonth}-01` };
	}
	if (type === "yearly") {
		if (typeof filters.date !== "string" || !/^\d{4}$/.test(filters.date)) {
			return { error: "A valid year (YYYY) is required." };
		}
		const year = Number(filters.date);
		if (year < 1000 || year > 9998) return { error: "Year is out of range." };
		return { type, start: `${filters.date}-01-01`, endExclusive: `${year + 1}-01-01` };
	}

	const start = parseIsoDate(filters.startDate);
	const end = parseIsoDate(filters.endDate);
	if (!start || !end || start > end) {
		return { error: "A valid startDate and endDate range is required." };
	}
	return { type, start, endExclusive: nextIsoDate(end) };
}

async function getLeaderboard() {
	const rows = await premiumModel.findLeaderboard();
	return rows.map((row, index) => ({
		rank: index + 1,
		name: row.name,
		totalExpense: Number(row.totalExpense)
	}));
}

function makeSavingTips(categoryTotals, topCategory) {
	const tips = [];
	if (topCategory && topCategory.category === "Food") {
		tips.push("Plan meals and compare grocery prices to reduce food spending.");
	} else if (topCategory && topCategory.category === "Travel") {
		tips.push("Group errands or use public transit to reduce travel costs.");
	} else if (topCategory && topCategory.category === "Shopping") {
		tips.push("Wait 24 hours before non-essential purchases.");
	} else {
		tips.push("Review your largest category and set a weekly spending limit for it.");
	}
	if (categoryTotals.some((item) => item.category === "Rent")) {
		tips.push("Review recurring utility and internet plans for lower-cost options.");
	} else {
		tips.push("Set a small automatic savings target before discretionary spending.");
	}
	tips.push("Compare this month's spending with last month's before making large purchases.");
	return tips.slice(0, 3);
}

async function getInsights(userId) {
	const [categoryTotals, monthlyTotals] = await Promise.all([
		premiumModel.findCurrentMonthCategoryTotals(userId),
		premiumModel.findMonthOverMonthTotals(userId)
	]);
	const currentTotal = Number(monthlyTotals.currentMonth);
	const previousTotal = Number(monthlyTotals.previousMonth);
	const dayOfMonth = Number(monthlyTotals.daysElapsed);
	const change = previousTotal === 0
		? null
		: Number((((currentTotal - previousTotal) / previousTotal) * 100).toFixed(2));
	const top = categoryTotals[0];
	return {
		topCategory: top ? { category: top.category, total: Number(top.total) } : null,
		monthOverMonthChangePercent: change,
		averageDailySpend: Number((currentTotal / dayOfMonth).toFixed(2)),
		savingTips: makeSavingTips(categoryTotals, top)
	};
}

async function getReport(userId, filters) {
	const range = resolveReportRange(filters);
	if (range.error) return range;
	const lastIncludedDate = new Date(`${range.endExclusive}T00:00:00.000Z`);
	lastIncludedDate.setUTCDate(lastIncludedDate.getUTCDate() - 1);
	const [expenses, categoryRows, total] = await Promise.all([
		premiumModel.findExpensesForRange(userId, range.start, range.endExclusive),
		premiumModel.findCategoryTotalsForRange(userId, range.start, range.endExclusive),
		premiumModel.findTotalForRange(userId, range.start, range.endExclusive)
	]);
	return {
		report: {
			type: range.type,
			startDate: range.start,
			endDate: lastIncludedDate.toISOString().slice(0, 10),
			expenses: expenses.map((item) => ({
				...item,
				id: Number(item.id),
				amount: Number(item.amount)
			})),
			total: Number(total),
			categoryTotals: categoryRows.map((item) => ({
				category: item.category,
				total: Number(item.total)
			})),
			incomeTotal: Number(categoryRows
				.filter((item) => item.category === "Salary")
				.reduce((sum, item) => sum + Number(item.total), 0)),
			expenseTotal: Number(categoryRows
				.filter((item) => item.category !== "Salary")
				.reduce((sum, item) => sum + Number(item.total), 0))
		}
	};
}

function csvCell(value) {
	let text = value === null || value === undefined ? "" : String(value);
	if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
	return `"${text.replace(/"/g, '""')}"`;
}

function reportToCsv(report) {
	const lines = [["Date", "Amount", "Category", "Description"]];
	for (const expense of report.expenses) {
		lines.push([
			expense.created_at,
			expense.amount,
			expense.category,
			expense.description
		]);
	}
	lines.push([], ["Category totals"]);
	for (const item of report.categoryTotals) lines.push(["", item.category, item.total]);
	lines.push([], ["Income (Salary)", report.incomeTotal], ["Expenses", report.expenseTotal]);
	lines.push([], ["Total", report.total]);
	return `${lines.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

async function createReportDownload(userId, filters, reportsDirectory = REPORTS_DIRECTORY) {
	const result = await getReport(userId, filters);
	if (result.error) return result;

	await fs.mkdir(reportsDirectory, { recursive: true });
	const fileName = `${crypto.randomBytes(32).toString("hex")}.csv`;
	const filePath = path.join(reportsDirectory, fileName);
	await fs.writeFile(filePath, reportToCsv(result.report), { encoding: "utf8", flag: "wx" });
	try {
		const id = await downloadModel.createDownload(userId, fileName);
		return { download: { id, fileName, createdAt: new Date().toISOString() } };
	} catch (error) {
		await fs.unlink(filePath);
		throw error;
	}
}

async function getDownloadHistory(userId) {
	return downloadModel.findDownloadsByUserId(userId);
}

async function getOwnedDownloadPath(userId, id, reportsDirectory = REPORTS_DIRECTORY) {
	const file = await downloadModel.findDownloadByIdAndUserId(id, userId);
	if (!file || !/^[a-f0-9]{64}\.csv$/.test(file.fileName)) return null;
	return { fileName: file.fileName, path: path.join(reportsDirectory, file.fileName) };
}

module.exports = {
	csvCell,
	createReportDownload,
	getDownloadHistory,
	getInsights,
	getLeaderboard,
	getOwnedDownloadPath,
	getReport,
	reportToCsv,
	resolveReportRange
};
