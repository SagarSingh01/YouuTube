import express from "express";
import { getWatchProgress, saveWatchProgress } from "../controllers/watchProgress.controller.js";
import verifyFirebase from "../middleware/verifyFirebase.js";

const router = express.Router();
router.use(verifyFirebase);
router.get("/:videoId", getWatchProgress);
router.put("/:videoId", saveWatchProgress);
export default router;
