SET @expense_user_fk_name = (
	SELECT CONSTRAINT_NAME
	FROM information_schema.KEY_COLUMN_USAGE
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Expense'
		AND COLUMN_NAME = 'userId' AND REFERENCED_TABLE_NAME = 'users'
	LIMIT 1
);
SET @expense_user_fk_sql = IF(
	@expense_user_fk_name IS NULL,
	'SELECT 1',
	CONCAT('ALTER TABLE Expense DROP FOREIGN KEY `', REPLACE(@expense_user_fk_name, '`', '``'), '`')
);
PREPARE expense_user_fk_stmt FROM @expense_user_fk_sql;
EXECUTE expense_user_fk_stmt;
DEALLOCATE PREPARE expense_user_fk_stmt;
SET @expense_user_index_exists = (
	SELECT COUNT(*) FROM information_schema.STATISTICS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Expense'
		AND INDEX_NAME = 'idx_Expense_userId'
);
SET @expense_user_index_sql = IF(
	@expense_user_index_exists = 0,
	'SELECT 1',
	'ALTER TABLE Expense DROP INDEX idx_Expense_userId'
);
PREPARE expense_user_index_stmt FROM @expense_user_index_sql;
EXECUTE expense_user_index_stmt;
DEALLOCATE PREPARE expense_user_index_stmt;
SET @expense_user_column_exists = (
	SELECT COUNT(*) FROM information_schema.COLUMNS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Expense' AND COLUMN_NAME = 'userId'
);
SET @expense_user_column_sql = IF(
	@expense_user_column_exists = 0,
	'SELECT 1',
	'ALTER TABLE Expense DROP COLUMN userId'
);
PREPARE expense_user_column_stmt FROM @expense_user_column_sql;
EXECUTE expense_user_column_stmt;
DEALLOCATE PREPARE expense_user_column_stmt;
