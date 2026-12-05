import worker from "../../apps/worker/src/index";
import { localMailbox } from "../../apps/worker/src/services/email";

const testOrigins = new Set(["http://localhost:5191", "https://127.0.0.1:5193"]);
const emptyAuthResponses = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-out",
  "/api/auth/sign-up/email",
  "/api/auth/send-verification-email",
  "/api/auth/request-password-reset",
]);

// Used only by the isolated registration and HTTPS candidate harness.
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/__nsh-registration-test/mail") {
      if (
        request.method !== "POST" ||
        !testOrigins.has(url.origin) ||
        String(env.APP_URL) !== url.origin ||
        env.EMAIL_TRANSPORT !== "local" ||
        request.headers.get("X-NSH-Registration-Test") !== env.BETTER_AUTH_SECRET
      ) {
        return new Response(null, { status: 404 });
      }
      const email = await request.text();
      const messages = localMailbox.messages
        .filter((message) => message.to === email)
        .map((message) => ("text" in message ? message.text : ""));
      return Response.json(messages, { headers: { "Cache-Control": "no-store" } });
    }

    const response = await worker.fetch(request, env);
    if (
      url.protocol !== "https:" ||
      !testOrigins.has(url.origin) ||
      String(env.APP_URL) !== url.origin ||
      request.headers.get("X-Palette-Web-Client") !== "nsh" ||
      !response.ok
    ) {
      return response;
    }
    // The NSH browser transport uses Cookie and only needs the verified owner.
    // Preserve Better Auth's headers, and keep the legacy token callback paths intact.
    if (url.pathname === "/api/auth/get-session") {
      const value = (await response.json()) as {
        user: { id: string; emailVerified: boolean };
      } | null;
      const headers = new Headers(response.headers);
      headers.delete("Content-Length");
      headers.set("Cache-Control", "no-store");
      return Response.json(
        value ? { user: { id: value.user.id, emailVerified: value.user.emailVerified } } : null,
        { headers },
      );
    }
    if (emptyAuthResponses.has(url.pathname)) {
      await response.body?.cancel();
      const headers = new Headers(response.headers);
      headers.delete("Content-Length");
      headers.delete("Content-Type");
      headers.set("Cache-Control", "no-store");
      return new Response(null, { status: 204, headers });
    }
    return response;
  },
} satisfies ExportedHandler<Env>;
