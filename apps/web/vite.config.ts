import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
const port = process.env.KRIK_API_PORT || "4000";
export default defineConfig({
  plugins: [tailwind()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:" + port,
      "/ws": { target: "ws://127.0.0.1:" + port, ws: true },
    },
  },
});
