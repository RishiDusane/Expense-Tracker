const fs = require("node:fs");
const path = require("node:path");

function splitStatements(sql) {
	return sql.split(";").map((statement) => statement.trim()).filter(Boolean);
}

async function runMigrations(dbPool, migrationsDirectory = __dirname) {
	await dbPool.execute(`
		CREATE TABLE IF NOT EXISTS schema_migrations (
			migrationName VARCHAR(255) NOT NULL PRIMARY KEY,
			appliedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
		)
	`);
	const [appliedRows] = await dbPool.execute("SELECT migrationName FROM schema_migrations");
	const applied = new Set(appliedRows.map((row) => row.migrationName));
	const migrations = fs.readdirSync(migrationsDirectory)
		.filter((name) => /^\d+_[\w-]+\.up\.sql$/.test(name))
		.sort();

	for (const migrationName of migrations) {
		if (applied.has(migrationName)) continue;

		const sql = fs.readFileSync(path.join(migrationsDirectory, migrationName), "utf8");
		const connection = await dbPool.getConnection();
		try {
			for (const statement of splitStatements(sql)) {
				await connection.query(statement);
			}
			await connection.execute(
				"INSERT INTO schema_migrations (migrationName) VALUES (?)",
				[migrationName]
			);
			console.info(`Applied database migration ${migrationName}.`);
		} finally {
			connection.release();
		}
	}

	const [orphanRows] = await dbPool.execute(
		"SELECT COUNT(*) AS orphanCount FROM Expense WHERE userId IS NULL"
	);
	const orphanCount = Number(orphanRows[0].orphanCount);
	if (orphanCount > 0) {
		console.warn(
			`Warning: ${orphanCount} existing Expense row(s) have no userId; they are preserved and inaccessible to users.`
		);
	}

	return migrations;
}

async function rollbackLastMigration(dbPool, migrationsDirectory = __dirname) {
	const [rows] = await dbPool.execute(
		"SELECT migrationName FROM schema_migrations ORDER BY migrationName DESC LIMIT 1"
	);
	if (!rows.length) return null;

	const migrationName = rows[0].migrationName;
	const downName = migrationName.replace(/\.up\.sql$/, ".down.sql");
	const downPath = path.join(migrationsDirectory, downName);
	if (!fs.existsSync(downPath)) throw new Error(`Down migration is missing for ${migrationName}.`);

	const sql = fs.readFileSync(downPath, "utf8");
	const connection = await dbPool.getConnection();
	try {
		for (const statement of splitStatements(sql)) {
			await connection.query(statement);
		}
		await connection.execute(
			"DELETE FROM schema_migrations WHERE migrationName = ?",
			[migrationName]
		);
		console.info(`Rolled back database migration ${migrationName}.`);
	} finally {
		connection.release();
	}
	return migrationName;
}

module.exports = { rollbackLastMigration, runMigrations, splitStatements };
