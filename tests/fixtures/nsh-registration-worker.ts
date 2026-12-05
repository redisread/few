import worker from "../../apps/worker/src/index";
import { localMailbox } from "../../apps/worker/src/services/email";

// This entry is built only by the local NSH registration harness.
export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/__nsh-registration-test/mail") return worker.fetch(request, env);
    if (
      request.method !== "POST" ||
      url.origin !== "http://localhost:5191" ||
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
  },
} satisfies ExportedHandler<Env>;
