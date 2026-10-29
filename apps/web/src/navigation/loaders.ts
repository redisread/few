import type { Bootstrap } from "@palette/api/item-contracts";
import { redirect } from "react-router";
import { ApiError, api } from "../lib/http";
import { setCacheOwner } from "../lib/session-cache";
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
    const { user, isDemo } = await api<{
      user: { id: string; name: string; email: string };
      isDemo: boolean;
    }>("/me");
    setCacheOwner(user.id);
    const wardrobe = await api<Bootstrap>("/bootstrap", { method: "POST", body: "{}" });
    return { user, isDemo, ...wardrobe };
  });
}
