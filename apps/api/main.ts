import "dotenv/config";
import "./render";
import { createServer } from "node:http";
import { app, advance } from "./routes";
import { register } from "./auth";
import { connect } from "./store";
import { startJobs } from "./jobs";
import { hub } from "./hub";
await connect();
if (process.argv.includes("--seed")) {
  await register(
    {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
      name: "Admin",
    },
    true,
  );
  process.exit();
}
const server = createServer(app);
await hub(server);
server.listen(
  Number(process.env.PORT || 4000),
  process.env.HOST || (process.env.RENDER === "true" ? "0.0.0.0" : "127.0.0.1"),
);
if (process.env.WRITER !== "off") {
  startJobs();
  const loop = async () => {
    try {
      await advance();
    } catch (error) {
      console.error(
        "Simulation unavailable",
        error instanceof Error ? error.name : "Unknown",
      );
    }
    setTimeout(loop, 200);
  };
  void loop();
}
