const Razorpay = require("razorpay");
const { getRazorpayConfig } = require("../config/razorpay");

async function createOrder(orderDetails) {
	const { keyId, keySecret } = getRazorpayConfig();
	const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
	return client.orders.create(orderDetails);
}

module.exports = { createOrder };
