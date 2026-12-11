import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createContext, runInContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { parseByteRange, streamMaterial } from "../lib/stream-material.ts";
import { isAudioMaterial, materialAudioUrl } from "../lib/material-audio.ts";

function bucketFixture({ missing = false, changed = false } = {}) {
  const bytes = new TextEncoder().encode("0123456789"), calls = [];
  const metadata = { size: bytes.length, etag: "version-a", httpEtag: '"version-a"', uploaded: new Date("2026-09-01T00:00:00Z"), httpMetadata: { contentType: "application/octet-stream" }, writeHttpMetadata(headers) { headers.set("content-type", "application/octet-stream"); headers.set("content-disposition", "attachment"); } };
  const bucket = {
    async head(key) { calls.push(["head", key]); return missing ? null : metadata; },
    async get(key, options = {}) {
      calls.push(["get", key, options]);
      if (missing) return null;
      if (changed) return metadata;
      const { offset = 0, length = bytes.length } = options.range ?? {};
      return { ...metadata, body: new ReadableStream({ start(controller) { controller.enqueue(bytes.slice(offset, offset + length)); controller.close(); } }) };
    },
  };
  return { bucket, calls };
}
const request = (headers = {}, method = "GET") => new Request("https://www.cettong.com/api/materials/test/download", { headers, method });
const streamMaterialAudio = (request, bucket, key, title) => streamMaterial(request, bucket, key, { title, contentType: "audio/mpeg", audio: true, attachment: false });

test("audio format detection includes every listening category without treating papers as audio", () => {
  for (const category of ["真题", "听力", "模拟卷", "预测押题"]) assert.ok(isAudioMaterial({ format: "音频", category }));
  for (const format of ["MP3", "mp3", "M4A", "WAV"]) assert.ok(isAudioMaterial({ format }));
  assert.equal(isAudioMaterial({ format: "PDF", category: "听力" }), false);
  assert.equal(materialAudioUrl("test/id"), "/api/materials/test%2Fid/download");
});

test("range parser supports first-byte, open, suffix, clamped and invalid requests", () => {
  for (const [value, expected] of [["bytes=0-1", { offset: 0, length: 2 }], ["bytes=5-", { offset: 5, length: 5 }], ["bytes=-3", { offset: 7, length: 3 }], ["bytes=7-999", { offset: 7, length: 3 }], ["bytes=-999", { offset: 0, length: 10 }], ["bytes=10-", "unsatisfiable"], ["bytes=-0", "unsatisfiable"], ["bytes=8-2", "unsatisfiable"], ["bytes=0-1,3-4", null], ["bytes=", null], ["items=0-1", null], ["bytes=9007199254740999-", null]]) assert.deepEqual(parseByteRange(value, 10), expected, value);
  assert.equal(parseByteRange("bytes=0-", 0), "unsatisfiable");
});

test("audio streams as inline MPEG, with length and no full-file buffering", async () => {
  const { bucket, calls } = bucketFixture();
  const result = await streamMaterialAudio(request(), bucket, "materials/test.mp3", "四级听力");
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "audio/mpeg");
  assert.match(result.headers.get("content-disposition"), /^inline;/);
  assert.equal(result.headers.get("accept-ranges"), "bytes");
  assert.equal(result.headers.get("content-length"), "10");
  assert.match(result.headers.get("cache-control"), /^private/);
  assert.equal(await result.text(), "0123456789");
  assert.equal(calls[1][2].onlyIf.etagMatches, "version-a");
});

test("seeking returns just the requested R2 bytes with correct 206 headers", async () => {
  for (const [range, body, contentRange] of [["bytes=0-1", "01", "bytes 0-1/10"], ["bytes=6-", "6789", "bytes 6-9/10"], ["bytes=-3", "789", "bytes 7-9/10"]]) {
    const { bucket, calls } = bucketFixture();
    const result = await streamMaterialAudio(request({ Range: range }), bucket, "materials/test.mp3", "Listening");
    assert.equal(result.status, 206);
    assert.equal(result.headers.get("content-range"), contentRange);
    assert.equal(result.headers.get("content-length"), String(body.length));
    assert.equal(await result.text(), body);
    assert.equal(calls[1][2].range.length, body.length);
  }
});

test("HEAD and unsatisfiable ranges do not read audio bodies", async () => {
  const head = bucketFixture();
  const result = await streamMaterialAudio(request({ Range: "bytes=0-1" }, "HEAD"), head.bucket, "test.mp3", "test");
  assert.equal(result.status, 200); assert.equal(result.headers.get("content-length"), "10"); assert.equal(await result.text(), ""); assert.equal(head.calls.length, 1);
  const invalid = bucketFixture();
  const response = await streamMaterialAudio(request({ Range: "bytes=100-" }), invalid.bucket, "test.mp3", "test");
  assert.equal(response.status, 416); assert.equal(response.headers.get("content-range"), "bytes */10"); assert.equal(await response.text(), ""); assert.equal(invalid.calls.length, 1);
});

