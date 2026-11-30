import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createContext, runInContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { listeningMaterialKey } from "../lib/listening-material.ts";

// Exercise the actual page effect/navigation/play handlers, with deterministic
// media and React commit/effect stubs. No TTS requests or browser autoplay needed.
const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
const tree = ts.createSourceFile("page.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const nodes = [];
function visit(node) { nodes.push(node); ts.forEachChild(node, visit); }
visit(tree);
const variable = (name) => nodes.find((node) => ts.isVariableDeclaration(node) && node.name.getText(tree) === name)?.getText(tree);
const effect = nodes.find((node) => ts.isCallExpression(node) && node.expression.getText(tree) === "useEffect" && node.arguments[1]?.getText(tree) === "[activeListeningKey]")?.getText(tree);
assert.ok(effect, "audio reset effect must depend only on the active material, not question.id");
const functions = ["nextQuestion", "stopAiListening", "playAiListening"].map((name) => {
  const node = nodes.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, name);
  return node.getText(tree);
}).join("\n");
const compile = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const fixture = { id: "q1", exam: "CET-4", setTitle: "Campus news", sectionKey: "listening", transcript: "The library opens at nine." };
const tick = async () => { await Promise.resolve(); await Promise.resolve(); };
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }

function harness() {
  const frames = [], requests = [], urls = [], notices = [], media = [];
  let dependencies;
  const context = createContext({
    console, queueMicrotask, listeningMaterialKey,
    question: fixture, view: "practice", sectionComplete: false, entryError: "",
    listeningAudio: { key: "", url: "" }, listeningPlaying: false, listeningLoading: false,
    listeningSequenceRef: { current: 0 }, listeningAudioRef: { current: null }, listeningAudioUrlsRef: { current: new Map() },
    questionSubmittedRef: { current: true }, trialActive: false, isLastQuestion: false, questionDone: 1, targets: { questions: 30 }, questionIndex: 0,
    useCallback: (callback) => callback,
    useEffect(callback, next) { if (!dependencies || !next.every((value, i) => Object.is(value, dependencies[i]))) { dependencies = [...next]; callback(); } },
    setListeningAudio(value) { context.listeningAudio = value; syncMedia(); },
    setListeningPlaying(value) { context.listeningPlaying = value; },
    setListeningLoading(value) { context.listeningLoading = value; },
    setQuestionIndex(update) { context.questionIndex = update(context.questionIndex); },
    setSectionComplete(value) { context.sectionComplete = value; },
    setSelected() {}, setWrittenAnswer() {}, setRevealed() {},
    toast(message) { notices.push(message); },
    requestAnimationFrame(callback) { frames.push(callback); },
    fetch(url, options) { const pending = deferred(); requests.push({ url, options, ...pending }); return pending.promise; },
    URL: { createObjectURL() { const url = `blob:test-${urls.length}`; urls.push(url); return url; } },
  });
  runInContext(compile(`const ${variable("attachListeningAudio")};\n${functions}`), context);
  function syncMedia() {
    runInContext(compile(`var ${variable("activeListeningKey")}; var ${variable("listeningAudioUrl")};`), context);
    const src = context.activeListeningKey && (context.question.audioSrc || context.listeningAudioUrl);
    if (context.listeningAudioRef.current?.src === src) return;
    if (context.listeningAudioRef.current) runInContext("attachListeningAudio(null)", context);
    if (!src) return;
    const audio = { src, currentTime: 0, paused: true, pauses: 0, plays: 0,
      pause() { this.paused = true; this.pauses += 1; },
      async play() { this.paused = false; this.plays += 1; },
    };
    media.push(audio);
    context.newAudio = audio;
    runInContext("attachListeningAudio(newAudio)", context);
  }
  async function render(question = context.question) {
    context.question = question; syncMedia(); runInContext(compile(effect), context); await tick();
  }
  async function ready() {
    await render();
    const pending = context.playAiListening();
    requests.at(-1).resolve({ ok: true, blob: async () => ({}) });
    await pending; await flushFrames();
    return context.listeningAudioRef.current;
  }
  async function flushFrames() { while (frames.length) { frames.shift()(); await tick(); } }
  return { context, render, ready, flushFrames, requests, urls, notices, media };
}

test("material identity ignores question IDs but distinguishes transcripts/exams and audio sources", () => {
  assert.equal(listeningMaterialKey(fixture), listeningMaterialKey({ ...fixture, id: "q2" }));
  for (const change of [{ transcript: "A different passage." }, { exam: "CET-6" }, { setTitle: "Another set" }]) {
    assert.notEqual(listeningMaterialKey(fixture), listeningMaterialKey({ ...fixture, ...change }));
  }
  assert.equal(listeningMaterialKey({ ...fixture, sectionKey: "reading" }), "");
  assert.equal(listeningMaterialKey({ ...fixture, audioSrc: "/one.mp3" }), listeningMaterialKey({ ...fixture, id: "q2", audioSrc: "/one.mp3" }));
  assert.notEqual(listeningMaterialKey({ ...fixture, audioSrc: "/one.mp3" }), listeningMaterialKey({ ...fixture, audioSrc: "/two.mp3" }));
});

