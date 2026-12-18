SET @user_total_index_exists = (
	SELECT COUNT(*) FROM information_schema.STATISTICS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
		AND COLUMN_NAME = 'totalExpense' AND SEQ_IN_INDEX = 1
);
SET @user_total_index_sql = IF(
	@user_total_index_exists = 0,
	'ALTER TABLE users ADD INDEX idx_users_totalExpense (totalExpense)',
	'SELECT 1'
);
PREPARE user_total_index_stmt FROM @user_total_index_sql;
EXECUTE user_total_index_stmt;
DEALLOCATE PREPARE user_total_index_stmt;
