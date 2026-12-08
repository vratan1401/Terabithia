import { describe, expect, it, vi } from "vitest";
import type { Theme } from "./themes";

const generatedText = vi.fn();

vi.mock("@huggingface/transformers", () => ({
  env: { backends: { onnx: { wasm: {} } } },
  pipeline: vi.fn(async () => async (messages: unknown) => [
    { generated_text: [...(messages as { role: string; content: string }[]), { role: "assistant", content: generatedText() }] },
  ]),
}));

describe("writeNote", () => {
  it("drops a generated sentence that matches crisis language even with a valid citation", async () => {
    const { writeNote } = await import("./generator");

    const themeList: Theme[] = [
      { label: "Sleep", quotes: [{ sourceId: "a", text: "I slept badly again", date: "2026-01-01" }] },
    ];

    generatedText.mockReturnValue("Maybe it's time to end it all [1].");

    const result = await writeNote(themeList, () => {});
    expect(result).toBeNull();
  });

  it("keeps a safe, grounded sentence", async () => {
    const { writeNote } = await import("./generator");

    const themeList: Theme[] = [
      { label: "Sleep", quotes: [{ sourceId: "a", text: "I slept badly again", date: "2026-01-01" }] },
    ];

    generatedText.mockReturnValue("You've been sleeping badly [1].");

    const result = await writeNote(themeList, () => {});
    expect(result).toEqual(["You've been sleeping badly [1]."]);
  });
});
