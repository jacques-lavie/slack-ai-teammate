/**
 * The config speaks in Slack-shaped IDs (U…, C…). On Mattermost and Teams, this prints the one
 * that stands for a user or a conversation of the platform, to write in `access.admins`,
 * `access.denyChannels`, `behavior.ambient.channels` or `fantomes.members`.
 *
 *   npm run platform-id -- user <the platform's user ID>
 *   npm run platform-id -- channel <the platform's channel ID> [public|private|dm|group]
 *
 * The same ID always gives the same result: nothing is stored, nothing is sent.
 */
import { channelIdFor, userIdFor, type ChannelKind } from "../src/platforms/bridge.js";

const [what, id, kind = "public"] = process.argv.slice(2);
const kinds = ["public", "private", "dm", "group"];
if (what === "user" && id) console.log(userIdFor(id));
else if (what === "channel" && id && kinds.includes(kind)) console.log(channelIdFor(id, kind as ChannelKind));
else console.log("Usage: npm run platform-id -- user <id> | channel <id> [public|private|dm|group]");
