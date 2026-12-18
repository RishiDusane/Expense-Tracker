const loginForm = document.querySelector("#login-form");
const loginButton = document.querySelector("#login-button");
const loginStatus = document.querySelector("#login-status");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const emailError = document.querySelector("#email-error");
const passwordError = document.querySelector("#password-error");

function initializeAuthUi() {
	const themeButton = document.querySelector("#theme-toggle");
	const theme = localStorage.getItem("expenseTrackerTheme") || "system";
	function applyTheme(value) {
		document.documentElement.dataset.theme = value;
		const dark = value === "dark" ||
			(value === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
		themeButton.setAttribute("aria-pressed", String(dark));
		themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
	}
	applyTheme(theme);
	window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
		if (!localStorage.getItem("expenseTrackerTheme") || localStorage.getItem("expenseTrackerTheme") === "system") applyTheme("system");
	});
	themeButton.addEventListener("click", () => {
		const nextTheme = themeButton.getAttribute("aria-pressed") === "true" ? "light" : "dark";
		localStorage.setItem("expenseTrackerTheme", nextTheme);
		applyTheme(nextTheme);
	});
	document.querySelectorAll("[data-password-toggle]").forEach((button) => {
		button.addEventListener("click", () => {
			const input = document.getElementById(button.dataset.passwordToggle);
			const showPassword = input.type === "password";
			input.type = showPassword ? "text" : "password";
			button.textContent = showPassword ? "Hide" : "Show";
			button.setAttribute("aria-label", `${showPassword ? "Hide" : "Show"} password`);
		});
	});
}

initializeAuthUi();

function validateLoginForm() {
	const email = emailInput.value.trim();
	const errors = {
		email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254,
		password: passwordInput.value.length === 0
	};

	emailError.textContent = errors.email ? "Enter a valid email address." : "";
	passwordError.textContent = errors.password ? "Password is required." : "";
	emailInput.setAttribute("aria-invalid", String(errors.email));
	passwordInput.setAttribute("aria-invalid", String(errors.password));
	return !errors.email && !errors.password;
}

loginForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	loginStatus.textContent = "";
	if (!validateLoginForm()) return;

	loginButton.disabled = true;
	try {
		const response = await fetch("/api/auth/login", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				email: emailInput.value.trim(),
				password: passwordInput.value
			})
		});
		const result = await response.json();
		if (!response.ok) throw new Error(result.message || "Could not log in.");

		localStorage.setItem("expenseTrackerToken", result.data.token);
		window.location.assign("/index.html");
	} catch (error) {
		loginStatus.textContent = error.message || "Could not log in. Please try again.";
	} finally {
		loginButton.disabled = false;
	}
});
