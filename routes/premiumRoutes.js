const express = require("express");
const { rateLimit } = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");
const requirePremium = require("../middleware/requirePremium");
const {
	downloadFile,
	downloadHistory,
	downloadReport,
	emailReport,
	insights,
	leaderboard,
	report
} = require("../controllers/premiumController");

const router = express.Router();
const emailReportLimiter = rateLimit({
	windowMs: 60 * 60 * 1000,
	limit: 3,
	keyGenerator: (req) => String(req.user.id),
	standardHeaders: true,
	legacyHeaders: false,
	handler(req, res) {
		return res.status(429).json({ error: "Report email limit reached. Please try again later." });
	}
});

router.use(authMiddleware, requirePremium);
router.get("/leaderboard", leaderboard);
router.get("/insights", insights);
router.get("/reports", report);
router.post("/reports/email", emailReportLimiter, emailReport);
router.post("/reports/download", downloadReport);
router.get("/reports/downloads", downloadHistory);
router.get("/reports/download/:id", downloadFile);

module.exports = router;
