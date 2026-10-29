import type { TransactionalEmail } from "./contract";

export function createLocalMailbox(options: { fail?: boolean } = {}) {
  const messages: TransactionalEmail[] = [];
  return {
    messages,
    async send(message: TransactionalEmail) {
      if (options.fail) throw new Error("Local email delivery failed");
      if (messages.length >= 100) messages.shift();
      messages.push({ ...message });
      return { id: crypto.randomUUID() };
    },
  };
}
