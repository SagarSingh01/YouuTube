import videoModel from "../models/video.model.js";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

export const uploadvideo = async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please select a video file."
            });
        }

        const { videoTitle, videoChannel, uploader } = req.body;

        if (!videoTitle?.trim() || !videoChannel || !uploader) {
            return res.status(400).json({
                message: "Video title, channel and uploader are required."
            });
        }

        // Create uploads directory
        const uploadDir = path.join(process.cwd(), "uploads", "videos");

        await mkdir(uploadDir, { recursive: true });

        // Generate a unique filename
        const extension = path.extname(req.file.originalname);
        const filename = `${randomUUID()}${extension}`;

        const filePath = path.join(uploadDir, filename);

        // Save video to local storage
        await writeFile(filePath, req.file.buffer);

        // Save video details to MongoDB
        const file = new videoModel({
            videoTitle: videoTitle.trim(),
            fileName: req.file.originalname,
            fileType: req.file.mimetype,
            filePath: `/uploads/videos/${filename}`,
            fileSize: req.file.size,
            videoChannel,
            uploader
        });

        await file.save();

        return res.status(201).json({
            message: "Video uploaded successfully.",
            video: file
        });

    } catch (error) {
        console.error("Video Upload Error:", error);

        return res.status(500).json({
            message: "Unable to upload the video."
        });
    }
}

export async function getAllVideo(req, res) {
    try {
        const videos = await videoModel.find()
        return res.status(200).json({
            message: "Videos Fetched Successfully",
            videos
        })
    } catch (error) {
        console.log(error)
        return res.status(500).json({
            message: "Something Went Wrong"
        })
    }
}