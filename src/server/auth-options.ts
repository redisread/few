import type { BetterAuthOptions } from "better-auth";

export const authOptions = {
  appName: "Palette 衣谱",
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: { sendOnSignUp: true, sendOnSignIn: true },
  rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
} satisfies BetterAuthOptions;
