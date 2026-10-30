type SessionClient = {
  signOut: () => Promise<{ error?: unknown }>;
  getCookie: () => Promise<string>;
};

export async function endSession(
  client: SessionClient,
): Promise<"revoked" | "local-only" | "unknown"> {
  try {
    if (!(await client.signOut()).error) return "revoked";
  } catch {
    // Network and SecureStore failures both reject; check whether local credentials survived.
  }
  try {
    if (!(await client.getCookie())) return "local-only";
  } catch {
    // An unreadable store cannot establish whether the device is signed out.
  }
  return "unknown";
}
