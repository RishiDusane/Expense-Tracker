const nodemailer = require("nodemailer");

let transporter = null;
let etherealAccount = false;

async function initializeEmailService() {
	const smtpValues = [
		process.env.SMTP_HOST,
		process.env.SMTP_PORT,
		process.env.SMTP_USER,
		process.env.SMTP_PASS
	];
	const configuredValues = smtpValues.filter((value) => typeof value === "string" && value.trim());

	if (configuredValues.length > 0 && configuredValues.length !== smtpValues.length) {
		throw new Error("SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS must be configured together.");
	}

	if (configuredValues.length === smtpValues.length) {
		transporter = nodemailer.createTransport({
			host: process.env.SMTP_HOST,
			port: Number(process.env.SMTP_PORT),
			secure: String(process.env.SMTP_SECURE).toLowerCase() === "true",
			auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
		});
		etherealAccount = false;
		return;
	}

	const account = await nodemailer.createTestAccount();
	transporter = nodemailer.createTransport({
		host: account.smtp.host,
		port: account.smtp.port,
		secure: account.smtp.secure,
		auth: { user: account.user, pass: account.pass }
	});
	etherealAccount = true;
}

async function sendPasswordResetEmail(email, resetLink) {
	if (!transporter) throw new Error("Email service has not been initialized.");
	const from = process.env.MAIL_FROM || "Expense Tracker <no-reply@example.com>";
	const info = await transporter.sendMail({
		from,
		to: email,
		subject: "Reset your Expense Tracker password",
		text: `Use this link to reset your password. The link expires in 15 minutes:\n\n${resetLink}`
	});

	if (etherealAccount) {
		const previewUrl = nodemailer.getTestMessageUrl(info);
		if (previewUrl) console.info(`Ethereal email preview: ${previewUrl}`);
	}
}

function closeEmailService() {
	if (transporter && typeof transporter.close === "function") transporter.close();
	transporter = null;
}

module.exports = { closeEmailService, initializeEmailService, sendPasswordResetEmail };
