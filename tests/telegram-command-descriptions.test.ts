import { test, expect } from "bun:test";
import { skillCommandDescription } from "../src/commands/telegram";

test("keeps only the first sentence of a long skill description", () => {
  const desc =
    "Create, list, edit, or delete cron jobs. Triggers: create a job, add a job, new job, schedule a task, schedule a prompt, set up a cron, automate, run on a schedule, recurring task, periodic task.";
  expect(skillCommandDescription("jobs", desc)).toBe("Create, list, edit, or delete cron jobs.");
});

test("caps a long first sentence with an ellipsis", () => {
  const desc =
    "Use this skill whenever you are about to create any chart, graph, plot, dashboard or data visualization in any output medium";
  const out = skillCommandDescription("dataviz", desc);
  expect(out.length).toBeLessThanOrEqual(60);
  expect(out.endsWith("…")).toBe(true);
});

test("does not split on dots inside words or versions", () => {
  expect(skillCommandDescription("x", "Works with skills.sh and v1.2 releases")).toBe(
    "Works with skills.sh and v1.2 releases",
  );
});

test("falls back when the description is missing or too short", () => {
  expect(skillCommandDescription("deploy", "")).toBe("Run deploy skill");
  expect(skillCommandDescription("deploy", undefined)).toBe("Run deploy skill");
  expect(skillCommandDescription("deploy", "ok")).toBe("Run deploy skill");
});

test("many verbose skills stay far below the size that made setMyCommands fail", () => {
  // 56 skills with ~250-char descriptions reproduced BOT_COMMANDS_TOO_MUCH;
  // the same set with descriptions under 60 chars registered fine.
  const longDesc = "Does a thing. " + "x".repeat(240);
  const descriptions = Array.from({ length: 56 }, (_, i) => skillCommandDescription(`s${i}`, longDesc));
  expect(Math.max(...descriptions.map((d) => d.length))).toBeLessThanOrEqual(60);
});
