import express from "express";
import verifyFirebase from "../middleware/verifyFirebase.js";
import { getLikedVideos, getMyLikes, getMyReactions, handleReaction } from "../controllers/like.controller.js";

const router = express.Router();
router.use(verifyFirebase);
router.get("/mine/all", getMyReactions);
router.get("/mine", getMyLikes);
router.get("/:userId", getLikedVideos);
router.post("/:videoId", handleReaction);

export default router;
