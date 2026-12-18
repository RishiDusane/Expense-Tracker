const { rateLimit } = require("express-rate-limit");

function createAuthLimiter(limit, message) {
	return rateLimit({
		windowMs: 15 * 60 * 1000,
		limit,
		standardHeaders: true,
		legacyHeaders: false,
		handler: (req, res) => res.status(429).json({
			success: false,
			message,
			data: null
		})
	});
}

const sharedAuthLimiter = createAuthLimiter(
	100,
	"Too many authentication requests. Please try again later."
);
const signupLimiter = createAuthLimiter(
	30,
	"Too many signup attempts. Please try again later."
);
const loginLimiter = createAuthLimiter(
	10,
	"Too many login attempts. Please try again later."
);
const forgotPasswordLimiter = createAuthLimiter(
	5,
	"Too many password reset attempts. Please try again later."
);
const completePasswordResetLimiter = createAuthLimiter(
	5,
	"Too many password reset attempts. Please try again later."
);

module.exports = {
	createAuthLimiter,
	completePasswordResetLimiter,
	forgotPasswordLimiter,
	loginLimiter,
	sharedAuthLimiter,
	signupLimiter
};
