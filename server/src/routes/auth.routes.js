import express from 'express'
import * as authController from '../controllers/auth.controller.js'

const router = express.Router()

router.post('/login', authController.login)

router.patch('/update/:id', authController.updateProfile)

export default router