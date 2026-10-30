import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { authConfiguration } from "./config";

export const authConfig = authConfiguration(process.env.EXPO_PUBLIC_API_URL, __DEV__);
export const authClient = createAuthClient({
  baseURL: authConfig.baseURL,
  fetchOptions: { timeout: 15_000 },
  plugins: [
    expoClient({
      scheme: "palette",
      storagePrefix: authConfig.storagePrefix,
      storage: SecureStore,
      // Online-first: a cached profile must not be mistaken for a validated session after restart.
      disableCache: true,
    }),
  ],
});
