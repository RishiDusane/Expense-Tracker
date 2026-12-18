require("dotenv").config();

const { pool } = require("../db");
const { runMigrations } = require("../migrations/runner");

async function migrate() {
	try {
		await runMigrations(pool);
	} catch (error) {
		console.error("Database migration failed:", error.code || "MIGRATION_ERROR");
		process.exitCode = 1;
	} finally {
		await pool.end();
	}
}

migrate();
