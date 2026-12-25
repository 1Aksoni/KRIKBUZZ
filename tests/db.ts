import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { spawn } from "node:child_process";
const redis = spawn("redis-server", [
  "--port",
  process.env.KRIK_TEST_REDIS_PORT || "16390",
  "--bind",
  "127.0.0.1",
  "--save",
  "",
]);
redis.on("exit", () => process.exit(1));
const db = await MongoMemoryReplSet.create({
  binary: { version: "8.0.12" },
  replSet: { count: 1 },
});
console.log(db.getUri("krik"));
process.on("SIGTERM", async () => {
  await db.stop();
  redis.kill();
  process.exit();
});