test("If-Range validates versions; missing/changed recordings return useful errors", async () => {
  for (const [ifRange, status] of [['"version-a"', 206], ['"old"', 200], ['W/"version-a"', 200], ["Tue, 01 Sep 2026 00:00:00 GMT", 206], ["Mon, 31 Aug 2026 00:00:00 GMT", 200]]) {
    const result = await streamMaterialAudio(request({ Range: "bytes=0-1", "If-Range": ifRange }), bucketFixture().bucket, "test.mp3", "test");
    assert.equal(result.status, status, ifRange); await result.body.cancel();
  }
  for (const [options, status] of [[{ missing: true }, 404], [{ changed: true }, 412]]) {
    const result = await streamMaterialAudio(request(), bucketFixture(options).bucket, "test.mp3", "test");
    assert.equal(result.status, status); assert.ok((await result.json()).error);
  }
});

const require = createRequire(import.meta.url);
async function loadModule(file, dependencies, globals = {}) {
  const source = await readFile(new URL(file, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const context = createContext({ exports: {}, require: (name) => dependencies[name] ?? require(name), Request, Response, Headers, ReadableStream, DOMException, URL, performance, console, ...globals });
  runInContext(code, context);
  return context.exports;
}

test("real download handlers enforce login and separate playback seek limits from downloads", async () => {
  let authorized = false;
  const rates = [], previews = [], store = bucketFixture();
  const row = { id: "audio", title: "test", format: "音频", r2Key: "materials/test.mp3", sourcePath: "四级/test.pdf" };
  const subject = await loadModule("../app/api/materials/[id]/download/route.ts", {
    "@/lib/auth": { requireMaterialSession: async () => { if (!authorized) throw new Response(null, { status: 401 }); return { userId: "tester", material: row }; }, jsonError: (error) => error },
    "@/lib/request-security": { enforceRateLimit: async (...args) => rates.push(args) },
    "@/lib/runtime": { runtimeEnv: () => ({ FILES: store.bucket }) },
    "@/lib/published-exam-materials": { publishedExamMaterial: (id, sourcePath) => id === row.id && (sourcePath === undefined || sourcePath === row.sourcePath) },
    "@/lib/material-audio": { isAudioMaterial }, "@/lib/stream-material": { streamMaterial },
    "@/lib/material-pdf-first-page": { materialPdfFirstPage: async (_request, _bucket, id, source) => {
      previews.push([id, source]);
      return new Response("first-page");
    } },
  });
  const context = { params: Promise.resolve({ id: "audio" }) };
  const withdrawn = { params: Promise.resolve({ id: "withdrawn" }) };
  assert.equal((await subject.GET(request(), withdrawn)).status, 404);
  assert.equal((await subject.HEAD(request({}, "HEAD"), withdrawn)).status, 404);
  assert.equal(store.calls.length, 0);
  assert.equal((await subject.GET(request(), context)).status, 401); assert.equal(store.calls.length, 0);
  const previewRequest = new Request(`${request().url}?preview=first-page`);
  assert.equal((await subject.GET(previewRequest, context)).status, 401);
  assert.equal(previews.length, 0);
  authorized = true;
  const audio = await subject.GET(request({ Range: "bytes=0-1" }), context);
  assert.equal(audio.status, 206); assert.equal(await audio.text(), "01"); assert.equal(rates.at(-1)[1], "material-audio:tester"); assert.equal(rates.at(-1)[2].limit, 600);
  const head = await subject.HEAD(request({}, "HEAD"), context); assert.equal(head.status, 200); assert.equal(await head.text(), "");
  row.format = "PDF";
  row.r2Key = "materials/test.pdf";
  const callsBeforePdf = store.calls.length;
  const pdf = await subject.GET(request(), context); assert.equal(pdf.status, 200); assert.equal(rates.at(-1)[1], "material-download:tester"); assert.equal(rates.at(-1)[2].limit, 60);
  assert.match(pdf.headers.get("server-timing"), /session;dur=\d+, limit;dur=\d+, storage;dur=\d+/);
  assert.match(pdf.headers.get("content-disposition"), /^inline;/);
  assert.equal(await pdf.text(), "0123456789");
  assert.deepEqual(store.calls.slice(callsBeforePdf).map(([method]) => method), ["get"]);
  const part = await subject.GET(request({ Range: "bytes=-3" }), context);
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 7-9/10");
  assert.equal(await part.text(), "789");
  const attachment = await subject.GET(new Request(`${request().url}?download=1`), context);
  assert.match(attachment.headers.get("content-disposition"), /^attachment;/);
  assert.equal(await attachment.text(), "0123456789");
  const preview = await subject.GET(previewRequest, context);
  assert.equal(await preview.text(), "first-page");
  assert.deepEqual(previews, [[row.id, row.sourcePath]]);
  assert.equal(rates.at(-1)[1], "material-preview:tester");
});

test("PDF preview reads just its own image from a private R2 pack and rejects stale catalog entries", async () => {
  const path = "四级/test.pdf";
  const hash = createHash("sha256").update(path).digest("hex").slice(0, 16);
  const { materialPdfFirstPage } = await loadModule("../lib/material-pdf-first-page.ts", {
    "./content/material-pdf-first-pages.json": {
      default: { packs: ["private/pack"], entries: { test: { pack: 0, offset: 2, length: 3, sourceHash: hash } } },
    },
  });
  const { bucket, calls } = bucketFixture();
  const result = await materialPdfFirstPage(request(), bucket, "test", path);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("content-type"), "image/webp");
  assert.equal(result.headers.get("content-length"), "3");
  assert.match(result.headers.get("cache-control"), /^private/);
  assert.equal(result.headers.get("vary"), "Cookie");
  assert.equal(await result.text(), "234");
  assert.equal(calls[0][0], "get");
  assert.equal(calls[0][1], "private/pack");
  assert.equal(calls[0][2].range.offset, 2);
  assert.equal(calls[0][2].range.length, 3);
  assert.equal((await materialPdfFirstPage(request(), bucket, "test", "四级/other.pdf")).status, 404);
  assert.equal((await materialPdfFirstPage(request(), bucket, "missing", path)).status, 404);
  assert.equal(calls.length, 1);
});

test("material and bundle entry points share on-demand playback without the download action", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const audio = isAudioMaterial\(item\)/);
  assert.match(page, /className="audio-material-cta"/);
  assert.match(page, /preview && !isAudioMaterial\(preview\)/);
  assert.match(page, /preview && isAudioMaterial\(preview\) \? <MaterialAudioDialog/);
  assert.match(page, /if \(isAudioMaterial\(item\)\) \{ setPreview\(item\); return; \}/);
  assert.match(page, /<MaterialAudioPlayer key=\{file.materialId\}/);
  assert.doesNotMatch(page, /<audio[^>]*src=\{materialDownloadUrl/);
  const player = await readFile(new URL("../app/material-audio-player.tsx", import.meta.url), "utf8");
  assert.match(player, /controlsList="nodownload" preload="none"/);
  assert.match(player, /dialog\?\.showModal\(\)/);
  assert.match(player, /onCancel=/);
  assert.doesNotMatch(player, /\.blob\(|createObjectURL|autoPlay/);
});

test("player supports play/pause, seek, speed, single playback and resource cleanup", async () => {
  const effects = [], state = [], listeners = new Map(); let stateIndex = 0;
  class Media { paused = true; readyState = 0; networkState = 0; NETWORK_LOADING = 2; duration = NaN; currentTime = 0; playbackRate = 1; removed = false; error = null; loads = 0; async play() { this.paused = false; } pause() { this.paused = true; } removeAttribute() { this.removed = true; } load() { this.loads += 1; } }
  const audio = new Media();
  const react = { useState: (value) => { const i = stateIndex++; state[i] = value; return [value, (next) => { state[i] = next; }]; }, useRef: () => ({ current: null }), useCallback: (fn) => fn, useEffect: (fn) => effects.push(fn) };
  const subject = await loadModule("../app/material-audio-player.tsx", { react, "@/lib/material-audio": { materialAudioUrl } }, { HTMLMediaElement: Media, document: { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: (name) => listeners.delete(name) } });
  const tree = subject.default({ materialId: "one", title: "Recording" });
  const nodes = [];
  function visit(node) { if (!node || typeof node !== "object") return; if (Array.isArray(node)) { node.forEach(visit); return; } nodes.push(node); visit(node.props?.children); }
  visit(tree);
  const element = nodes.find((node) => node.type === "audio"); element.props.ref(audio);
  const cleanup = effects[0]();
  const button = nodes.find((node) => node.props?.className === "material-audio-play");
  const forward = nodes.find((node) => node.props?.["aria-label"] === "前进15秒");
  assert.equal(forward.props.disabled, undefined);
  forward.props.onClick();
  forward.props.onClick();
  assert.equal(audio.loads, 1);
  assert.equal(audio.preload, "metadata");
  audio.duration = 90;
  audio.readyState = 1;
  element.props.onLoadedMetadata({ currentTarget: audio });
  assert.equal(audio.currentTime, 30);
  assert.equal(audio.paused, true);
  await button.props.onClick(); assert.equal(audio.paused, false);
  await button.props.onClick(); assert.equal(audio.paused, true);
  nodes.find((node) => node.props?.["aria-label"] === "后退15秒").props.onClick(); assert.equal(audio.currentTime, 15);
  nodes.find((node) => node.props?.["aria-label"] === "前进15秒").props.onClick(); assert.equal(audio.currentTime, 30);
  audio.currentTime = 85;
  forward.props.onClick();
  assert.equal(audio.currentTime, 90);
  nodes.find((node) => node.type === "select").props.onChange({ target: { value: "1.5" } }); assert.equal(audio.playbackRate, 1.5);
  await audio.play(); listeners.get("play")({ target: new Media() }); assert.equal(audio.paused, true);
  audio.play = async () => { throw new DOMException("Interrupted by pause", "AbortError"); };
  await button.props.onClick(); assert.equal(state[2], "", "intentional cancellation must not show a network error");
  element.props.ref(null); assert.equal(audio.removed, true); assert.equal(audio.paused, true);
  cleanup(); assert.equal(listeners.size, 0);
});
