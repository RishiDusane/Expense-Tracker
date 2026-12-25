require("dotenv").config();
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const compression = require("compression");
const morgan = require("morgan");
const expenseRoutes = require("./routes/expenseRoutes");
const authRoutes = require("./routes/authRoutes");
const purchaseRoutes = require("./routes/purchaseRoutes");
const premiumRoutes = require("./routes/premiumRoutes");
const passwordRoutes = require("./routes/passwordRoutes");
const chatRoutes = require("./routes/chatRoutes");
const { assertJwtConfig } = require("./config/jwt");
const { assertRazorpayConfig } = require("./config/razorpay");
const { initializeDatabase, pool } = require("./db");
const { logger } = require("./config/logger");
const emailService = require("./services/emailService");

const app = express();
app.set("env", process.env.NODE_ENV || "development");
const defaultOrigin = `http://localhost:${process.env.PORT || 3000}`;
const allowedOrigins = (process.env.CORS_ORIGIN || defaultOrigin)
	.split(",")
	.map((origin) => origin.trim())
	.filter(Boolean);

app.use(helmet({
	contentSecurityPolicy: {
		directives: {
			"script-src": ["'self'", "https://checkout.razorpay.com"],
			"frame-src": ["'self'", "https://api.razorpay.com", "https://checkout.razorpay.com"],
			"connect-src": ["'self'", "https://lumberjack.razorpay.com", "https://api.razorpay.com"]
		}
	}
}));
app.use(cors({
	origin(origin, callback) {
		callback(null, !origin || allowedOrigins.includes(origin));
	}
}));
app.use(compression());
app.use(morgan((tokens, req, res) => {
	const requestPath = req.originalUrl.split("?")[0]
		.replace(/^\/api\/password\/reset\/[^/]+$/, "/api/password/reset/:id");
	return `${tokens.method(req, res)} ${requestPath} ${tokens.status(req, res)} ${tokens["response-time"](req, res)} ms`;
}, {
	stream: {
		write(message) {
			logger.info(message.trim());
		}
	}
}));
app.use(express.json({ limit: "10kb" }));
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/health", async (req, res) => {
	try {
		await pool.execute("SELECT 1");
		return res.status(200).json({ success: true, status: "ok" });
	} catch {
		return res.status(503).json({ success: false, status: "unavailable" });
	}
});
app.get("/index.html", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/index.js", (req, res) => res.sendFile(path.join(__dirname, "index.js")));
app.get("/finbot.js", (req, res) => res.sendFile(path.join(__dirname, "finbot.js")));
app.get("/style.css", (req, res) => res.sendFile(path.join(__dirname, "style.css")));
app.get("/signup.html", (req, res) => res.sendFile(path.join(__dirname, "signup.html")));
app.get("/signup.js", (req, res) => res.sendFile(path.join(__dirname, "signup.js")));
app.get("/login.html", (req, res) => res.sendFile(path.join(__dirname, "login.html")));
app.get("/login.js", (req, res) => res.sendFile(path.join(__dirname, "login.js")));
app.get("/forgot-password.html", (req, res) => res.sendFile(path.join(__dirname, "forgot-password.html")));
app.get("/forgot-password.js", (req, res) => res.sendFile(path.join(__dirname, "forgot-password.js")));
app.get("/reset-password.html", (req, res) => res.sendFile(path.join(__dirname, "reset-password.html")));
app.get("/reset-password.js", (req, res) => res.sendFile(path.join(__dirname, "reset-password.js")));
app.use("/api/expenses", expenseRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/purchase", purchaseRoutes);
app.use("/api/premium", premiumRoutes);
app.use("/api/password", passwordRoutes);
app.use("/api/chat", chatRoutes);

app.use((req, res) => {
	res.status(404).json({ error: "Not found." });
});

app.use((error, req, res, next) => {
	const errorCode = typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
		? error.code
		: "INTERNAL_ERROR";
	logger.error("Request failed.", { code: errorCode });
	if (res.headersSent) return next(error);
	if (error.type === "entity.parse.failed") {
		return res.status(400).json({ error: "Request body must contain valid JSON." });
	}
	res.status(500).json({ error: "An unexpected server error occurred." });
});

async function startServer() {
	assertJwtConfig();
	assertRazorpayConfig();
	await initializeDatabase();
	await emailService.initializeEmailService();
	const port = Number(process.env.PORT || 3000);
	const server = await new Promise((resolve, reject) => {
		const listener = app.listen(port, () => resolve(listener));
		listener.once("error", reject);
	});
	logger.info("Expense tracker started.", { port, environment: app.get("env") });
	let shuttingDown = false;
	const shutdown = (signal) => {
		if (shuttingDown) return;
		shuttingDown = true;
		logger.info("Graceful shutdown started.", { signal });
		server.close(async (serverError) => {
			emailService.closeEmailService();
			try {
				await pool.end();
				if (serverError) {
					logger.error("HTTP server shutdown failed.", { code: serverError.code || "SERVER_SHUTDOWN_ERROR" });
					process.exitCode = 1;
				}
			} catch (error) {
				logger.error("Database pool shutdown failed.", {
					code: error.code || "DATABASE_SHUTDOWN_ERROR"
				});
				process.exitCode = 1;
			}
		});
	};
	process.once("SIGINT", shutdown);
	process.once("SIGTERM", shutdown);
	return server;
}

if (require.main === module) {
	startServer().catch((error) => {
		const code = typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
			? error.code
			: "STARTUP_ERROR";
		logger.error("Could not start the expense tracker.", { code });
		emailService.closeEmailService();
		pool.end().catch((poolError) => logger.error("Could not close the database pool.", {
			code: poolError.code || "DATABASE_SHUTDOWN_ERROR"
		}));
		process.exitCode = 1;
	});
}

module.exports = { app, startServer };