test("next question preserves playing media, timestamp and request identity", async () => {
  const h = harness(); const audio = await h.ready(); audio.currentTime = 37.5;
  const sequence = h.context.listeningSequenceRef.current;
  h.context.nextQuestion(); await h.render({ ...fixture, id: "q2" });
  assert.equal(h.context.questionIndex, 1);
  assert.equal(h.context.listeningAudioRef.current, audio);
  assert.equal(audio.paused, false); assert.equal(audio.pauses, 0); assert.equal(audio.currentTime, 37.5);
  assert.equal(h.context.listeningSequenceRef.current, sequence); assert.equal(h.requests.length, 1);
  assert.equal(h.context.listeningPlaying, true);
});

test("next question while generating reuses the pending request and can start it", async () => {
  const h = harness(); await h.render(); const pending = h.context.playAiListening();
  h.context.nextQuestion(); await h.render({ ...fixture, id: "q2" });
  assert.equal(h.context.listeningLoading, true);
  h.requests[0].resolve({ ok: true, blob: async () => ({}) }); await pending; await h.flushFrames();
  assert.equal(h.requests.length, 1); assert.equal(h.context.listeningAudioRef.current.paused, false);
});

test("manual pause and next question keep the paused timestamp; resume does not fetch again", async () => {
  const h = harness(); const audio = await h.ready(); audio.currentTime = 12;
  h.context.stopAiListening(); await h.render({ ...fixture, id: "q2" });
  assert.equal(audio.paused, true); assert.equal(audio.currentTime, 12);
  await h.context.playAiListening(); assert.equal(audio.paused, false); assert.equal(h.requests.length, 1);
});

test("switching passage, completing practice and leaving the view pause the detached player", async () => {
  for (const exit of ["passage", "complete", "view", "error"]) {
    const h = harness(); const audio = await h.ready();
    if (exit === "complete") h.context.sectionComplete = true;
    if (exit === "view") h.context.view = "home";
    if (exit === "error") h.context.entryError = "invalid question";
    await h.render(exit === "passage" ? { ...fixture, transcript: "Different recording." } : fixture);
    assert.equal(audio.paused, true, exit); assert.equal(audio.pauses, 1, exit);
    assert.equal(h.context.listeningAudioRef.current, null, exit); assert.equal(h.context.listeningPlaying, false, exit);
  }
});

test("late generation after a material change cannot allocate or play a stale blob", async () => {
  const h = harness(); await h.render(); const pending = h.context.playAiListening();
  await h.render({ ...fixture, transcript: "New passage" });
  h.requests[0].resolve({ ok: true, blob: async () => ({}) }); await pending; await h.flushFrames();
  assert.equal(h.urls.length, 0); assert.equal(h.context.listeningAudioUrlsRef.current.size, 0);
  assert.equal(h.context.listeningAudioRef.current, null);
});

test("queued animation frames cannot start playback after completion", async () => {
  const h = harness(); await h.render(); const pending = h.context.playAiListening();
  h.requests[0].resolve({ ok: true, blob: async () => ({}) }); await pending;
  const audio = h.context.listeningAudioRef.current; h.context.sectionComplete = true; await h.render();
  await h.flushFrames(); assert.equal(audio.plays, 0); assert.equal(audio.paused, true);
});

test("late resume success or failure cannot change the new material's state", async () => {
  for (const fails of [false, true]) {
    const h = harness(); const audio = await h.ready(); h.context.stopAiListening();
    const playback = deferred(); audio.play = () => playback.promise;
    const pending = h.context.playAiListening(); await h.render({ ...fixture, transcript: "Next passage" });
    if (fails) playback.reject(new Error("cancelled")); else playback.resolve();
    await pending; assert.equal(h.context.listeningPlaying, false); assert.equal(h.notices.length, 0);
  }
});

test("recorded audio also keeps its node across questions, and detaches safely", async () => {
  const h = harness(); const recorded = { ...fixture, audioSrc: "/one.mp3" };
  await h.render(recorded); const audio = h.context.listeningAudioRef.current;
  const initialPauses = audio.pauses; await audio.play(); audio.currentTime = 20;
  await h.render({ ...recorded, id: "q2" });
  assert.equal(h.context.listeningAudioRef.current, audio); assert.equal(audio.paused, false);
  assert.equal(audio.pauses, initialPauses); assert.equal(audio.currentTime, 20);
  await h.render({ ...recorded, audioSrc: "/two.mp3" }); assert.equal(audio.paused, true);
  assert.equal((source.match(/<audio ref=\{attachListeningAudio\}/g) ?? []).length, 2);
});
