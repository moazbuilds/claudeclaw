import { test, expect, afterEach } from "bun:test";
import { sendMessage } from "../src/commands/telegram";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function tooManyRequests(retryAfter: number): Response {
  return new Response(
    JSON.stringify({
      ok: false,
      error_code: 429,
      description: `Too Many Requests: retry after ${retryAfter}`,
      parameters: { retry_after: retryAfter },
    }),
    { status: 429, statusText: "Too Many Requests" },
  );
}

function ok(): Response {
  return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
}

function recordCalls(responses: Response[]) {
  const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body ?? "{}")));
    return responses.shift()!;
  }) as typeof fetch;
  return bodies;
}

test("a 429 retries the same formatted message instead of dropping to plain text", async () => {
  const bodies = recordCalls([tooManyRequests(0), ok()]);

  await sendMessage("TOKEN", 123, "**hello**");

  expect(bodies.length).toBe(2);
  expect(bodies[1].parse_mode).toBe("HTML");
});

test("reply survives back-to-back 429s (the case that used to lose it)", async () => {
  const bodies = recordCalls([tooManyRequests(0), tooManyRequests(0), ok()]);

  await sendMessage("TOKEN", 123, "hello");

  expect(bodies.length).toBe(3);
});

test("gives up after the retry budget instead of looping forever", async () => {
  let count = 0;
  globalThis.fetch = (async () => {
    count++;
    return tooManyRequests(0);
  }) as typeof fetch;

  // HTML attempt (1 + 2 retries) fails, then the plain-text fallback (1 + 2 retries) fails.
  await expect(sendMessage("TOKEN", 123, "hello")).rejects.toThrow("429");
  expect(count).toBe(6);
});

test("does not block on long flood waits", async () => {
  let count = 0;
  globalThis.fetch = (async () => {
    count++;
    return tooManyRequests(3600);
  }) as typeof fetch;

  const started = Date.now();
  await expect(sendMessage("TOKEN", 123, "hello")).rejects.toThrow("429");
  expect(Date.now() - started).toBeLessThan(2000);
  expect(count).toBe(2);
});
