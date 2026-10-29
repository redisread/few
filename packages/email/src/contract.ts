export type TransactionalEmail = {
  from: string;
  to: string;
  subject: string;
  text: string;
};
export type EmailSender = (message: TransactionalEmail) => Promise<{ id: string }>;
