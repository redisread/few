import { z } from "zod";

const errorSchema = z.object({ message: z.string() });

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const parsed = errorSchema.safeParse(error);
    const message = parsed.success ? parsed.data.message : "请求失败，请重试";
    throw new ApiError(response.status, message);
  }
  return response.json();
}
