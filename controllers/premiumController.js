const fs = require("node:fs");
const {
	createReportDownload,
	getDownloadHistory,
	getInsights,
	getLeaderboard,
	getOwnedDownloadPath,
	getReport
} = require("../services/premiumService");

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

module.exports = { downloadFile, downloadHistory, downloadReport, insights, leaderboard, report };
