import { afterEach, expect, it, vi } from "vitest";
import { deleteImage } from "../src/media";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("asks the photo storage again after a busy moment, but not for ever", async () => {
  for (const name of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) vi.stubEnv(name, "x");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const tries = async (...answers: number[]) => {
    const made: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      const before = made.filter((u) => u === url).length;
      made.push(url);
      const status = answers[Math.min(before, answers.length - 1)]!;
      if (!status) throw new TypeError("fetch failed");
      return new Response(status === 204 ? null : "", { status });
    });
    await deleteImage(`shop/${"a".repeat(32)}.webp`);
    // Two sizes are removed, one address each.
    return made.length / new Set(made).size;
  };
  expect(await tries(503, 204)).toBe(2);
  expect(await tries(0, 204)).toBe(2);
  expect(await tries(500)).toBe(3);
  expect(await tries(403)).toBe(1);
});
