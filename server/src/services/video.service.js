const ImageKit = require("@imagekit/nodejs");

const client = new ImageKit({
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY
})

async function uploadFile(file) {

    const result = await client.files.upload({
        file,
        fileName: `video_${Date.now()}`,
        folder: "YouuTube/video"
    })

    return result
}

export default uploadFile