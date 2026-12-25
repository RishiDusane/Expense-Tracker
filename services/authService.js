const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getJwtExpiresIn, getJwtSecret } = require("../config/jwt");
const { logger } = require("../config/logger");
const { createUser, findPublicUserById, findUserByEmail } = require("../models/userModel");
const emailService = require("./emailService");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_SALT_ROUNDS = 12;

function normalizeEmail(value) {
	return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function isValidEmail(email) {
	return email.length <= 254 && EMAIL_PATTERN.test(email);
}

function validatePassword(password) {
	if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
		return "Password must be at least 8 characters and no more than 72 bytes.";
	}
	return null;
}

function validateSignup(body) {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return { error: "Please provide your name, email, password, and password confirmation." };
	}

	const name = typeof body.name === "string" ? body.name.trim() : "";
	const email = normalizeEmail(body.email);
	const password = typeof body.password === "string" ? body.password : "";
	const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

	if (!name || name.length > 100) {
		return { error: "Name is required and must be 100 characters or fewer." };
	}
	if (!isValidEmail(email)) {
		return { error: "Enter a valid email address." };
	}
	const passwordError = validatePassword(password);
	if (passwordError) return { error: passwordError };
	if (password !== confirmPassword) {
		return { error: "Passwords do not match." };
	}

	return { name, email, password };
}

function validateLogin(body) {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return { error: "Email and password are required." };
	}

	const email = normalizeEmail(body.email);
	const password = typeof body.password === "string" ? body.password : "";
	if (!isValidEmail(email)) return { error: "Enter a valid email address." };
	if (!password) return { error: "Password is required." };
	return { email, password };
}

async function signup(body) {
	const validated = validateSignup(body);
	if (validated.error) return validated;

	const passwordHash = await bcrypt.hash(validated.password, PASSWORD_SALT_ROUNDS);
	const userId = await createUser({
		name: validated.name,
		email: validated.email,
		password: passwordHash
	});

	const user = await findPublicUserById(userId);
	if (!user) throw new Error("Created user could not be loaded.");
	try {
		await emailService.sendWelcomeEmail(user.name, user.email);
	} catch (error) {
		logger.warn("Welcome email delivery failed.", {
			code: typeof error.code === "string" && /^[A-Z0-9_]{1,64}$/i.test(error.code)
				? error.code
				: "EMAIL_DELIVERY_ERROR"
		});
	}
	return { user };
}

async function login(body) {
	const validated = validateLogin(body);
	if (validated.error) return { status: 400, error: validated.error };

	const user = await findUserByEmail(validated.email);
	if (!user) return { status: 404, error: "User not found" };

	const passwordMatches = await bcrypt.compare(validated.password, user.password);
	if (!passwordMatches) return { status: 401, error: "Incorrect password" };

	const safeUser = {
		id: Number(user.id),
		name: user.name,
		email: user.email,
		isPremium: Boolean(user.isPremium),
		totalExpense: Number(user.totalExpense)
	};
	const token = jwt.sign(
		{ id: safeUser.id, email: safeUser.email, isPremium: safeUser.isPremium },
		getJwtSecret(),
		{ expiresIn: getJwtExpiresIn() }
	);

	return { token, user: safeUser };
}

module.exports = {
	isValidEmail,
	login,
	normalizeEmail,
	signup,
	validateLogin,
	validatePassword,
	validateSignup
};
