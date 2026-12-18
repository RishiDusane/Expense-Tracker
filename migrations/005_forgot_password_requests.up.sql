CREATE TABLE IF NOT EXISTS forgot_password_requests (
	id CHAR(36) NOT NULL PRIMARY KEY,
	userId INT UNSIGNED NOT NULL,
	isActive BOOLEAN NOT NULL DEFAULT TRUE,
	expiresAt DATETIME NOT NULL,
	createdAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
	INDEX idx_forgot_password_userId (userId),
	INDEX idx_forgot_password_active_expiry (isActive, expiresAt),
	CONSTRAINT fk_forgot_password_userId_users FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);
