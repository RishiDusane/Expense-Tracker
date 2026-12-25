const assert = require("node:assert/strict");
const nodemailer = require("nodemailer");
const { mock, test } = require("node:test");
const emailService = require("../services/emailService");

function configureSmtp(t, verify) {
	const original = Object.fromEntries([
		"SMTP_HOST",
		"SMTP_PORT",
		"SMTP_SECURE",
		"SMTP_USER",
		"SMTP_PASS",
		"EMAIL_FROM"
	].map((key) => [key, process.env[key]]));
	Object.assign(process.env, {
		SMTP_HOST: "smtp.example.test",
		SMTP_PORT: "587",
		SMTP_SECURE: "false",
		SMTP_USER: "sender@example.test",
		SMTP_PASS: "test-only-password",
		EMAIL_FROM: "Expense Tracker <sender@example.test>"
	});
	const messages = [];
	let transportOptions;
	const transport = {
		verify: verify || (async () => true),
		sendMail: async (message) => {
			messages.push(message);
			return { messageId: "test-message-id" };
		},
		close() {}
	};
	const createTransport = mock.method(nodemailer, "createTransport", (options) => {
		transportOptions = options;
		return transport;
	});
	t.after(() => {
		emailService.closeEmailService();
		createTransport.mock.restore();
		for (const [key, value] of Object.entries(original)) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	});
	return { messages, getTransportOptions: () => transportOptions };
}

test("SMTP setup verifies transport and sends escaped HTML with text and report attachment", async (t) => {
	const { messages, getTransportOptions } = configureSmtp(t);
	await emailService.initializeEmailService();
	assert.deepEqual(getTransportOptions(), {
		host: "smtp.example.test",
		port: 587,
		secure: false,
		requireTLS: true,
		auth: { user: "sender@example.test", pass: "test-only-password" }
	});

	await emailService.sendWelcomeEmail("A <script>alert(1)</script>", "user@example.test");
	assert.match(messages[0].html, /&lt;script&gt;/);
	assert.doesNotMatch(messages[0].html, /<script>/);
	assert.equal(typeof messages[0].text, "string");
	assert.equal(messages[0].from, "Expense Tracker <sender@example.test>");

	await emailService.sendPasswordResetEmail("user@example.test", "https://example.test/reset?x=\"");
	assert.match(messages[1].html, /&quot;/);
	assert.equal(typeof messages[1].text, "string");

	await emailService.sendPasswordChangedEmail("user@example.test", "A <User>");
	assert.match(messages[2].html, /&lt;User&gt;/);
	assert.equal(typeof messages[2].text, "string");

	await emailService.sendExpenseReportEmail("user@example.test", {
		startDate: "2026-01-01",
		endDate: "2026-01-31",
		total: 12,
		incomeTotal: 0,
		expenseTotal: 12,
		categoryTotals: [{ category: "<Food>", total: 12 }]
	}, "Date,Amount\r\n");
	assert.match(messages[3].html, /&lt;Food&gt;/);
	assert.equal(messages[3].attachments[0].filename, "expense-report.csv");
	assert.equal(messages[3].attachments[0].content, "Date,Amount\r\n");
});

test("SMTP verification failure does not prevent startup or email attempts", async (t) => {
	const { messages } = configureSmtp(t, async () => {
		const error = new Error("verification failed");
		error.code = "EAUTH";
		throw error;
	});
	await assert.doesNotReject(emailService.initializeEmailService());
	await emailService.sendWelcomeEmail("Test", "user@example.test");
	assert.equal(messages.length, 1);
});
