import express from "express";
import cors from "cors";
import path from "path";
import authRoutes from "./routes/auth.routes.js";
import videoRoutes from "./routes/video.routes.js";
import commentRoutes from "./routes/comment.routes.js"
import likeRoutes from "./routes/like.routes.js"
import historyRoutes from "./routes/history.routes.js"
import watchLaterRoutes from "./routes/watchLater.routes.js"

const app = express();

const corsOption = {
    origin: process.env.CLIENT_URL,
    credentials: true
}

app.use(cors(corsOption));

app.use(express.json());

// Serve uploaded videos
const uploadPath = path.resolve(process.cwd(), "uploads");

app.use("/uploads", express.static(uploadPath));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/video", videoRoutes);
app.use("/api/comment", commentRoutes);
app.use("/api/like", likeRoutes)
app.use("/api/history", historyRoutes)
app.use("/api/watch-later", watchLaterRoutes)

export default app;