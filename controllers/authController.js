const { findPublicUserById } = require("../models/userModel");
const { login, signup } = require("../services/authService");

function sendAuthError(res, status, message) {
	return res.status(status).json({ success: false, message, data: null });
}

async function signupUser(req, res, next) {
	try {
		const result = await signup(req.body);
		if (result.error) {
			return sendAuthError(res, 400, result.error);
		}

		const { user } = result;
		return res.status(201).json({
			success: true,
			message: "Account created successfully.",
			data: {
				id: Number(user.id),
				name: user.name,
				email: user.email,
				isPremium: Boolean(user.isPremium),
				totalExpense: Number(user.totalExpense)
			}
		});
	} catch (error) {
		if (error.code === "ER_DUP_ENTRY") {
			return sendAuthError(res, 409, "An account with this email already exists.");
		}
		return next(error);
	}
}

async function loginUser(req, res, next) {
	try {
		const result = await login(req.body);
		if (result.error) return sendAuthError(res, result.status, result.error);
		return res.status(200).json({
			success: true,
			message: "Login successful.",
			data: { token: result.token, user: result.user }
		});
	} catch (error) {
		return next(error);
	}
}

async function getCurrentUser(req, res, next) {
	try {
		const user = await findPublicUserById(req.user.id);
		if (!user) return sendAuthError(res, 404, "User not found");
		return res.status(200).json({
			success: true,
			message: "Current user retrieved successfully.",
			data: {
				id: Number(user.id),
				name: user.name,
				email: user.email,
				isPremium: Boolean(user.isPremium),
				totalExpense: Number(user.totalExpense)
			}
		});
	} catch (error) {
		return next(error);
	}
}

module.exports = { getCurrentUser, loginUser, signupUser };
