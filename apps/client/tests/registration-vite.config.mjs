import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import web from "../../../vite.config.ts";
import { candidateOrigin, candidateWeb } from "../scripts/https-candidate.mjs";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const dist = process.env.PALETTE_NSH_CANDIDATE_DIST;
const tls = process.env.PALETTE_NSH_CANDIDATE_TLS;
const https =
  dist && tls
    ? {
        key: await readFile(join(tls, "key.pem")),
        cert: await readFile(join(tls, "cert.pem")),
      }
    : undefined;

export default {
  ...web,
  plugins: [
    ...(https ? [await candidateWeb(dist)] : []),
    react(),
    tailwindcss(),
    cloudflare({
      configPath: process.env.PALETTE_REGISTRATION_TEST_CONFIG,
      inspectorPort: false,
      persistState: { path: process.env.PALETTE_REGISTRATION_TEST_STATE },
    }),
  ],
  server: {
    host: "127.0.0.1",
    port: https ? Number(new URL(candidateOrigin).port) : 5191,
    strictPort: true,
    https,
    ...(https
      ? {
          cors: false,
          fs: {
            allow: ["apps/web", "packages", "node_modules"].map((path) => join(repo, path)),
            deny: [
              ".env",
              ".env.*",
              "*.{crt,pem,key,p12,pfx,cer,der}",
              ".npmrc",
              ".yarnrc.yml",
              "**/.git/**",
              ".dev.vars",
              ".dev.vars.*",
              "**/.secrets/**",
              "**/.wrangler/**",
              "**/.local/**",
            ],
          },
        }
      : {}),
  },
};
