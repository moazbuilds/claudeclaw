import { test, expect, afterEach, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sendDocumentToChat } from "../src/commands/telegram";

const realFetch = globalThis.fetch;
let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "claudeclaw-sendvideo-"));
  for (const name of ["clip.mp4", "Clip.MOV", "report.pdf", "movie.mkv"]) {
    writeFileSync(join(dir, name), "fake bytes");
  }
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

afterEach(() => {
  globalThis.fetch = realFetch;
});

type Call = { method: string; form: FormData };

function mockTelegram(statusFor: (method: string) => number): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const method = String(url).split("/").pop()!;
    calls.push({ method, form: init?.body as FormData });
    const status = statusFor(method);
    return new Response(JSON.stringify({ ok: status === 200 }), { status });
  }) as typeof fetch;
  return calls;
}

test("mp4 is sent with sendVideo so it plays inline", async () => {
  const calls = mockTelegram(() => 200);
  await sendDocumentToChat("TOKEN", 1, join(dir, "clip.mp4"));

  expect(calls.map((c) => c.method)).toEqual(["sendVideo"]);
  expect(calls[0].form.has("video")).toBe(true);
  expect(calls[0].form.get("supports_streaming")).toBe("true");
});

test("extension match is case-insensitive", async () => {
  const calls = mockTelegram(() => 200);
  await sendDocumentToChat("TOKEN", 1, join(dir, "Clip.MOV"));
  expect(calls.map((c) => c.method)).toEqual(["sendVideo"]);
});

test("non-video files still go through sendDocument", async () => {
  const calls = mockTelegram(() => 200);
  await sendDocumentToChat("TOKEN", 1, join(dir, "report.pdf"));
  await sendDocumentToChat("TOKEN", 1, join(dir, "movie.mkv"));

  expect(calls.map((c) => c.method)).toEqual(["sendDocument", "sendDocument"]);
  expect(calls[0].form.has("document")).toBe(true);
});

test("falls back to sendDocument when sendVideo is rejected", async () => {
  const calls = mockTelegram((m) => (m === "sendVideo" ? 400 : 200));
  await sendDocumentToChat("TOKEN", 1, join(dir, "clip.mp4"));

  expect(calls.map((c) => c.method)).toEqual(["sendVideo", "sendDocument"]);
});

test("still throws when the document upload fails too", async () => {
  mockTelegram(() => 400);
  await expect(sendDocumentToChat("TOKEN", 1, join(dir, "clip.mp4"))).rejects.toThrow("sendDocument failed");
});
