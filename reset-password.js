const form = document.querySelector("#reset-password-form");
const passwordInput = document.querySelector("#password");
const confirmPasswordInput = document.querySelector("#confirm-password");
const passwordError = document.querySelector("#password-error");
const confirmPasswordError = document.querySelector("#confirm-password-error");
const statusMessage = document.querySelector("#reset-password-status");
const submitButton = document.querySelector("#reset-password-button");
const resetId = new URLSearchParams(window.location.search).get("id");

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

function updatePasswordStrength() {
	const password = passwordInput.value;
	const checks = [
		password.length >= 8,
		password.length >= 12,
		/[a-z]/.test(password) && /[A-Z]/.test(password),
		/\d/.test(password),
		/[^A-Za-z0-9]/.test(password)
	];
	const score = password ? checks.filter(Boolean).length : 0;
	const labels = ["Use at least 8 characters.", "Weak password", "Fair password", "Good password", "Strong password", "Very strong password"];
	const bar = document.querySelector("#password-strength-bar");
	const note = document.querySelector("#password-strength");
	bar.style.width = `${score * 20}%`;
	bar.style.backgroundColor = score < 2 ? "var(--danger)" : score < 4 ? "var(--warning)" : "var(--success)";
	note.textContent = labels[score];
}

initializeAuthUi();
passwordInput.addEventListener("input", updatePasswordStrength);

form.addEventListener("submit", async (event) => {
	event.preventDefault();
	passwordError.textContent = "";
	confirmPasswordError.textContent = "";
	statusMessage.textContent = "";
	statusMessage.classList.remove("error");
	let valid = true;

	if (passwordInput.value.length < 8 || new TextEncoder().encode(passwordInput.value).length > 72) {
		passwordError.textContent = "Password must be at least 8 characters and no more than 72 bytes.";
		valid = false;
	}
	if (passwordInput.value !== confirmPasswordInput.value) {
		confirmPasswordError.textContent = "Passwords do not match.";
		valid = false;
	}
	if (!resetId) {
		statusMessage.textContent = "This password reset link is invalid or has expired.";
		statusMessage.classList.add("error");
		return;
	}
	if (!valid) return;

	submitButton.disabled = true;
	try {
		const response = await fetch(`/api/password/reset/${encodeURIComponent(resetId)}`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				password: passwordInput.value,
				confirmPassword: confirmPasswordInput.value
			})
		});
		const result = await response.json();
		if (!response.ok) throw new Error(result.message || "Could not reset the password.");
		form.hidden = true;
		statusMessage.textContent = `${result.message} You can now sign in.`;
	} catch (error) {
		statusMessage.textContent = error.message;
		statusMessage.classList.add("error");
	} finally {
		submitButton.disabled = false;
	}
});
