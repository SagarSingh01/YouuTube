import dotenv from 'dotenv'
import { createServer } from "node:http"
dotenv.config()

// Load environment configuration before importing modules that read it at startup.
const [{ default: app }, { default: ConnectDB }] = await Promise.all([
    import("./src/app.js"),
    import("./src/db/db.js"),
])
const { attachCallSignaling } = await import("./src/services/callSignaling.js")
const { ensureDemoCatalog } = await import("./src/services/demoCatalog.js")

if (process.env.NODE_ENV === "production") {
    if (!process.env.MEDIA_SIGNING_SECRET || process.env.MEDIA_SIGNING_SECRET.length < 32) {
        throw new Error("Set MEDIA_SIGNING_SECRET to a stable random value with at least 32 characters before production startup.")
    }
    if (process.env.LOGIN_OTP_REQUIRED === "true" && (!process.env.LOGIN_OTP_SECRET || !process.env.DEVICE_HASH_SECRET || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM)) {
        throw new Error("Email OTP is enabled, but its signing secret, device hash secret, and mail provider settings are incomplete.")
    }
}

try {
    await ConnectDB()
} catch (error) {
    const details = error instanceof Error ? error.message : "Unknown connection error."
    console.error("API startup stopped: MongoDB could not be reached. Check MONGO_URI, database network access, and DNS configuration.")
    console.error(details)
    process.exit(1)
}
if (process.env.DEMO_VIDEO_FEED !== "false") {
    try {
        await ensureDemoCatalog()
    } catch (error) {
        console.error("Demo samples could not be seeded; continuing API startup:", error.message)
    }
}

const PORT = process.env.PORT || 1000

const server = createServer(app)
attachCallSignaling(server)
server.listen(PORT, () => {
    console.log(`Server is running on Port ${PORT}`)
})
