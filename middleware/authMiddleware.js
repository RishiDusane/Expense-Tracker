const jwt = require("jsonwebtoken");
const { getJwtSecret } = require("../config/jwt");

function rejectUnauthorized(res) {
	return res.status(401).json({
		success: false,
		message: "Authentication required. Provide a valid, unexpired bearer token.",
		data: null
	});
}

function authMiddleware(req, res, next) {
	const authorization = req.get("authorization") || "";
	const match = authorization.match(/^Bearer\s+(\S+)$/i);
	if (!match) return rejectUnauthorized(res);

	try {
		const payload = jwt.verify(match[1], getJwtSecret());
		if (!payload || typeof payload !== "object" ||
			!Number.isSafeInteger(payload.id) || payload.id <= 0 ||
			typeof payload.email !== "string" ||
			typeof payload.isPremium !== "boolean") {
			return rejectUnauthorized(res);
		}

		req.user = {
			id: payload.id,
			email: payload.email,
			isPremium: payload.isPremium
		};
		return next();
	} catch {
		return rejectUnauthorized(res);
	}
}

module.exports = authMiddleware;
