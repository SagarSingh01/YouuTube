import app from "./src/app.js"
import ConnectDB from "./src/db/db.js"
import dotenv from 'dotenv'
dotenv.config()

ConnectDB()

const PORT = process.env.PORT || 1000

app.listen(PORT, () => {
    console.log(`Server is running on Port ${PORT}`)
})