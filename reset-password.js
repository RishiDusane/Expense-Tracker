const form = document.querySelector("#reset-password-form");
const passwordInput = document.querySelector("#password");
const confirmPasswordInput = document.querySelector("#confirm-password");
const passwordError = document.querySelector("#password-error");
const confirmPasswordError = document.querySelector("#confirm-password-error");
const statusMessage = document.querySelector("#reset-password-status");
const submitButton = document.querySelector("#reset-password-button");
const resetId = new URLSearchParams(window.location.search).get("id");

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
