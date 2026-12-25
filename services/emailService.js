const nodemailer = require("nodemailer");
const { logger } = require("../config/logger");

let transporter = null;

function escapeHtml(value) {
	return String(value ?? "")
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

function emailFrom() {
	return process.env.EMAIL_FROM || "Expense Tracker <no-reply@example.com>";
}

async function initializeEmailService() {
	const host = process.env.SMTP_HOST;
	const port = Number(process.env.SMTP_PORT);
	const user = process.env.SMTP_USER;
	const pass = process.env.SMTP_PASS;
	if (![host, process.env.SMTP_PORT, user, pass].every(
		(value) => typeof value === "string" && value.trim()
	) || !Number.isInteger(port) || port < 1 || port > 65535) {
		transporter = null;
		logger.warn("SMTP is not fully configured; email delivery is unavailable.");
		return;
	}

	transporter = nodemailer.createTransport({
		host,
		port,
		secure: process.env.SMTP_SECURE === "true",
		requireTLS: true,
		auth: { user, pass }
	});
	try {
		await transporter.verify();
	} catch (error) {
		const code = typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
			? error.code
			: "SMTP_VERIFY_FAILED";
		logger.warn("SMTP verification failed; email delivery may be unavailable.", { code });
	}
}

async function sendEmail(options) {
	if (!transporter) throw new Error("Email service is not configured.");
	return transporter.sendMail({ from: emailFrom(), ...options });
}

async function sendWelcomeEmail(name, email) {
	const safeName = escapeHtml(name);
	return sendEmail({
		to: email,
		subject: "Welcome to Expense Tracker",
		text: `Hi ${name},\n\nWelcome to Expense Tracker. Your account is ready.`,
		html: `<p>Hi ${safeName},</p><p>Welcome to Expense Tracker. Your account is ready.</p>`
	});
}

async function sendPasswordResetEmail(email, resetLink) {
	const safeLink = escapeHtml(resetLink);
	return sendEmail({
		to: email,
		subject: "Reset your Expense Tracker password",
		text: `Use this link to reset your password. The link expires in 15 minutes:\n\n${resetLink}`,
		html: `<p>Use the link below to reset your password. It expires in 15 minutes.</p><p><a href="${safeLink}">Reset your password</a></p>`
	});
}

async function sendPasswordChangedEmail(email, name) {
	const greeting = name ? `Hi ${name},\n\n` : "";
	const safeGreeting = name ? `<p>Hi ${escapeHtml(name)},</p>` : "";
	return sendEmail({
		to: email,
		subject: "Your Expense Tracker password was changed",
		text: `${greeting}Your password was changed successfully. If you did not make this change, reset your password immediately.`,
		html: `${safeGreeting}<p>Your password was changed successfully.</p><p>If you did not make this change, reset your password immediately.</p>`
	});
}

async function sendExpenseReportEmail(email, report, csv) {
	const safeCategories = report.categoryTotals.map((item) =>
		`<tr><td>${escapeHtml(item.category)}</td><td>${escapeHtml(item.total)}</td></tr>`
	).join("");
	const categoryText = report.categoryTotals.length
		? report.categoryTotals.map((item) => `- ${item.category}: ${item.total}`).join("\n")
		: "No category activity for this period.";
	return sendEmail({
		to: email,
		subject: `Your Expense Tracker report: ${report.startDate} to ${report.endDate}`,
		text: [
			`Expense report: ${report.startDate} to ${report.endDate}`,
			`Total: ${report.total}`,
			`Income: ${report.incomeTotal}`,
			`Expenses: ${report.expenseTotal}`,
			"",
			"Category totals:",
			categoryText,
			"",
			"The full report is attached as a CSV file."
		].join("\n"),
		html: `<h1>Expense report</h1><p>${escapeHtml(report.startDate)} to ${escapeHtml(report.endDate)}</p><p><strong>Total:</strong> ${escapeHtml(report.total)}<br><strong>Income:</strong> ${escapeHtml(report.incomeTotal)}<br><strong>Expenses:</strong> ${escapeHtml(report.expenseTotal)}</p><h2>Category totals</h2><table><tbody>${safeCategories}</tbody></table><p>The full report is attached as a CSV file.</p>`,
		attachments: [{
			filename: "expense-report.csv",
			content: csv,
			contentType: "text/csv"
		}]
	});
}

function closeEmailService() {
	if (transporter && typeof transporter.close === "function") transporter.close();
	transporter = null;
}

module.exports = {
	closeEmailService,
	escapeHtml,
	initializeEmailService,
	sendExpenseReportEmail,
	sendPasswordChangedEmail,
	sendPasswordResetEmail,
	sendWelcomeEmail
};
