import express from 'express'
import multer from 'multer'
import { getAllVideo, uploadvideo } from '../controllers/video.controller.js'

const router = express.Router()

const upload = multer({
    storage: multer.memoryStorage()
})

router.post('/upload', upload.single("video"), uploadvideo)

router.get('/get', getAllVideo)

export default router