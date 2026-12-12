import express from "express";
import verifyFirebase from "../middleware/verifyFirebase.js";
import { getWatchLater, toggleWatchLater } from "../controllers/watchLater.controller.js";

const router = express.Router();
router.use(verifyFirebase);
router.get("/me", getWatchLater);
router.post("/:videoId", toggleWatchLater);
export default router;
