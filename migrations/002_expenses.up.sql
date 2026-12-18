CREATE TABLE IF NOT EXISTS Expense (
	id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
	amount DECIMAL(10, 2) NOT NULL,
	description VARCHAR(255) NOT NULL,
	category VARCHAR(100) NOT NULL,
	created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
SET @expense_user_column_exists = (
	SELECT COUNT(*) FROM information_schema.COLUMNS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Expense' AND COLUMN_NAME = 'userId'
);
SET @expense_user_column_sql = IF(
	@expense_user_column_exists = 0,
	'ALTER TABLE Expense ADD COLUMN userId INT UNSIGNED NULL',
	'SELECT 1'
);
PREPARE expense_user_column_stmt FROM @expense_user_column_sql;
EXECUTE expense_user_column_stmt;
DEALLOCATE PREPARE expense_user_column_stmt;
SET @expense_user_index_exists = (
	SELECT COUNT(*) FROM information_schema.STATISTICS
	WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Expense'
		AND COLUMN_NAME = 'userId' AND SEQ_IN_INDEX = 1
);
SET @expense_user_index_sql = IF(
	@expense_user_index_exists = 0,
	'ALTER TABLE Expense ADD INDEX idx_Expense_userId (userId)',
	'SELECT 1'
);
PREPARE expense_user_index_stmt FROM @expense_user_index_sql;
EXECUTE expense_user_index_stmt;
DEALLOCATE PREPARE expense_user_index_stmt;
SET @expense_user_fk_name = (
	SELECT kcu.CONSTRAINT_NAME
	FROM information_schema.KEY_COLUMN_USAGE AS kcu
	WHERE kcu.TABLE_SCHEMA = DATABASE() AND kcu.TABLE_NAME = 'Expense'
		AND kcu.COLUMN_NAME = 'userId' AND kcu.REFERENCED_TABLE_NAME = 'users'
	LIMIT 1
);
SET @expense_user_fk_rule = (
	SELECT rc.DELETE_RULE
	FROM information_schema.KEY_COLUMN_USAGE AS kcu
	JOIN information_schema.REFERENTIAL_CONSTRAINTS AS rc
		ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
		AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
	WHERE kcu.TABLE_SCHEMA = DATABASE() AND kcu.TABLE_NAME = 'Expense'
		AND kcu.COLUMN_NAME = 'userId' AND kcu.REFERENCED_TABLE_NAME = 'users'
	LIMIT 1
);
SET @expense_user_fk_drop_sql = IF(
	@expense_user_fk_name IS NOT NULL AND @expense_user_fk_rule <> 'CASCADE',
	CONCAT('ALTER TABLE Expense DROP FOREIGN KEY `', REPLACE(@expense_user_fk_name, '`', '``'), '`'),
	'SELECT 1'
);
PREPARE expense_user_fk_drop_stmt FROM @expense_user_fk_drop_sql;
EXECUTE expense_user_fk_drop_stmt;
DEALLOCATE PREPARE expense_user_fk_drop_stmt;
SET @expense_user_fk_exists = (
	SELECT COUNT(*)
	FROM information_schema.KEY_COLUMN_USAGE AS kcu
	JOIN information_schema.REFERENTIAL_CONSTRAINTS AS rc
		ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
		AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
	WHERE kcu.TABLE_SCHEMA = DATABASE() AND kcu.TABLE_NAME = 'Expense'
		AND kcu.COLUMN_NAME = 'userId' AND kcu.REFERENCED_TABLE_NAME = 'users'
		AND rc.DELETE_RULE = 'CASCADE'
);
SET @expense_user_fk_sql = IF(
	@expense_user_fk_exists = 0,
	'ALTER TABLE Expense ADD CONSTRAINT fk_Expense_userId_users FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE',
	'SELECT 1'
);
PREPARE expense_user_fk_stmt FROM @expense_user_fk_sql;
EXECUTE expense_user_fk_stmt;
DEALLOCATE PREPARE expense_user_fk_stmt;
