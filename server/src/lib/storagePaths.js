import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = fileURLToPath(new URL("../../", import.meta.url));

// Set UPLOAD_DIR to a mounted persistent disk when using filesystem storage.
// The default keeps local development self-contained under server/uploads.
export const uploadDirectory = path.resolve(process.env.UPLOAD_DIR || path.join(serverDirectory, "uploads"));
