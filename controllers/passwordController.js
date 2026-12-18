const {
	GENERIC_FORGOT_RESPONSE,
	isResetLinkValid,
	requestPasswordReset,
	resetPassword
} = require("../services/passwordService");

async function forgotPassword(req, res, next) {
	try {
		const email = req.body && typeof req.body.email === "string" ? req.body.email : "";
		await requestPasswordReset(email);
		return res.status(200).json({
			success: true,
			message: GENERIC_FORGOT_RESPONSE,
			data: null
		});
	} catch (error) {
		return next(error);
	}
}

async function validateResetLink(req, res, next) {
	try {
		const valid = await isResetLinkValid(req.params.id);
		if (!valid) {
			return res.status(400).send("This password reset link is invalid or has expired.");
		}
		return res.redirect(302, `/reset-password.html?id=${encodeURIComponent(req.params.id)}`);
	} catch (error) {
		return next(error);
	}
}

async function resetPasswordWithLink(req, res, next) {
	try {
		const result = await resetPassword(req.params.id, req.body);
		if (result.error) {
			return res.status(result.status).json({
				success: false,
				message: result.error,
				data: null
			});
		}
		return res.status(200).json({
			success: true,
			message: "Password reset successfully.",
			data: null
		});
	} catch (error) {
		return next(error);
	}
}

module.exports = { forgotPassword, resetPasswordWithLink, validateResetLink };
