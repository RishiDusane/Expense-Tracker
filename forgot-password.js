const form = document.querySelector("#forgot-password-form");
const emailInput = document.querySelector("#email");
const emailError = document.querySelector("#email-error");
const statusMessage = document.querySelector("#forgot-password-status");
const submitButton = document.querySelector("#forgot-password-button");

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
