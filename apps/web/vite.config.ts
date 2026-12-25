import tailwind from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import { parseOrigin } from "../../packages/shared/origin.ts";

export default defineConfig(({ mode }) => {
  const port = process.env.KRIK_API_PORT || "4000";
  const env = loadEnv(mode, import.meta.dirname, "VITE_");
  const backend = parseOrigin(
    "VITE_API_ORIGIN",
    env.VITE_API_ORIGIN,
    mode === "vercel",
  );
  return {
    plugins: [tailwind()],
    define: { "import.meta.env.VITE_API_ORIGIN": JSON.stringify(backend) },
    server: {
      proxy: backend
        ? undefined
        : {
            "/api": "http://127.0.0.1:" + port,
            "/ws": { target: "ws://127.0.0.1:" + port, ws: true },
          },
    },
  };
});
