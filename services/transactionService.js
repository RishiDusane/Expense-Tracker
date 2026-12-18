const { pool } = require("../db");

async function withTransaction(operation) {
	const connection = await pool.getConnection();
	let transactionStarted = false;
	try {
		await connection.beginTransaction();
		transactionStarted = true;
		const result = await operation(connection);
		await connection.commit();
		return result;
	} catch (error) {
		if (transactionStarted) {
			try {
				await connection.rollback();
			} catch (rollbackError) {
				throw new AggregateError(
					[error, rollbackError],
					"Transaction failed and rollback could not complete."
				);
			}
		}
		throw error;
	} finally {
		connection.release();
	}
}

module.exports = { withTransaction };
