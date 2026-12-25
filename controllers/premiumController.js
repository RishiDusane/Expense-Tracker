const fs = require("node:fs");
const {
	createReportDownload,
	getDownloadHistory,
	getInsights,
	getLeaderboard,
	getOwnedDownloadPath,
	getReport,
	reportToCsv
} = require("../services/premiumService");
const { findPublicUserById } = require("../models/userModel");
const emailService = require("../services/emailService");
const { logger } = require("../config/logger");

function sendReportError(res, error) {
	return res.status(400).json({ error });
}

async function leaderboard(req, res, next) {
	try {
		return res.json({ leaderboard: await getLeaderboard() });
	} catch (error) {
		return next(error);
	}
}

async function insights(req, res, next) {
	try {
		return res.json({ insights: await getInsights(req.user.id) });
	} catch (error) {
		return next(error);
	}
}

async function report(req, res, next) {
	try {
		const result = await getReport(req.user.id, req.query);
		if (result.error) return sendReportError(res, result.error);
		return res.json({ report: result.report });
	} catch (error) {
		return next(error);
	}
}

async function downloadReport(req, res, next) {
	try {
		const result = await createReportDownload(req.user.id, req.body);
		if (result.error) return sendReportError(res, result.error);
		return res.status(201).json({ success: true, data: result.download });
	} catch (error) {
		return next(error);
	}
}

async function emailReport(req, res, next) {
	try {
		const result = await getReport(req.user.id, req.body);
		if (result.error) return sendReportError(res, result.error);
		const user = await findPublicUserById(req.user.id);
		if (!user) return res.status(404).json({ error: "User not found." });

		try {
			await emailService.sendExpenseReportEmail(
				user.email,
				result.report,
				reportToCsv(result.report)
			);
		} catch (error) {
			logger.warn("Expense report email delivery failed.", {
				code: typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
					? error.code
					: "EMAIL_DELIVERY_ERROR"
			});
			return res.status(503).json({ error: "The report email could not be sent right now." });
		}
		return res.json({ success: true, message: "Report sent to your account email address." });
	} catch (error) {
		return next(error);
	}
}

async function downloadHistory(req, res, next) {
	try {
		return res.json({ downloads: await getDownloadHistory(req.user.id) });
	} catch (error) {
		return next(error);
	}
}

async function downloadFile(req, res, next) {
	try {
		const id = Number(req.params.id);
		if (!Number.isSafeInteger(id) || id < 1) return res.status(404).json({ error: "Report not found." });
		const file = await getOwnedDownloadPath(req.user.id, id);
		if (!file || !fs.existsSync(file.path)) return res.status(404).json({ error: "Report not found." });
		return res.download(file.path, file.fileName, (error) => {
			if (!error) return;
			if (res.headersSent) return res.destroy(error);
			return next(error);
		});
	} catch (error) {
		return next(error);
	}
}

module.exports = { downloadFile, downloadHistory, downloadReport, emailReport, insights, leaderboard, report };
