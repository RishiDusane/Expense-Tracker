const express = require("express");
const { getCurrentUser, loginUser, signupUser } = require("../controllers/authController");
const authMiddleware = require("../middleware/authMiddleware");
const { loginLimiter, sharedAuthLimiter, signupLimiter } = require("../middleware/authRateLimiter");

const router = express.Router();

router.use(sharedAuthLimiter);
router.post("/signup", signupLimiter, signupUser);
router.post("/login", loginLimiter, loginUser);
router.get("/me", authMiddleware, getCurrentUser);

module.exports = router;
