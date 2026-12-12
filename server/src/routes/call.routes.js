import express from "express";
import { createCall, getCall, joinCall } from "../controllers/call.controller.js";
import verifyFirebase from "../middleware/verifyFirebase.js";

const router = express.Router();
router.use(verifyFirebase);
router.post("/", createCall);
router.get("/:roomId", getCall);
router.post("/:roomId/join", joinCall);
export default router;
