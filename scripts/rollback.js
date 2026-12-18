require("dotenv").config();

const { pool } = require("../db");
const { rollbackLastMigration } = require("../migrations/runner");

async function rollback() {
	try {
		const migration = await rollbackLastMigration(pool);
		console.info(migration ? `Reverted ${migration}.` : "No migrations are applied.");
	} catch (error) {
		console.error("Database rollback failed:", error.code || "ROLLBACK_ERROR");
		process.exitCode = 1;
	} finally {
		await pool.end();
	}
}

rollback();
