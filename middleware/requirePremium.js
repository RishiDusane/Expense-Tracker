const { findPublicUserById } = require("../models/userModel");

async function requirePremium(req, res, next) {
	try {
		const user = await findPublicUserById(req.user.id);
		if (!user) return res.status(404).json({ error: "User not found." });
		if (!Boolean(user.isPremium)) {
			return res.status(403).json({ error: "Premium feature" });
		}
		return next();
	} catch (error) {
		return next(error);
	}
}

module.exports = requirePremium;
