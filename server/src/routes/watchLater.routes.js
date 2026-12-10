import express from "express";
import {
  getallwatchlater,
  handlewatchlater,
} from "../controllers/watchLater.controller.js";

const router = express.Router();

router.get("/:userId", getallwatchlater);
router.post("/:videoId", handlewatchlater);

export default router;