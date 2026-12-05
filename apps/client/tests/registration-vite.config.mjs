import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";

const projectRoot = fileURLToPath(new URL("../../../", import.meta.url));

export default {
  root: projectRoot,
  plugins: [
    cloudflare({
      configPath: process.env.PALETTE_REGISTRATION_TEST_CONFIG,
      persistState: { path: process.env.PALETTE_REGISTRATION_TEST_STATE },
    }),
  ],
  server: { host: "127.0.0.1", port: 5191, strictPort: true },
};
