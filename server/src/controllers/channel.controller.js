import mongoose from "mongoose";
import channelModel from "../models/channel.model.js";
import userModel from "../models/user.model.js";
import subscriptionModel from "../models/subscription.model.js";

export async function createOrUpdateChannel(req, res) {
    const { name, description = "" } = req.body;
    if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Channel name is required." });
    }

    try {
        const owner = await userModel.findById(req.account._id);
        if (!owner) return res.status(404).json({ message: "Account not found." });

        const channel = await channelModel.findOneAndUpdate(
            { owner: owner._id },
            {
                $set: {
                    name: name.trim(),
                    handle: name.trim().replace(/\s+/g, "").toLowerCase(),
                    description: String(description).trim().slice(0, 1000),
                    image: owner.image || "",
                },
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );

        const updatedOwner = await userModel.findByIdAndUpdate(
            owner._id,
            { $set: { channelId: channel._id, channelName: channel.name, description: channel.description } },
            { new: true }
        );

        return res.status(200).json({ message: "Channel saved.", channel, user: updatedOwner });
    } catch (error) {
        console.error("Channel save error:", error);
        return res.status(500).json({ message: "Unable to save this channel." });
    }
}

export async function getChannel(req, res) {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(404).json({ message: "Channel not found." });
    }

    try {
        let channel = await channelModel.findById(id);
        if (!channel) channel = await channelModel.findOne({ owner: id });

        // Bring channels created before the channel collection into the new model.
        if (!channel) {
            const owner = await userModel.findById(id);
            if (owner?.channelName) {
                channel = await channelModel.findOneAndUpdate(
                    { owner: owner._id },
                    {
                        $setOnInsert: {
                            name: owner.channelName,
                            handle: owner.channelName.replace(/\s+/g, "").toLowerCase(),
                            description: owner.description || "",
                            image: owner.image || "",
                        },
                    },
                    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
                );
                if (channel && !owner.channelId) {
                    await userModel.findByIdAndUpdate(owner._id, { $set: { channelId: channel._id } });
                }
            }
        }

        if (!channel || (channel.isDemo && process.env.DEMO_VIDEO_FEED === "false")) return res.status(404).json({ message: "Channel not found." });
        return res.status(200).json({ channel: {
            _id: String(channel._id),
            name: channel.name,
            handle: channel.handle,
            description: channel.description,
            image: channel.image,
            banner: channel.banner,
            subscribers: channel.subscribers,
            isDemo: Boolean(channel.isDemo),
            isOwner: Boolean(req.account?._id && String(channel.owner) === String(req.account._id)),
            createdAt: channel.createdAt,
        } });
    } catch (error) {
        console.error("Channel fetch error:", error);
        return res.status(500).json({ message: "Unable to load this channel." });
    }
}

export async function toggleSubscription(req, res) {
    const { id: channelId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(channelId)) {
        return res.status(400).json({ message: "A valid channel is required." });
    }

    try {
        const [channel, subscriber] = await Promise.all([
            channelModel.findById(channelId),
            userModel.findById(req.account._id),
        ]);
        if (!channel || !subscriber) return res.status(404).json({ message: "Channel or account not found." });
        if (channel.isDemo && process.env.DEMO_VIDEO_FEED === "false") return res.status(404).json({ message: "This sample channel is not available." });
        if (String(channel.owner) === String(subscriber._id)) {
            return res.status(400).json({ message: "You cannot subscribe to your own channel." });
        }

        const membership = { subscriber: subscriber._id, channel: channel._id };
        let subscribed;
        const removed = await subscriptionModel.findOneAndDelete(membership);
        if (removed) {
            await channelModel.updateOne({ _id: channel._id, subscribers: { $gt: 0 } }, { $inc: { subscribers: -1 } });
            subscribed = false;
        } else {
            try {
                await subscriptionModel.create(membership);
                await channelModel.updateOne({ _id: channel._id }, { $inc: { subscribers: 1 } });
                subscribed = true;
            } catch (error) {
                if (error?.code !== 11000) throw error;
                subscribed = true;
            }
        }

        const updatedChannel = await channelModel.findById(channel._id).select("subscribers");
        return res.status(200).json({ subscribed, subscribers: updatedChannel.subscribers });
    } catch (error) {
        if (error?.code === 11000) {
            const updatedChannel = await channelModel.findById(channelId).select("subscribers");
            return res.status(200).json({ subscribed: true, subscribers: updatedChannel?.subscribers || 0 });
        }
        console.error("Subscription update error:", error);
        return res.status(500).json({ message: "Unable to update your subscription." });
    }
}

export async function getSubscriptions(req, res) {
    try {
        const subscriptions = await subscriptionModel.find({ subscriber: req.account._id }).select("channel").lean();
        const channels = await channelModel.find({ _id: { $in: subscriptions.map((item) => item.channel) } }).select("name handle description image banner subscribers isDemo createdAt").lean();
        return res.status(200).json({ channels: channels.map((channel) => ({
            _id: String(channel._id),
            name: channel.name,
            handle: channel.handle,
            description: channel.description,
            image: channel.image,
            banner: channel.banner,
            subscribers: channel.subscribers,
            isDemo: Boolean(channel.isDemo),
            createdAt: channel.createdAt,
        })) });
    } catch (error) {
        console.error("Subscription fetch error:", error);
        return res.status(500).json({ message: "Unable to load your subscriptions." });
    }
}
