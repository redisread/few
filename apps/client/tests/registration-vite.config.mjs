import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import web from "../../../vite.config.ts";

export default {
  ...web,
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      configPath: process.env.PALETTE_REGISTRATION_TEST_CONFIG,
      persistState: { path: process.env.PALETTE_REGISTRATION_TEST_STATE },
    }),
  ],
  server: { host: "127.0.0.1", port: 5191, strictPort: true },
};
