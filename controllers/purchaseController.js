const { createPurchaseOrder, failPurchase, verifyPurchase } = require("../services/purchaseService");

function sendPurchaseError(res, status, message) {
	return res.status(status).json({ success: false, message, data: null });
}

async function createOrder(req, res, next) {
	try {
		const result = await createPurchaseOrder(req.user.id);
		if (result.error) return sendPurchaseError(res, result.status, result.error);
		return res.status(201).json({ success: true, data: result });
	} catch (error) {
		return next(error);
	}
}

async function verifyPayment(req, res, next) {
	try {
		const result = await verifyPurchase(req.user.id, req.body);
		if (result.error) return sendPurchaseError(res, result.status, result.error);
		return res.status(200).json({
			success: true,
			message: result.alreadyVerified ? "Payment was already verified." : "Premium account activated.",
			data: {
				token: result.token,
				user: {
					id: Number(result.user.id),
					name: result.user.name,
					email: result.user.email,
					isPremium: Boolean(result.user.isPremium),
					totalExpense: Number(result.user.totalExpense)
				}
			}
		});
	} catch (error) {
		return next(error);
	}
}

async function markPaymentFailed(req, res, next) {
	try {
		const result = await failPurchase(req.user.id, req.body);
		if (result.error) return sendPurchaseError(res, result.status, result.error);
		return res.status(200).json({
			success: true,
			message: "Payment status recorded.",
			data: { status: result.orderStatus }
		});
	} catch (error) {
		return next(error);
	}
}

module.exports = { createOrder, markPaymentFailed, verifyPayment };
