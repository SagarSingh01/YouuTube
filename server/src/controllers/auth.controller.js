import mongoose from "mongoose"
import userModel from "../models/user.model.js"

export async function login(req, res) {
    const { email, name, image } = req.body

    try {
        const isAlreadyExist = await userModel.findOne({ email })
        if (!isAlreadyExist) {
            const user = await userModel.create({
                email, name, image
            })

            return res.status(201).json({
                message: "Account Created Successfully",
                user
            })
        }

    } catch (error) {
        return res.status(500).json({
            message: "Internal Server Error"
        })
    }
}

export async function updateProfile(req, res) {
    const { id: _id } = req.params
    const { channelName, description } = req.body
    if (!mongoose.Types.ObjectId.isValid(_id)) {
        return res.status(404).json({ message: "Not Found" })
    }

    try {
        const updatedProfile = await userModel.findByIdAndUpdate(_id, {
            $set: {
                channelName: channelName,
                description: description
            },
        },
            { new: true }
        )
        return res.status(200).json({
            message: "Profile Updated Successfully",
            updatedProfile
        })
    } catch (error) {
        console.log(error)
        return res.status(500).json({
            message: "Something went wrong"
        })
    }
}