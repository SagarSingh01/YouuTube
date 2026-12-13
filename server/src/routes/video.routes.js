import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import verifyFirebase, { optionalFirebase } from "../middleware/verifyFirebase.js";
import { deleteVideo, getAllVideo, getChannelVideos, getVideo, getVideoSuggestions, reportUnavailableDemoVideo, uploadVideo } from "../controllers/video.controller.js";
import { uploadDirectory } from "../lib/storagePaths.js";

const router = express.Router();
const temporaryDirectory = path.join(uploadDirectory, "tmp");
fs.mkdirSync(temporaryDirectory, { recursive: true });

const upload = multer({
    storage: multer.diskStorage({
        destination: temporaryDirectory,
        filename: (_request, file, callback) => callback(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: 500 * 1024 * 1024, files: 2, fields: 8, fieldSize: 6000 },
    fileFilter: (_request, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const extensionsByType = {
            "video/mp4": [".mp4"],
            "video/webm": [".webm"],
            "video/quicktime": [".mov", ".qt"],
            "video/x-matroska": [".mkv"],
            "image/jpeg": [".jpg", ".jpeg"],
            "image/png": [".png"],
            "image/webp": [".webp"],
        };
        const validField = file.fieldname === "video" ? file.mimetype.startsWith("video/") : file.fieldname === "thumbnail" && file.mimetype.startsWith("image/");
        const supported = validField && (extensionsByType[file.mimetype] || []).includes(extension);
        callback(supported ? null : new Error("Use an MP4, WebM, MOV, or MKV video and a JPG, PNG, or WebP thumbnail."), supported);
    },
});

function parseUpload(req, res, next) {
    upload.fields([{ name: "video", maxCount: 1 }, { name: "thumbnail", maxCount: 1 }])(req, res, (error) => {
        if (!error) return next();
        Object.values(req.files || {}).flat().forEach((file) => fs.unlink(file.path, () => {}));
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ message: error.code === "LIMIT_FILE_SIZE" ? "Video files must be 500 MB or smaller." : error.message });
    });
}

router.post("/upload", verifyFirebase, parseUpload, uploadVideo);
router.get("/suggest", optionalFirebase, getVideoSuggestions);
router.get("/get", optionalFirebase, getAllVideo);
router.get("/channel/:ownerId", optionalFirebase, getChannelVideos);
router.post("/:videoId/unavailable", optionalFirebase, reportUnavailableDemoVideo);
router.get("/:videoId", optionalFirebase, getVideo);
router.delete("/:videoId", verifyFirebase, deleteVideo);

export default router;
