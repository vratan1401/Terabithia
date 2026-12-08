#!/usr/bin/env node
// Downloads the self-hosted embedding model into public/models so it ships
// with the app build instead of being fetched from Hugging Face at runtime.
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";

const REPO = "Xenova/all-MiniLM-L6-v2";
// Pinned so the model that ships can't silently change out from under us.
const REVISION = "751bff37182d3f1213fa05d7196b954e230abad9";
const FILES = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/model_quantized.onnx",
];

const outDir = join(process.cwd(), "public", "models", REPO);

async function fetchFile(file) {
  const dest = join(outDir, file);
  if (existsSync(dest)) {
    console.log(`skip (already present): ${file}`);
    return;
  }

  const url = `https://huggingface.co/${REPO}/resolve/${REVISION}/${file}`;
  console.log(`fetching: ${url}`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }

  mkdirSync(dirname(dest), { recursive: true });
  await pipeline(res.body, createWriteStream(dest));
  console.log(`saved: ${dest}`);
}

for (const file of FILES) {
  await fetchFile(file);
}

// D1: the ONNX runtime's own WASM backend must also be first-party, not fetched from jsDelivr
// (transformers.js's default) on every visit. Copy whatever backend files the installed
// @huggingface/transformers package actually ships.
const onnxSrcDir = join(process.cwd(), "node_modules", "@huggingface", "transformers", "dist");
const onnxOutDir = join(process.cwd(), "public", "models", "ort");
mkdirSync(onnxOutDir, { recursive: true });
const ortFiles = readdirSync(onnxSrcDir).filter((f) => /^ort-wasm.*\.(mjs|wasm)$/.test(f));
if (ortFiles.length === 0) {
  throw new Error(`no ort-wasm runtime files found in ${onnxSrcDir}`);
}
for (const file of ortFiles) {
  const dest = join(onnxOutDir, file);
  copyFileSync(join(onnxSrcDir, file), dest);
  console.log(`copied onnx runtime: ${file}`);
}
