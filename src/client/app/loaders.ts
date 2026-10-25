import type { Bootstrap } from "@shared/item-contracts";
import { redirect } from "react-router";
import { ApiError, api } from "@/lib/http";
export async function authenticated<T>(operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) throw redirect("/login");
    if (error instanceof ApiError && error.status === 403) throw redirect("/verify-email");
    throw error;
  }
}
export async function appLoader() {
  return authenticated(async () => {
    const { user, isDemo } = await api<{ user: { name: string; email: string }; isDemo: boolean }>(
      "/me",
    );
    const wardrobe = await api<Bootstrap>("/bootstrap", { method: "POST", body: "{}" });
    return { user, isDemo, ...wardrobe };
  });
}
