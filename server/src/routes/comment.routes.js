import express from "express";
import {
    deletecomment,
    editcomment,
    getallcomment,
    getCommentHistory,
    getModerationAudit,
    getModerationReports,
    postcomment,
    reactToComment,
    reportComment,
    requireCommentModerator,
    resolveCommentReport,
    translateComment,
    translateCallMessage,
} from "../controllers/comment.controller.js";
import verifyFirebase, { optionalFirebase } from "../middleware/verifyFirebase.js";

const router = express.Router();
router.get("/moderation/reports", verifyFirebase, requireCommentModerator, getModerationReports);
router.get("/moderation/audit", verifyFirebase, requireCommentModerator, getModerationAudit);
router.patch("/moderation/reports/:reportId", verifyFirebase, requireCommentModerator, resolveCommentReport);
router.get("/history/:id", verifyFirebase, getCommentHistory);
router.get("/:videoid", optionalFirebase, getallcomment);

router.use(verifyFirebase);
router.post("/postcomment", postcomment);
router.delete("/deletecomment/:id", deletecomment);
router.post("/editcomment/:id", editcomment);
router.post("/:id/reaction", reactToComment);
router.post("/:id/report", reportComment);
router.post("/translate", translateComment);
router.post("/translate-text", translateCallMessage);

export default router;
