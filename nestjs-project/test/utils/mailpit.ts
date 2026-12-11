import { setTimeout as sleep } from 'timers/promises';
import mailConfig from '../../src/mail/mail.config';

export interface MailpitMessage {
  ID: string;
  Subject: string;
  To: { Name: string; Address: string }[];
  HTML: string;
}

const API_PORT = 8025;
const POLL_INTERVAL_MS = 100;

const apiUrl = (path: string) =>
  `http://${mailConfig().host}:${API_PORT}/api/v1/${path}`;

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(apiUrl(path), init);
  if (!response.ok) {
    throw new Error(`Mailpit ${path} responded ${response.status}`);
  }
  return response;
}

export async function clearMailbox(): Promise<void> {
  await request('messages', { method: 'DELETE' });
}

/** Ids of the messages addressed to `email`, newest first. */
async function searchMessagesTo(email: string): Promise<{ ID: string }[]> {
  const query = encodeURIComponent(`to:"${email}"`);
  const response = await request(`search?query=${query}`);
  const { messages } = (await response.json()) as {
    messages: { ID: string }[];
  };
  return messages;
}

/** Waits long enough for a wrongly sent email to arrive, then expects none. */
export async function expectNoMessageTo(
  email: string,
  settleMs = 500,
): Promise<void> {
  await sleep(settleMs);
  await expect(searchMessagesTo(email)).resolves.toHaveLength(0);
}

/** Polls until a message addressed to `email` arrives; returns the newest. */
export async function waitForMessageTo(
  email: string,
  timeoutMs = 3000,
): Promise<MailpitMessage> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const messages = await searchMessagesTo(email);
    if (messages.length > 0) {
      const message = await request(`message/${messages[0].ID}`);
      return (await message.json()) as MailpitMessage;
    }
    await sleep(POLL_INTERVAL_MS);
  }
  throw new Error(`No message to ${email} within ${timeoutMs}ms`);
}

export function extractToken(message: MailpitMessage): string {
  const match = /[?&]token=([^"'&<\s]+)/.exec(message.HTML);
  if (!match) {
    throw new Error(`No token in message "${message.Subject}"`);
  }
  return decodeURIComponent(match[1]);
}
