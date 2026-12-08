// Talks to embed.worker.ts. The worker runs the embedding model entirely in the browser
// (self-hosted weights, no network calls with text content) — see embed.worker.ts for D1 setup.

type Request = { id: number; texts: string[] };
type Response = { id: number; vecs: number[][] } | { id: number; error: string };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (v: Float32Array[]) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./embed.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<Response>) => {
      const result = pending.get(event.data.id);
      if (!result) return;
      pending.delete(event.data.id);
      if ("error" in event.data) result.reject(new Error(event.data.error));
      else result.resolve(event.data.vecs.map((v) => new Float32Array(v)));
    };
  }
  return worker;
}

export function embed(texts: string[]): Promise<Float32Array[]> {
  if (texts.length === 0) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const request: Request = { id, texts };
    getWorker().postMessage(request);
  });
}
