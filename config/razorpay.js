const DEFAULT_PREMIUM_PRICE_PAISE = 49900;

function getRazorpayConfig() {
	const keyId = typeof process.env.RAZORPAY_KEY_ID === "string"
		? process.env.RAZORPAY_KEY_ID.trim()
		: "";
	const keySecret = typeof process.env.RAZORPAY_KEY_SECRET === "string"
		? process.env.RAZORPAY_KEY_SECRET.trim()
		: "";

	if (!keyId || !keySecret) {
		throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured.");
	}
	if (!keyId.startsWith("rzp_test_")) {
		throw new Error("RAZORPAY_KEY_ID must be a Razorpay test-mode key.");
	}

	const configuredPrice = process.env.PREMIUM_PRICE_PAISE;
	const pricePaise = configuredPrice && configuredPrice.trim()
		? Number(configuredPrice)
		: DEFAULT_PREMIUM_PRICE_PAISE;
	if (!Number.isSafeInteger(pricePaise) || pricePaise <= 0) {
		throw new Error("PREMIUM_PRICE_PAISE must be a positive integer.");
	}

	return { keyId, keySecret, pricePaise };
}

function assertRazorpayConfig() {
	getRazorpayConfig();
}

module.exports = { assertRazorpayConfig, getRazorpayConfig };
