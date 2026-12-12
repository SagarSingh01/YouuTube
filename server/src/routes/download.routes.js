import express from "express";
import verifyFirebase from "../middleware/verifyFirebase.js";
import { authorizeDownload, getDownloadQuota, getDownloadStatus, getDownloads, sendAuthorizedDownload } from "../controllers/download.controller.js";

const router = express.Router();
router.get("/file/:recordId", sendAuthorizedDownload);
router.use(verifyFirebase);
router.get("/quota", getDownloadQuota);
router.get("/me", getDownloads);
router.get("/status/:videoId", getDownloadStatus);
router.post("/:videoId", authorizeDownload);
export default router;
