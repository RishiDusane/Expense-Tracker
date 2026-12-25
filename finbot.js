(function () {
	const TOKEN_KEY = "expenseTrackerToken";
	const WELCOME_MESSAGE = "Hi! I'm FinBot, your personal finance assistant. I can help you understand your spending, track expenses and discover ways to save money.";
	const prompts = [
		"How much did I spend this month?",
		"What is my biggest expense category?",
		"Compare this month with last month.",
		"Show my recent transactions.",
		"How can I save more money?",
		"Give me a monthly spending summary."
	];

	const button = document.querySelector("#finbot-button");
	const panel = document.querySelector("#finbot-panel");
	const closeButton = document.querySelector("#finbot-close");
	const clearButton = document.querySelector("#finbot-clear");
	const messages = document.querySelector("#finbot-messages");
	const input = document.querySelector("#finbot-input");
	const sendButton = document.querySelector("#finbot-send");
	const promptsContainer = document.querySelector("#finbot-prompts");
	let history = [];
	let sending = false;

	function appendTextWithAmounts(parent, text) {
		const amountPattern = /₹\s?-?\d[\d,]*(?:\.\d+)?/g;
		let lastIndex = 0;
		let match;
		while ((match = amountPattern.exec(text)) !== null) {
			parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
			const amount = document.createElement("span");
			amount.className = "finbot-amount";
			amount.textContent = match[0];
			parent.appendChild(amount);
			lastIndex = amountPattern.lastIndex;
		}
		parent.appendChild(document.createTextNode(text.slice(lastIndex)));
	}

	function renderAssistantText(bubble, text) {
		let list = null;
		String(text).split(/\r?\n/).forEach((line) => {
			const point = line.match(/^\s*•\s+(.+)$/);
			if (point) {
				if (!list) {
					list = document.createElement("ul");
					list.className = "finbot-points";
					bubble.appendChild(list);
				}
				const item = document.createElement("li");
				appendTextWithAmounts(item, point[1]);
				list.appendChild(item);
				return;
			}
			list = null;
			if (!line.trim()) return;
			const paragraph = document.createElement("p");
			paragraph.className = "finbot-paragraph";
			appendTextWithAmounts(paragraph, line);
			bubble.appendChild(paragraph);
		});
	}

	function appendMessage(role, text) {
		const row = document.createElement("div");
		row.className = `finbot-message finbot-message-${role}`;
		const bubble = document.createElement("div");
		bubble.className = "finbot-bubble";
		if (role === "assistant") renderAssistantText(bubble, text);
		else bubble.textContent = text;
		row.appendChild(bubble);
		messages.appendChild(row);
		messages.scrollTop = messages.scrollHeight;
	}

	function setWelcome() {
		messages.replaceChildren();
		appendMessage("assistant", WELCOME_MESSAGE);
		promptsContainer.replaceChildren();
		prompts.forEach((prompt) => {
			const buttonItem = document.createElement("button");
			buttonItem.type = "button";
			buttonItem.className = "finbot-prompt";
			buttonItem.textContent = prompt;
			buttonItem.addEventListener("click", () => sendMessage(prompt));
			promptsContainer.appendChild(buttonItem);
		});
		history = [];
	}

	function setOpen(open) {
		panel.hidden = !open;
		button.setAttribute("aria-expanded", String(open));
		if (open) {
			window.setTimeout(() => input.focus(), 180);
		}
	}

	function setTyping(show) {
		const existing = document.querySelector("#finbot-typing");
		if (!show) {
			if (existing) existing.remove();
			return;
		}
		if (existing) return;
		const row = document.createElement("div");
		row.id = "finbot-typing";
		row.className = "finbot-message finbot-message-assistant";
		const bubble = document.createElement("div");
		bubble.className = "finbot-bubble finbot-typing";
		bubble.setAttribute("aria-label", "FinBot is typing");
		for (let index = 0; index < 3; index += 1) {
			bubble.appendChild(document.createElement("span"));
		}
		row.appendChild(bubble);
		messages.appendChild(row);
		messages.scrollTop = messages.scrollHeight;
	}

	async function sendMessage(text) {
		const message = String(text || "").trim();
		if (!message || sending) return;
		sending = true;
		sendButton.disabled = true;
		input.value = "";
		appendMessage("user", message);
		promptsContainer.hidden = true;
		setTyping(true);

		try {
			const token = localStorage.getItem(TOKEN_KEY);
			const response = await fetch("/api/chat", {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					Authorization: `Bearer ${token}`
				},
				body: JSON.stringify({
					message,
					history: history.slice(-10)
				})
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error || "FinBot is unavailable right now.");
			setTyping(false);
			appendMessage("assistant", data.reply);
			history.push({ role: "user", content: message });
			history.push({ role: "assistant", content: data.reply });
			history = history.slice(-10);
		} catch (error) {
			setTyping(false);
			appendMessage("assistant", error.message || "FinBot is unavailable right now. Please try again.");
		} finally {
			sending = false;
			sendButton.disabled = false;
			input.focus();
		}
	}

	button.addEventListener("click", () => setOpen(panel.hidden));
	closeButton.addEventListener("click", () => setOpen(false));
	clearButton.addEventListener("click", setWelcome);
	sendButton.addEventListener("click", () => sendMessage(input.value));
	input.addEventListener("keydown", (event) => {
		if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			sendMessage(input.value);
		}
	});

	setWelcome();
})();
