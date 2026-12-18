const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { createOrder, markPaymentFailed, verifyPayment } = require("../controllers/purchaseController");

const router = express.Router();

router.use(authMiddleware);
router.post("/create-order", createOrder);
router.post("/verify", verifyPayment);
router.post("/failed", markPaymentFailed);

module.exports = router;
