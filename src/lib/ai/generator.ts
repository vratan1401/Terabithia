// D4: the writing model is opt-in, WebGPU-only, and fetched from the Hugging Face CDN (not
// self-hosted like the embedding model) only after the user presses the button and confirms.
// No journal text is ever sent anywhere — this only downloads model weights by id.
//
// D7 safety: crisis() is checked against every quote headed into the note BEFORE any model
// load or generation starts. If any quote matches, writeNote returns null immediately and
// nothing is generated. keepGrounded() is the second, independent check on the model's output.

import { env, pipeline } from "@huggingface/transformers";
import { buildPrompt, crisis, keepGrounded } from "./grounded";
import type { Theme } from "./themes";

const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

declare global {
  interface Navigator {
    gpu?: { requestAdapter(): Promise<unknown | null> };
  }
}

type ChatMessage = { role: string; content: string };
type GenerateResult = { generated_text: ChatMessage[] }[];
type Generator = (
  messages: ChatMessage[],
  options: { max_new_tokens: number; do_sample: boolean },
) => Promise<GenerateResult>;

let generatorPromise: Promise<Generator> | null = null;

function getGenerator(onProgress: (p: number) => void): Promise<Generator> {
  if (!generatorPromise) {
    env.allowLocalModels = false;
    env.allowRemoteModels = true;
    // D1: only the model weights are a remote, opt-in fetch (D4) — the runtime itself is self-hosted.
    if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = "/models/ort/";
    generatorPromise = pipeline("text-generation", MODEL_ID, {
      dtype: "q4f16",
      device: "webgpu",
      progress_callback: (progress: { status: string; progress?: number }) => {
        if (typeof progress.progress === "number") onProgress(progress.progress);
      },
    }) as unknown as Promise<Generator>;
  }
  return generatorPromise;
}

export async function canWriteNotes(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.gpu) return false;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return adapter != null;
  } catch {
    return false;
  }
}

function extractReply(result: GenerateResult): string {
  const messages = result[0]?.generated_text ?? [];
  const reply = messages[messages.length - 1];
  return reply?.content ?? "";
}

export async function writeNote(themeList: Theme[], onProgress: (p: number) => void): Promise<string[] | null> {
  const { system, user, quotes } = buildPrompt(themeList);

  // D7: every quote that would reach the note is checked before anything is generated.
  if (quotes.some((q) => crisis(q))) return null;
  if (quotes.length === 0) return null;

  const generate = await getGenerator(onProgress);
  const result = await generate(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    { max_new_tokens: 160, do_sample: false },
  );

  const kept = keepGrounded(extractReply(result), quotes.length).filter((s) => !crisis(s));
  return kept.length > 0 ? kept : null;
}
