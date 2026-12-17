import express from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import verifyFirebase from "../middleware/verifyFirebase.js";
import { uploadDirectory } from "../lib/storagePaths.js";
import {
    getStudioComments,
    getStudioOverview,
    getStudioVideos,
    updateStudioBranding,
    updateStudioVideo,
} from "../controllers/studio.controller.js";

const router = express.Router();
const temporaryDirectory = path.join(uploadDirectory, "tmp");
fs.mkdirSync(temporaryDirectory, { recursive: true });
const artworkUpload = multer({
    storage: multer.diskStorage({
        destination: temporaryDirectory,
        filename: (_request, file, callback) => callback(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
    }),
    limits: { fileSize: 8 * 1024 * 1024, files: 2, fields: 4, fieldSize: 6000 },
    fileFilter: (_request, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const supported = file.mimetype === "image/jpeg" && [".jpg", ".jpeg"].includes(extension)
            || file.mimetype === "image/png" && extension === ".png"
            || file.mimetype === "image/webp" && extension === ".webp";
        const acceptedField = ["channelImage", "banner"].includes(file.fieldname);
        callback(supported && acceptedField ? null : new Error("Use a JPG, PNG, or WebP image for channel artwork."), supported && acceptedField);
    },
});

function parseBranding(req, res, next) {
    artworkUpload.fields([{ name: "channelImage", maxCount: 1 }, { name: "banner", maxCount: 1 }])(req, res, (error) => {
        if (!error) return next();
        Object.values(req.files || {}).flat().forEach((file) => fs.unlink(file.path, () => {}));
        const tooLarge = error.code === "LIMIT_FILE_SIZE";
        return res.status(tooLarge ? 413 : 400).json({ message: tooLarge ? "Channel images must be 8 MB or smaller." : error.message });
    });
}

router.use(verifyFirebase);
router.post("/branding", parseBranding, updateStudioBranding);
router.get("/overview", getStudioOverview);
router.get("/videos", getStudioVideos);
router.patch("/videos/:videoId", updateStudioVideo);
router.get("/comments", getStudioComments);

export default router;
