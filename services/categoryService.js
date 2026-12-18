const CATEGORY_KEYWORDS = [
	{
		category: "Food",
		keywords: ["pizza", "lunch", "grocery", "groceries", "restaurant", "coffee", "breakfast", "dinner"]
	},
	{
		category: "Travel",
		keywords: ["uber", "bus", "petrol", "train", "taxi", "flight", "metro"]
	},
	{
		category: "Rent",
		keywords: ["rent", "electricity", "wifi", "internet", "utilities"]
	},
	{
		category: "Shopping",
		keywords: ["amazon", "shirt", "shoes", "clothing", "shopping"]
	},
	{
		category: "Salary",
		keywords: ["salary", "bonus", "paycheck"]
	}
];

function escapeRegex(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function suggestCategory(description) {
	const value = typeof description === "string" ? description.trim() : "";
	for (const mapping of CATEGORY_KEYWORDS) {
		for (const keyword of mapping.keywords) {
			const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(keyword)}(?=$|[^a-z0-9])`, "i");
			if (pattern.test(value)) return mapping.category;
		}
	}
	return "Other";
}

module.exports = { suggestCategory };
