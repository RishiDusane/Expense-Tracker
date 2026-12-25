const assert = require("node:assert/strict");
const { test } = require("node:test");
const { cleanReply } = require("../services/aiService");

test("FinBot cleanup converts Markdown lists and tables without changing amounts or hyphenated words", () => {
	const reply = cleanReply([
		"**Your recorded spending is ₹1,250.50 this month.**",
		"",
		"| Category | Amount |",
		"|:---|---:|",
		"| Food | ₹1,200.00 |",
		"- month-over-month spending is up",
		"2. Review *recorded* subscriptions."
	].join("\n"));

	assert.match(reply, /^Your recorded spending is ₹1,250\.50 this month\.$/m);
	assert.match(reply, /^• Food — ₹1,200\.00$/m);
	assert.match(reply, /^• month-over-month spending is up$/m);
	assert.match(reply, /^• Review recorded subscriptions\.$/m);
	assert.doesNotMatch(reply, /[|*_`]/);
	assert.doesNotMatch(reply, /Category — Amount/);
});

test("FinBot cleanup removes heading and inline Markdown syntax", () => {
	assert.equal(
		cleanReply("# Summary\nSpend was **₹2,000**; `rent` is unchanged."),
		"Summary\nSpend was ₹2,000; rent is unchanged."
	);
});
