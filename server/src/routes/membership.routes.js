import express from "express";
import verifyFirebase from "../middleware/verifyFirebase.js";
import { cancelMembership, createPaymentOrder, getMyMembership, getPaymentHistory, getPlans, markPaymentCancelled, verifyPayment } from "../controllers/membership.controller.js";

const router = express.Router();
router.get("/plans", getPlans);
router.use(verifyFirebase);
router.get("/me", getMyMembership);
router.get("/history", getPaymentHistory);
router.post("/order", createPaymentOrder);
router.post("/verify", verifyPayment);
router.post("/cancel/:orderId", markPaymentCancelled);
router.post("/cancel", cancelMembership);
export default router;
