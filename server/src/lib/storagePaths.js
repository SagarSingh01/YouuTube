import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = fileURLToPath(new URL("../../", import.meta.url));

export const uploadDirectory = path.join(serverDirectory, "uploads");
