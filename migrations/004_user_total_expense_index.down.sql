SET @user_total_index_exists = (
	SELECT COUNT(*) FROM information_schema.STATISTICS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
		AND INDEX_NAME = 'idx_users_totalExpense'
);
SET @user_total_index_sql = IF(
	@user_total_index_exists = 0,
	'SELECT 1',
	'ALTER TABLE users DROP INDEX idx_users_totalExpense'
);
PREPARE user_total_index_stmt FROM @user_total_index_sql;
EXECUTE user_total_index_stmt;
DEALLOCATE PREPARE user_total_index_stmt;
