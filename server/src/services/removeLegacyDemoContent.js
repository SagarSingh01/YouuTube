import videoModel from "../models/video.model.js";
import channelModel from "../models/channel.model.js";
import historyModel from "../models/history.model.js";
import commentModel from "../models/comment.model.js";
import commentAuditModel from "../models/commentAudit.model.js";
import commentReportModel from "../models/commentReport.model.js";
import downloadModel from "../models/download.model.js";
import downloadClaimModel from "../models/downloadClaim.model.js";
import watchLaterModel from "../models/watchLater.model.js";
import watchProgressModel from "../models/watchProgress.model.js";
import likeModel from "../models/like.model.js";
import subscriptionModel from "../models/subscription.model.js";

// Remove records created by earlier demo-catalog builds and their dependent activity.
export async function removeLegacyDemoContent() {
    const legacyVideos = await videoModel.collection.find({
        $or: [
            { isDemo: true },
            { demoKey: { $exists: true } },
            { demoSourceUrl: { $exists: true, $ne: "" } },
            { attribution: { $exists: true, $ne: "" } },
        ],
    }, { projection: { _id: 1 } }).toArray();
    const videoIds = legacyVideos.map(({ _id }) => _id);

    const legacyChannels = await channelModel.collection.find({ isDemo: true }, { projection: { _id: 1 } }).toArray();
    const channelIds = legacyChannels.map(({ _id }) => _id);

    if (videoIds.length) {
        const videoFilter = { videoid: { $in: videoIds } };
        await Promise.all([
            historyModel.collection.deleteMany(videoFilter),
            commentReportModel.collection.deleteMany({ video: { $in: videoIds } }),
            commentAuditModel.collection.deleteMany({ video: { $in: videoIds } }),
            downloadModel.collection.deleteMany({ video: { $in: videoIds } }),
            downloadClaimModel.collection.deleteMany({ video: { $in: videoIds } }),
            watchLaterModel.collection.deleteMany(videoFilter),
            watchProgressModel.collection.deleteMany({ video: { $in: videoIds } }),
            likeModel.collection.deleteMany(videoFilter),
            commentModel.collection.deleteMany(videoFilter),
        ]);
        await videoModel.collection.deleteMany({ _id: { $in: videoIds } });
    }

    if (channelIds.length) {
        await subscriptionModel.collection.deleteMany({ channel: { $in: channelIds } });
        await channelModel.collection.deleteMany({ _id: { $in: channelIds } });
    }

    if (videoIds.length || channelIds.length) {
        console.info(`Removed ${videoIds.length} legacy sample video(s) and ${channelIds.length} sample channel(s).`);
    }
}
