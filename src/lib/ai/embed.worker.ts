import { env, pipeline } from "@huggingface/transformers";

// D1: the model is self-hosted (fetched at build time by scripts/ai/fetch-models.mjs into
// /public/models/) and never fetched from Hugging Face's CDN at runtime.
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = "/models/";
// D1: the ONNX runtime's own WASM backend is self-hosted too (not transformers.js's jsDelivr default).
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = "/models/ort/";

type Request = { id: number; texts: string[] };
type Response = { id: number; vecs: number[][] } | { id: number; error: string };

type Extractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;

let extractor: Promise<Extractor> | null = null;

function getExtractor(): Promise<Extractor> {
  if (!extractor) {
    extractor = pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" }) as unknown as Promise<Extractor>;
  }
  return extractor;
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, texts } = event.data;
  try {
    const extract = await getExtractor();
    const vecs: number[][] = [];
    for (let i = 0; i < texts.length; i += 16) {
      const batch = texts.slice(i, i + 16);
      const output = await extract(batch, { pooling: "mean", normalize: true });
      const data = output.tolist() as number[][];
      vecs.push(...data);
    }
    (self.postMessage as (r: Response) => void)({ id, vecs });
  } catch (err) {
    (self.postMessage as (r: Response) => void)({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
