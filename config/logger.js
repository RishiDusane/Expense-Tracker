const fs = require("node:fs");
const path = require("node:path");
const winston = require("winston");

const logDirectory = path.join(__dirname, "..", "logs");
fs.mkdirSync(logDirectory, { recursive: true });

const logger = winston.createLogger({
	level: process.env.NODE_ENV === "production" ? "info" : "debug",
	format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
	transports: [
		new winston.transports.File({ filename: path.join(logDirectory, "app.log") })
	]
});

if (process.env.NODE_ENV !== "production") {
	logger.add(new winston.transports.Console({ format: winston.format.simple() }));
}

module.exports = { logger };
