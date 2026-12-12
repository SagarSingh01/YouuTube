import express from "express";
import verifyFirebase, { optionalFirebase } from "../middleware/verifyFirebase.js";
import { createOrUpdateChannel, getChannel, getSubscriptions, toggleSubscription } from "../controllers/channel.controller.js";

const router = express.Router();

router.post("/", verifyFirebase, createOrUpdateChannel);
router.get("/subscriptions/me", verifyFirebase, getSubscriptions);
router.post("/:id/subscribe", verifyFirebase, toggleSubscription);
router.get("/:id", optionalFirebase, getChannel);

export default router;
