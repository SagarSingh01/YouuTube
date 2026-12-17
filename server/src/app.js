import express from "express";
import cors from "cors";
import path from "path";
import authRoutes from "./routes/auth.routes.js";
import videoRoutes from "./routes/video.routes.js";
import commentRoutes from "./routes/comment.routes.js"
import likeRoutes from "./routes/like.routes.js"
import historyRoutes from "./routes/history.routes.js"
import watchLaterRoutes from "./routes/watchLater.routes.js"
import channelRoutes from "./routes/channel.routes.js"
import watchProgressRoutes from "./routes/watchProgress.routes.js"
import callRoutes from "./routes/call.routes.js"
import membershipRoutes from "./routes/membership.routes.js"
import { streamMedia } from "./controllers/video.controller.js"
import downloadRoutes from "./routes/download.routes.js"
import studioRoutes from "./routes/studio.routes.js"
import { uploadDirectory } from "./lib/storagePaths.js";

const app = express();
if (process.env.TRUST_PROXY) {
    const proxySetting = process.env.TRUST_PROXY.trim();
    const trustProxy = proxySetting === "true"
        ? 1
        : /^\d+$/.test(proxySetting)
            ? Number(proxySetting)
            : proxySetting;
    app.set("trust proxy", trustProxy);
}

app.disable("x-powered-by");
app.use((_request, response, next) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    response.setHeader("Permissions-Policy", "camera=(self), microphone=(self), display-capture=(self), geolocation=()");
    next();
});

const localOrigins = process.env.NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"];
const allowedOrigins = new Set([
    ...localOrigins,
    ...(process.env.CLIENT_URL || "").split(",").map((origin) => origin.trim()).filter(Boolean),
]);

const corsOption = {
    origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Call-Invite-Key", "X-Device-Id"],
};

app.use(cors(corsOption));

app.use(express.json({ limit: "700kb" }));

app.get("/health", (_request, response) => response.status(200).json({ status: "ok" }));

// Serve uploaded videos
app.use("/uploads/thumbnails", express.static(path.join(uploadDirectory, "thumbnails"), { maxAge: "1d", immutable: true }));
app.get("/media/:videoId", streamMedia);

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/channel", channelRoutes);
app.use("/api/progress", watchProgressRoutes);
app.use("/api/calls", callRoutes);
app.use("/api/membership", membershipRoutes);
app.use("/api/downloads", downloadRoutes);
app.use("/api/studio", studioRoutes);
app.use("/api/video", videoRoutes);
app.use("/api/comment", commentRoutes);
app.use("/api/like", likeRoutes)
app.use("/api/history", historyRoutes)
app.use("/api/watch-later", watchLaterRoutes)

app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    const status = Number(error.status || error.statusCode);
    const safeStatus = status >= 400 && status <= 599 ? status : 500;
    if (safeStatus >= 500) console.error("API request failed:", error.message);
    return response.status(safeStatus).json({
        message: safeStatus === 500 ? "Something went wrong. Please try again." : error.message,
    });
});

export default app;
