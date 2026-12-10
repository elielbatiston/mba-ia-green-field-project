import { setTimeout as sleep } from 'timers/promises';
import { getEnv } from '../../src/config/env';

const API_PORT = 8025;

export interface MailpitMessage {
  ID: string;
  Subject: string;
  To: { Address: string }[];
  HTML: string;
}

const api = (path: string) =>
  `http://${getEnv().MAIL_HOST}:${API_PORT}/api/v1${path}`;

async function call(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(api(path), init);
  if (!response.ok) {
    throw new Error(`Mailpit ${path} answered ${response.status}`);
  }
  return response;
}

export async function clearMailbox(): Promise<void> {
  await call('/messages', { method: 'DELETE' });
}

/** Ids of the messages addressed to `email`, newest first. */
export async function findMessageIdsTo(email: string): Promise<string[]> {
  const query = encodeURIComponent(`to:"${email}"`);
  const response = await call(`/search?query=${query}`);
  const { messages } = (await response.json()) as {
    messages: { ID: string }[];
  };
  return messages.map((message) => message.ID);
}

/** Waits for a message to `email` and returns the newest one. */
export async function waitForMessageTo(
  email: string,
  timeoutMs = 5000,
): Promise<MailpitMessage> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const [id] = await findMessageIdsTo(email);
    if (id) {
      const response = await call(`/message/${id}`);
      return (await response.json()) as MailpitMessage;
    }
    await sleep(100);
  }
  throw new Error(`No message to ${email} arrived within ${timeoutMs}ms`);
}

export function extractToken(message: MailpitMessage): string {
  const match = /token=([^"&<\s]+)/.exec(message.HTML);
  if (!match) {
    throw new Error(`No token in message "${message.Subject}"`);
  }
  return match[1];
}
