import express from "express";
import verifyFirebase from "../middleware/verifyFirebase.js";
import { clearHistory, deleteHistoryItem, getHistory, saveHistory } from "../controllers/history.controller.js";

const router = express.Router();
router.use(verifyFirebase);
router.get("/me", getHistory);
router.delete("/me", clearHistory);
router.delete("/:historyId", deleteHistoryItem);
router.post("/:videoId", saveHistory);
export default router;
