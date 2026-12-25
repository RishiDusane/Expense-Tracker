const express = require("express");
const router = express.Router();
const { rateLimit } = require("express-rate-limit");
const authMiddleware = require("../middleware/authMiddleware");
const { generateResponse } = require("../services/aiService");

const chatLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	limit: 20,
	standardHeaders: "draft-7",
	legacyHeaders: false,
	handler(req, res) {
		return res.status(429).json({
			error: "Too many FinBot requests. Please wait a few minutes and try again."
		});
	}
});

router.use(authMiddleware);
router.use(chatLimiter);

router.post("/", async (req, res, next) => {
	const message = req.body && typeof req.body.message === "string"
		? req.body.message.trim()
		: "";
	if (!message) return res.status(400).json({ error: "Message is required." });
	if (message.length > 1000) {
		return res.status(400).json({ error: "Message must be 1000 characters or fewer." });
	}

	const history = Array.isArray(req.body.history) ? req.body.history : [];
	const sanitizedHistory = history
		.filter((item) => item && (item.role === "user" || item.role === "assistant") &&
			typeof item.content === "string")
		.slice(-10)
		.map((item) => ({
			role: item.role,
			content: item.content.trim().slice(0, 500)
		}))
		.filter((item) => item.content);

	try {
		const reply = await generateResponse(req.user.id, message, sanitizedHistory);
		return res.json({ reply });
	} catch (error) {
		const status = error.status === 429 || error.statusCode === 429 ? 429 : 503;
		const messageText = status === 429
			? "FinBot is receiving too many AI requests. Please try again shortly."
			: "FinBot is temporarily unavailable. Please try again shortly.";
		return res.status(status).json({ error: messageText });
	}
});

module.exports = router;