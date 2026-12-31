import type { Bootstrap } from "@few/api/item-contracts";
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
    const data = await api<
      Bootstrap & {
        user: { id: string; name: string; email: string };
        isDemo: boolean;
      }
    >("/bootstrap", { method: "POST", body: "{}" });
    setCacheOwner(data.user.id);
    return data;
  });
}
