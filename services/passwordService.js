const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const { logger } = require("../config/logger");
const { isValidEmail, normalizeEmail, validatePassword } = require("./authService");
const { findPublicUserById, findUserByEmail, updatePassword } = require("../models/userModel");
const passwordResetModel = require("../models/passwordResetModel");
const emailService = require("./emailService");
const { withTransaction } = require("./transactionService");

const GENERIC_FORGOT_RESPONSE = "If an account exists for that email, a reset link will be sent.";
const RESET_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

class InvalidResetRequestError extends Error {
	constructor() {
		super("Reset link is invalid or expired.");
		this.code = "INVALID_RESET_REQUEST";
	}
}

function isValidResetId(token) {
	return typeof token === "string" && RESET_TOKEN_PATTERN.test(token);
}

function hashResetToken(token) {
	return crypto.createHash("sha256").update(token).digest("hex").slice(0, 36);
}

async function requestPasswordReset(value) {
	const email = normalizeEmail(value);
	if (!isValidEmail(email)) return GENERIC_FORGOT_RESPONSE;

	const user = await findUserByEmail(email);
	if (!user) return GENERIC_FORGOT_RESPONSE;

	const token = crypto.randomBytes(32).toString("base64url");
	const id = hashResetToken(token);
	await passwordResetModel.createRequest(id, user.id);
	const baseUrl = process.env.APP_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
	const resetLink = `${baseUrl.replace(/\/+$/, "")}/api/password/reset/${token}`;
	try {
		await emailService.sendPasswordResetEmail(email, resetLink);
	} catch (error) {
		logger.error("Password reset email delivery failed.", {
			code: typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
				? error.code
				: "EMAIL_DELIVERY_ERROR"
		});
		try {
			await passwordResetModel.deactivateRequest(id);
		} catch (deactivationError) {
			logger.error("Could not deactivate an undelivered password reset request.", {
				code: deactivationError.code || "RESET_DEACTIVATION_ERROR"
			});
		}
	}
	return GENERIC_FORGOT_RESPONSE;
}

async function isResetLinkValid(token) {
	if (!isValidResetId(token)) return false;
	return Boolean(await passwordResetModel.findActiveRequest(hashResetToken(token)));
}

async function resetPassword(token, body) {
	if (!isValidResetId(token)) return { status: 400, error: "Reset link is invalid or expired." };
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return { status: 400, error: "Password and confirmation are required." };
	}
	const password = typeof body.password === "string" ? body.password : "";
	const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";
	const passwordError = validatePassword(password);
	if (passwordError) return { status: 400, error: passwordError };
	if (password !== confirmPassword) {
		return { status: 400, error: "Passwords do not match." };
	}

	const id = hashResetToken(token);
	const request = await passwordResetModel.findActiveRequest(id);
	if (!request) return { status: 400, error: "Reset link is invalid or expired." };
	const user = await findPublicUserById(request.userId);
	if (!user) return { status: 400, error: "Reset link is invalid or expired." };
	const passwordHash = await bcrypt.hash(password, 12);

	try {
		await withTransaction(async (connection) => {
			const activeRequest = await passwordResetModel.findActiveRequest(id, connection);
			if (!activeRequest) throw new InvalidResetRequestError();
			const updated = await updatePassword(activeRequest.userId, passwordHash, connection);
			if (!updated) throw new InvalidResetRequestError();
			const deactivated = await passwordResetModel.deactivateRequest(id, connection);
			if (!deactivated) throw new InvalidResetRequestError();
		});
		try {
			await emailService.sendPasswordChangedEmail(user.email, user.name);
		} catch (error) {
			logger.warn("Password-changed email delivery failed.", {
				code: typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
					? error.code
					: "EMAIL_DELIVERY_ERROR"
			});
		}
		return { success: true };
	} catch (error) {
		if (error.code === "INVALID_RESET_REQUEST") {
			return { status: 400, error: "Reset link is invalid or expired." };
		}
		throw error;
	}
}

module.exports = {
	GENERIC_FORGOT_RESPONSE,
	isResetLinkValid,
	isValidResetId,
	requestPasswordReset,
	resetPassword
};
