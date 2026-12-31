import type { BetterAuthOptions } from "better-auth";

export const authOptions = {
  appName: "Few 极简衣橱",
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
  },
  emailVerification: { sendOnSignUp: true, sendOnSignIn: true },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 300,
    },
  },
  rateLimit: { enabled: true, storage: "database", window: 60, max: 30 },
} satisfies BetterAuthOptions;
