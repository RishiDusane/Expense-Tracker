const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const requirePremium = require("../middleware/requirePremium");
const {
	downloadFile,
	downloadHistory,
	downloadReport,
	insights,
	leaderboard,
	report
} = require("../controllers/premiumController");

const router = express.Router();

router.use(authMiddleware, requirePremium);
router.get("/leaderboard", leaderboard);
router.get("/insights", insights);
router.get("/reports", report);
router.post("/reports/download", downloadReport);
router.get("/reports/downloads", downloadHistory);
router.get("/reports/download/:id", downloadFile);

module.exports = router;
