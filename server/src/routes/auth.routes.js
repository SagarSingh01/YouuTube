import express from 'express'
import * as authController from '../controllers/auth.controller.js'
import verifyFirebase from '../middleware/verifyFirebase.js'

const router = express.Router()

router.post('/login', authController.login)
router.post('/otp/verify', authController.verifyLoginOtp)

router.patch('/profile', verifyFirebase, authController.updateProfile)
router.get('/security/logins', verifyFirebase, authController.getLoginHistory)
router.get('/security/devices', verifyFirebase, authController.getTrustedDevices)
router.delete('/security/devices/:deviceId', verifyFirebase, authController.revokeTrustedDevice)

export default router
