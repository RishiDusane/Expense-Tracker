const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const { getJwtExpiresIn, getJwtSecret } = require("../config/jwt");
const { getRazorpayConfig } = require("../config/razorpay");
const orderModel = require("../models/orderModel");
const { findPublicUserById, setUserPremium } = require("../models/userModel");
const razorpayGateway = require("./razorpayGateway");
const { withTransaction } = require("./transactionService");

class PurchaseUserNotFoundError extends Error {
	constructor() {
		super("User not found.");
		this.code = "PURCHASE_USER_NOT_FOUND";
	}
}

function issueToken(user) {
	return jwt.sign(
		{ id: Number(user.id), email: user.email, isPremium: Boolean(user.isPremium) },
		getJwtSecret(),
		{ expiresIn: getJwtExpiresIn() }
	);
}

function verifySignature(orderId, paymentId, signature, keySecret) {
	if (!/^[\da-f]{64}$/i.test(signature)) return false;
	const expected = crypto
		.createHmac("sha256", keySecret)
		.update(`${orderId}|${paymentId}`)
		.digest();
	const actual = Buffer.from(signature, "hex");
	return actual.length === expected.length && crypto.timingSafeEqual(expected, actual);
}

function validatePaymentFields(body) {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return { error: "Payment fields are required." };
	}

	const orderId = typeof body.razorpay_order_id === "string"
		? body.razorpay_order_id.trim()
		: "";
	const paymentId = typeof body.razorpay_payment_id === "string"
		? body.razorpay_payment_id.trim()
		: "";
	const signature = typeof body.razorpay_signature === "string"
		? body.razorpay_signature.trim()
		: "";

	if (!orderId || !paymentId || !signature) {
		return { error: "Payment fields are required." };
	}
	if (orderId.length > 100 || paymentId.length > 100) {
		return { error: "Payment fields are invalid." };
	}
	return { orderId, paymentId, signature };
}

async function createPurchaseOrder(userId) {
	const user = await findPublicUserById(userId);
	if (!user) return { status: 404, error: "User not found." };
	if (Boolean(user.isPremium)) return { status: 400, error: "Already a premium user" };

	const { keyId, pricePaise } = getRazorpayConfig();
	const receipt = `prem-${crypto.randomUUID().replace(/-/g, "")}`;
	const razorpayOrder = await razorpayGateway.createOrder({
		amount: pricePaise,
		currency: "INR",
		receipt
	});
	if (!razorpayOrder || typeof razorpayOrder.id !== "string" || !razorpayOrder.id) {
		throw new Error("Razorpay did not return an order ID.");
	}

	await orderModel.createOrder({
		orderId: razorpayOrder.id,
		amount: pricePaise,
		currency: "INR",
		userId
	});

	return { orderId: razorpayOrder.id, amount: pricePaise, currency: "INR", keyId };
}

async function verifyPurchase(userId, body) {
	const validated = validatePaymentFields(body);
	if (validated.error) return { status: 400, error: validated.error };

	const order = await orderModel.findByOrderIdAndUserId(validated.orderId, userId);
	if (!order) return { status: 404, error: "Order not found." };

	const user = await findPublicUserById(userId);
	if (!user) return { status: 404, error: "User not found." };

	if (order.status === "SUCCESSFUL") {
		return { token: issueToken(user), user, alreadyVerified: true };
	}

	const { keySecret } = getRazorpayConfig();
	if (!verifySignature(validated.orderId, validated.paymentId, validated.signature, keySecret)) {
		await orderModel.markFailed(validated.orderId, userId);
		return { status: 400, error: "Payment signature verification failed." };
	}

	let updatedUser;
	try {
		updatedUser = await withTransaction(async (connection) => {
			await orderModel.markSuccessful(validated.orderId, validated.paymentId, userId, connection);
			await setUserPremium(userId, connection);
			const updated = await findPublicUserById(userId, connection);
			if (!updated) throw new PurchaseUserNotFoundError();
			return updated;
		});
	} catch (error) {
		if (error.code === "PURCHASE_USER_NOT_FOUND") return { status: 404, error: "User not found." };
		throw error;
	}

	return { token: issueToken(updatedUser), user: updatedUser, alreadyVerified: false };
}

async function failPurchase(userId, body) {
	const orderId = body && typeof body.razorpay_order_id === "string"
		? body.razorpay_order_id.trim()
		: "";
	if (!orderId || orderId.length > 100) {
		return { status: 400, error: "Razorpay order ID is required." };
	}

	const order = await orderModel.findByOrderIdAndUserId(orderId, userId);
	if (!order) return { status: 404, error: "Order not found." };
	if (order.status === "PENDING") await orderModel.markFailed(orderId, userId);
	return { orderStatus: order.status === "PENDING" ? "FAILED" : order.status };
}

module.exports = { createPurchaseOrder, failPurchase, verifyPurchase };
