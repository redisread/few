import { emailTransport } from "@palette/config/server";
import { createLocalMailbox } from "@palette/email/local";
import { sendResendEmail, type TransactionalEmail } from "@palette/email/resend";

export type { TransactionalEmail } from "@palette/email/resend";

export const localMailbox = createLocalMailbox();
export function sendEmail(
  env: { RESEND_API_KEY: string; EMAIL_TRANSPORT?: string; APP_URL?: string },
  message: TransactionalEmail,
) {
  return emailTransport(env) === "resend"
    ? sendResendEmail(env, message)
    : localMailbox.send(message);
}
