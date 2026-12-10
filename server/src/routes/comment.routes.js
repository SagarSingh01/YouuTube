import express from "express";
import { deletecomment, getallcomment, postcomment, editcomment } from "../controllers/comment.controller.js";


const router = express.Router();
router.get("/:videoid", getallcomment);
router.post("/postcomment", postcomment);
router.delete("/deletecomment/:id", deletecomment);
router.post("/editcomment/:id", editcomment);

export default router;