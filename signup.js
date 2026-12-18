const signupForm = document.querySelector("#signup-form");
const signupButton = document.querySelector("#signup-button");
const signupStatus = document.querySelector("#signup-status");

const fields = {
	name: document.querySelector("#name"),
	email: document.querySelector("#email"),
	password: document.querySelector("#password"),
	confirmPassword: document.querySelector("#confirm-password")
};

const errorElements = {
	name: document.querySelector("#name-error"),
	email: document.querySelector("#email-error"),
	password: document.querySelector("#password-error"),
	confirmPassword: document.querySelector("#confirm-password-error")
};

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
	const password = fields.password.value;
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
fields.password.addEventListener("input", updatePasswordStrength);

function validateForm() {
	const errors = {};
	const name = fields.name.value.trim();
	const email = fields.email.value.trim();
	const password = fields.password.value;

	if (!name || name.length > 100) errors.name = "Enter your name (up to 100 characters).";
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
		errors.email = "Enter a valid email address.";
	}
	if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
		errors.password = "Use at least 8 characters (up to 72 bytes).";
	}
	if (fields["confirmPassword"].value !== password) {
		errors.confirmPassword = "Passwords do not match.";
	}

	Object.keys(errorElements).forEach((key) => {
		errorElements[key].textContent = errors[key] || "";
		fields[key].setAttribute("aria-invalid", String(Boolean(errors[key])));
	});
	return errors;
}

signupForm.addEventListener("submit", async (event) => {
	event.preventDefault();
	signupStatus.textContent = "";
	signupStatus.classList.remove("error");

	const errors = validateForm();
	if (Object.keys(errors).length > 0) return;

	signupButton.disabled = true;
	try {
		const response = await fetch("/api/auth/signup", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				name: fields.name.value.trim(),
				email: fields.email.value.trim(),
				password: fields.password.value,
				confirmPassword: fields["confirmPassword"].value
			})
		});
		const result = await response.json();
		if (!response.ok) throw new Error(result.message || "Could not create your account.");

		window.location.assign("/login.html");
	} catch (error) {
		signupStatus.textContent = error.message || "Could not create your account. Please try again.";
		signupStatus.classList.add("error");
	} finally {
		signupButton.disabled = false;
	}
});
