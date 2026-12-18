const express = require("express");
const {
	completePasswordResetLimiter,
	forgotPasswordLimiter,
	sharedAuthLimiter
} = require("../middleware/authRateLimiter");
const {
	forgotPassword,
	resetPasswordWithLink,
	validateResetLink
} = require("../controllers/passwordController");

const router = express.Router();

router.use(sharedAuthLimiter);
router.post("/forgot", forgotPasswordLimiter, forgotPassword);
router.get("/reset/:id", validateResetLink);
router.post("/reset/:id", completePasswordResetLimiter, resetPasswordWithLink);

module.exports = router;
