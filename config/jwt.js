function getJwtSecret() {
	const secret = process.env.JWT_SECRET;
	if (typeof secret !== "string" || secret.trim().length === 0) {
		throw new Error("JWT_SECRET must be configured.");
	}
	return secret;
}

function getJwtExpiresIn() {
	return process.env.JWT_EXPIRES_IN || "1d";
}

function assertJwtConfig() {
	getJwtSecret();
}

module.exports = { assertJwtConfig, getJwtExpiresIn, getJwtSecret };
