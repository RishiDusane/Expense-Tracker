const form = document.querySelector("#forgot-password-form");
const emailInput = document.querySelector("#email");
const emailError = document.querySelector("#email-error");
const statusMessage = document.querySelector("#forgot-password-status");
const submitButton = document.querySelector("#forgot-password-button");

function initializeAuthUi() {
	const themeButton = document.querySelector("#theme-toggle");
	function applyTheme(theme) {
		document.documentElement.dataset.theme = theme;
		const dark = theme === "dark" ||
			(theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
		themeButton.setAttribute("aria-pressed", String(dark));
		themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
	}
	applyTheme(localStorage.getItem("expenseTrackerTheme") || "system");
	window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
		if (!localStorage.getItem("expenseTrackerTheme") || localStorage.getItem("expenseTrackerTheme") === "system") applyTheme("system");
	});
	themeButton.addEventListener("click", () => {
		const nextTheme = themeButton.getAttribute("aria-pressed") === "true" ? "light" : "dark";
		localStorage.setItem("expenseTrackerTheme", nextTheme);
		applyTheme(nextTheme);
	});
}

initializeAuthUi();

form.addEventListener("submit", async (event) => {
	event.preventDefault();
	emailError.textContent = "";
	statusMessage.textContent = "";
	statusMessage.classList.remove("error");
	if (!emailInput.validity.valid || !emailInput.value.trim()) {
		emailError.textContent = "Enter a valid email address.";
		return;
	}

	submitButton.disabled = true;
	try {
		const response = await fetch("/api/password/forgot", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ email: emailInput.value.trim() })
		});
		const result = await response.json();
		if (!response.ok) throw new Error(result.message || "The request could not be completed.");
		statusMessage.textContent = result.message;
	} catch (error) {
		statusMessage.textContent = error.message;
		statusMessage.classList.add("error");
	} finally {
		submitButton.disabled = false;
	}
});
