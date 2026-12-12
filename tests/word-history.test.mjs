import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { createContext, runInContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { drizzle } from "drizzle-orm/d1";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as history from "../lib/word-history.ts";

const require = createRequire(import.meta.url);
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const compile = (source) => ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
function load(source, dependencies, globals = {}) {
  const context = createContext({ exports: {}, Response, Request, URL, URLSearchParams, AbortController, console, ...globals, require(name) { return dependencies[name] ?? require(name); } });
  runInContext(compile(source), context);
  return { context, module: context.exports };
}
const schema = load(await read("db/schema.ts"), {}).module;
const apiSource = await read("app/api/vocabulary/history/route.ts");
const pageSource = await read("app/page.tsx");
const componentSource = await read("app/word-history.tsx");
const sample = { id: "w1", word: "able", phonetic: "/eɪbl/", meaning: "能够的", exam: "CET-4" };

test("daily vocabulary reuses only catalog rows and bounds progress query parameters", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(`
    CREATE TABLE vocabulary(id TEXT PRIMARY KEY, exam TEXT, word TEXT, phonetic TEXT, meaning TEXT,
      example TEXT, frequency INTEGER, source_material_id TEXT);
    CREATE TABLE word_progress(user_id TEXT, word_id TEXT, status TEXT, mastery INTEGER, review_count INTEGER,
      wrong_count INTEGER, next_review_at INTEGER, last_reviewed_at INTEGER);
    INSERT INTO word_progress VALUES ('alice','w0','learning',10,1,0,0,0);
  `);
  const insert = sqlite.prepare("INSERT INTO vocabulary VALUES(?, 'CET-4', ?, '', 'word', '', ?, NULL)");
  for (let i = 0; i < 221; i++) insert.run("w" + i, "word" + i, 221 - i);
  const catalogQueries = [];
  const db = drizzle({ prepare(sql) {
    if (sql.includes('from "vocabulary"')) catalogQueries.push(sql);
    return { bind(...args) {
      assert.ok(args.length <= 100);
      return { async raw() {
        const statement = sqlite.prepare(sql);
        statement.setReturnArrays(true);
        return statement.all(...args);
      } };
    } };
  } });
  const { module: route } = load(await read("app/api/vocabulary/daily/route.ts"), {
    "@/db": { getDb: () => db }, "@/db/schema": schema, "@/lib/date": {}, "@/lib/request-security": {},
    "@/lib/auth": {
      getSessionUser(request) { const id = request.headers.get("x-test-user"); return id ? { id } : null; },
      jsonError(error) { throw error; },
    },
  });
  async function batch(id) {
    const response = await route.GET(new Request("https://test/api/vocabulary/daily?limit=220&cursor=220",
      { headers: id ? { "x-test-user": id } : {} }));
    return response.json();
  }
  const alice = await batch("alice");
  assert.equal(new Set(alice.words.map(word => word.id)).size, 220);
  assert.equal(alice.words[0].id, "w220");
  assert.equal(alice.words[1].progress.mastery, 10);
  assert.equal(alice.bank.nextCursor, 219);
  assert.equal(catalogQueries.length, 3);
  for (const id of ["bob", null]) assert.ok((await batch(id)).words.every(word => word.progress === null));
  assert.equal(catalogQueries.length, 3);
});

test("all rated words are stored distinctly, both known and again; legacy wrong words survive", () => {
  const legacy = { wordId: "old", word: "old", meaning: "旧的", exam: "CET-6", wrongCount: 1, mastery: 0 };
  let words = history.readLocalWordHistory(null, JSON.stringify([legacy]));
  words = history.recordStudiedWord(words, sample, "CET-4", "known", 1);
  words = history.recordStudiedWord(words, { ...sample, id: "w2", word: "across" }, "CET-4", "again", 2);
  words = history.recordStudiedWord(words, sample, "CET-4", "known", 3);
  assert.equal(words.length, 3);
  assert.equal(words.find((word) => word.wordId === "w1").reviewCount, 2);
  assert.equal(words.find((word) => word.wordId === "w1").mastery, 50);
  assert.equal(words.find((word) => word.wordId === "w2").mastery, 0);
  assert.equal(history.readLocalWordHistory(JSON.stringify(words), JSON.stringify([legacy])).length, 3);
});

test("guest aggregates or malformed storage never fabricate word history", () => {
  for (const raw of ["broken", '{"wordDone":300}', '[null,4,{"wordId":"x"}]', "null"]) assert.equal(history.readLocalWordHistory(raw).length, 0);
  assert.equal(history.historyOptions(new URLSearchParams("page=NaN&exam=oops")).page, 1);
  assert.equal(history.historyOptions(new URLSearchParams("page=-1")).page, 1);
  assert.equal(history.historyOptions(new URLSearchParams("q=" + "x".repeat(90))).query.length, 80);
});

test("local history pages cover every word, search meanings and split exam levels", () => {
  const words = Array.from({ length: 95 }, (_, i) => ({ wordId: `w${i}`, word: `word${String(i).padStart(3, "0")}`, meaning: i === 10 ? "特殊词义" : "词", phonetic: "", exam: i % 2 ? "CET-6" : "CET-4", mastery: 25, reviewCount: 1, lastReviewedAt: null }));
  const ids = [];
  for (let page = 1; page <= 3; page++) ids.push(...history.localHistoryPage(words, { page, exam: null, query: "" }).words.map((word) => word.wordId));
  assert.equal(new Set(ids).size, 95);
  assert.equal(history.localHistoryPage(words, { page: 1, exam: "CET-6", query: "" }).total, 47);
  assert.equal(history.localHistoryPage(words, { page: 1, exam: null, query: "特殊" }).total, 1);
  assert.equal(history.localHistoryPage(words, { page: 1, exam: null, query: "WORD010" }).total, 1);
});

function databaseFixture() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("CREATE TABLE vocabulary(id TEXT PRIMARY KEY, exam TEXT, word TEXT, phonetic TEXT, meaning TEXT); CREATE TABLE word_progress(user_id TEXT, word_id TEXT, status TEXT, mastery INTEGER, review_count INTEGER, wrong_count INTEGER, last_reviewed_at INTEGER, PRIMARY KEY(user_id,word_id));");
  const wordInsert = sqlite.prepare("INSERT INTO vocabulary VALUES(?,?,?,?,?)");
  const progressInsert = sqlite.prepare("INSERT INTO word_progress VALUES(?,?,?,?,?,?,?)");
  for (let i = 0; i < 247; i++) {
    const id = `word${String(i).padStart(3, "0")}`;
    wordInsert.run(id, i % 2 ? "CET-6" : "CET-4", id, "/word/", i === 5 ? "特殊词义" : "词汇");
    progressInsert.run("user-a", id, i % 2 ? "new" : "learning", i % 2 ? 0 : 25, 1, 0, null);
  }
  wordInsert.run("private", "CET-4", "private", "", "另一个账号独有");
  progressInsert.run("user-b", "private", "learning", 25, 1, 0, 10);
  const binding = { prepare(sql) { const stmt = sqlite.prepare(sql); return { bind(...values) { return {
    async raw() { stmt.setReturnArrays(true); return stmt.all(...values); },
    async all() { return { results: stmt.all(...values) }; },
  }; } }; } };
  let accesses = 0;
  const db = drizzle(binding, { schema });
  const { module } = load(apiSource, {
    "@/db": { getDb() { accesses++; return db; } }, "@/db/schema": schema, "@/lib/word-history": history,
    "@/lib/auth": { async requireSession(request) { const id = request.headers.get("x-test-user"); if (!id) throw new Response("Unauthorized", { status: 401 }); return { user: { id } }; }, jsonError(error) { if (error instanceof Response) return error; throw error; } },
  });
  return { async query(params = "", id = "user-a") { return module.GET(new Request(`https://test/api/vocabulary/history?${params}`, { headers: id ? { "x-test-user": id } : {} })); }, close() { sqlite.close(); }, get accesses() { return accesses; } };
}

test("history API requires authentication before DB access and never caches personal results", async () => {
  const fixture = databaseFixture();
  try {
    const anon = await fixture.query("", null);
    assert.equal(anon.status, 401); assert.equal(fixture.accesses, 0);
    assert.match(anon.headers.get("cache-control"), /no-store/);
    const response = await fixture.query();
    assert.equal(response.status, 200); assert.match(response.headers.get("cache-control"), /private, no-store/);
    assert.equal(response.headers.get("vary"), "Cookie");
  } finally { fixture.close(); }
});

test("actual D1 queries include known, again, and legacy zero-wrong records beyond the old 200 cap", async () => {
  const fixture = databaseFixture();
  try {
    const ids = [];
    for (let page = 1; page <= 7; page++) {
      const result = await (await fixture.query(`page=${page}`)).json();
      assert.equal(result.total, 247); assert.ok(result.words.length <= 40);
      ids.push(...result.words.map((word) => word.wordId));
    }
    assert.equal(new Set(ids).size, 247); assert.equal(ids.length, 247);
    const own = await (await fixture.query("userId=user-a", "user-b")).json();
    assert.equal(own.total, 1); assert.equal(own.words[0].wordId, "private");
    const empty = await (await fixture.query("", "user-c")).json();
    assert.equal(empty.total, 0);
  } finally { fixture.close(); }
});

test("history filters, invalid pages, and injection-like queries are bound safely", async () => {
  const fixture = databaseFixture();
  try {
    assert.equal((await (await fixture.query("exam=CET-6")).json()).total, 123);
    assert.equal((await (await fixture.query("q=特殊")).json()).words[0].wordId, "word005");
    assert.equal((await (await fixture.query("q=WORD010")).json()).total, 1);
    for (const q of ["' OR 1=1 --", "%", "_", "private"]) assert.equal((await (await fixture.query(`q=${encodeURIComponent(q)}`)).json()).total, 0);
    assert.equal((await (await fixture.query("page=999999")).json()).page, 7);
    assert.equal((await (await fixture.query("page=NaN")).json()).page, 1);
  } finally { fixture.close(); }
});

const pageTree = ts.createSourceFile("page.tsx", pageSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const nodes = [];
function visit(node) { nodes.push(node); ts.forEachChild(node, visit); }
visit(pageTree);
const functionSource = (name) => nodes.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name).getText(pageTree);
function navigationHarness() {
  const writes = [], fetches = [];
  const context = createContext({
    console, AbortController, URL, browseWordIndex: history.browseWordIndex,
    hydrated: true, wordSubmitting: false, wordBankLoading: false, wordPreviousLoading: false, wordBankExam: "CET-4", exam: "CET-4", focusedWord: null,
    displayedWordIndex: 1, wordIndex: 1, wordBrowseIndex: null, wordStartCursor: 10, words: [{ id: "a" }, { id: "b" }, { id: "c" }], wordMode: "sequential",
    wordPreviousRef: { current: null }, wordFocusRequestRef: { current: null }, wordMarkedRef: { current: false }, revealedWordId: "b",
    window: { speechSynthesis: { cancel() {} }, location: { href: "https://test/vocabulary" }, history: { replaceState() {} } },
    localStorage: { setItem(...args) { writes.push(args); } },
    setWordBrowseIndex(value) { context.wordBrowseIndex = value; }, setWordIndex(value) { context.wordIndex = typeof value === "function" ? value(context.wordIndex) : value; },
    setRevealedWordId(value) { context.revealedWordId = value; }, setWordPreviousLoading(value) { context.wordPreviousLoading = value; },
    setWordStartCursor(value) { context.wordStartCursor = value; }, setWords(value) { context.words = value(context.words); },
    setFocusedWord() {}, setWordFocusError() {}, setWordFocusLoading() {}, toast() {},
    async fetch(url, options) { fetches.push({ url, options }); return { ok: true, async json() { return { words: Array.from({ length: 10 }, (_, i) => ({ id: `before${i}` })) }; } }; },
  });
  runInContext(compile(`${functionSource("browseDailyWord")}\n${functionSource("closeFocusedWord")}`), context);
  return { context, writes, fetches };
}

test("real previous/next handlers only browse, hide the meaning, and preserve the learning cursor", async () => {
  const { context, writes, fetches } = navigationHarness();
  await context.browseDailyWord(-1);
  assert.equal(context.wordBrowseIndex, 0); assert.equal(context.wordIndex, 1); assert.equal(context.revealedWordId, null);
  context.displayedWordIndex = 0;
  await context.browseDailyWord(1);
  assert.equal(context.wordBrowseIndex, 1); assert.equal(context.wordIndex, 1);
  context.closeFocusedWord(); assert.equal(context.wordBrowseIndex, null);
  assert.equal(writes.length, 0); assert.equal(fetches.length, 0);
});

test("previous at a resumed bank boundary loads prior context without moving saved progress", async () => {
  const { context, writes, fetches } = navigationHarness();
  context.displayedWordIndex = 0; context.wordIndex = 0;
  await context.browseDailyWord(-1);
  assert.equal(context.wordBrowseIndex, 9); assert.equal(context.wordIndex, 10);
  assert.equal(context.words[context.wordIndex].id, "a");
  assert.equal(context.wordPreviousLoading, false); assert.equal(writes.length, 0);
  assert.match(fetches[0].url, /limit=10&cursor=0/);
  assert.equal(fetches[0].options.method, undefined);
});

test("account scope, read-only review, browser guard, mobile layout and bounded sync remain explicit", async () => {
  assert.match(pageSource, /WordHistory key=\{storageScope\}/);
  assert.equal([...pageSource.matchAll(/"word-mode",\s*"word-history",/g)].length, 2);
  assert.match(functionSource("markWord"), /wordBrowseIndex !== null/);
  assert.match(functionSource("markWord"), /controller\.abort\(\), 12000/);
  assert.match(functionSource("markWord"), /finally \{ window\.clearTimeout\(timeout\); \}/);
  assert.doesNotMatch(componentSource, /method:\s*["']POST|markWord\(/);
  assert.match(componentSource, /return \(\) => controller\.abort\(\)/);
  assert.match(componentSource, /if \(!controller\.signal\.aborted\) setResult/);
  const css = await read("app/word-history.css");
  assert.match(css, /@media\(max-width:600px\)/);
  assert.match(css, /min-height:46px/);
});

function componentHarness(props, globals = {}) {
  const slots = [], effects = [], pending = [];
  let cursor = 0;
  const hooks = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], (value) => { slots[i] = typeof value === "function" ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
    useEffect(callback, deps) { const i = cursor++; const previous = effects[i]; if (!previous || deps.some((value, n) => !Object.is(value, previous.deps[n]))) pending.push(() => { previous?.cleanup?.(); effects[i] = { deps, cleanup: callback() }; }); },
  };
  const { module } = load(componentSource + "\nexport { HistoryResults };", {
    react: hooks, "@/lib/word-history": history, "@/lib/study-storage": { studyStorage: globals.localStorage },
  }, globals);
  return {
    render() { cursor = 0; const tree = module.HistoryResults(props); while (pending.length) pending.shift()(); return tree; },
    async settle() { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); return this.render(); },
    close() { effects.forEach((effect) => effect?.cleanup?.()); },
    slots,
  };
}
function elements(node) {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!node || typeof node !== "object") return [];
  return [node, ...elements(node.props?.children)];
}
function textContent(node) {
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (node && typeof node === "object") return textContent(node.props?.children);
  return node === null || node === undefined || typeof node === "boolean" ? "" : String(node);
}
function button(tree, text) { const found = elements(tree).find((node) => node.type === "button" && textContent(node).includes(text)); assert.ok(found, text); return found; }

test("actual history UI traverses page boundaries in both directions and never marks review actions", async () => {
  const words = Array.from({ length: 95 }, (_, i) => ({ wordId: `word${i}`, word: `word${String(i).padStart(3, "0")}`, meaning: "词义", exam: "CET-4", phonetic: "", mastery: 25, reviewCount: 1, lastReviewedAt: null }));
  const h = componentHarness({ source: "local", storageKey: "user-a:history", legacyKey: "user-a:wrong", exam: "all", query: "" }, {
    localStorage: { getItem(key) { return key === "user-a:history" ? JSON.stringify(words) : null; } },
    fetch() { throw new Error("Local review should not make a network request"); },
  });
  let tree = h.render(); tree = await h.settle();
  button(tree, "word039").props.onClick(); tree = h.render();
  button(tree, "查看释义").props.onClick(); tree = h.render(); assert.ok(textContent(tree).includes("隐藏释义"));
  button(tree, "下一个").props.onClick(); tree = h.render(); tree = await h.settle();
  assert.ok(textContent(tree).includes("word040")); assert.ok(textContent(tree).includes("查看释义"));
  button(tree, "上一个").props.onClick(); tree = h.render(); tree = await h.settle();
  assert.ok(textContent(tree).includes("word039"));
  button(tree, "返回已背列表").props.onClick(); tree = h.render();
  button(tree, "下一页").props.onClick(); tree = h.render(); tree = await h.settle();
  button(tree, "下一页").props.onClick(); tree = h.render(); tree = await h.settle();
  button(tree, "word094").props.onClick(); tree = h.render();
  assert.equal(button(tree, "下一个").props.disabled, true);
  h.close();
});

test("unmounting account-scoped history aborts requests and discards late personal data", async () => {
  let resolve, signal;
  const response = new Promise((done) => { resolve = done; });
  const h = componentHarness({ source: "cloud", storageKey: "user-a:history", legacyKey: "user-a:wrong", exam: "all", query: "" }, {
    fetch(_url, options) { signal = options.signal; return response; },
  });
  h.render(); h.close(); assert.equal(signal.aborted, true);
  resolve({ ok: true, async json() { return { words: [{ word: "private" }], total: 1, page: 1, pageSize: 40 }; } });
  await h.settle();
  assert.equal(h.slots[1], null, "result must stay empty after the account-scoped view unmounts");
});

test("browse mode has a prominent status and real resume action, including completed days", async () => {
  const { module } = load(await read("app/word-browse-notice.tsx"), {});
  for (const finished of [false, true]) {
    let resumed = 0;
    const props = { finished, onResume() { resumed++; } };
    const html = renderToStaticMarkup(createElement(module.default, props));
    assert.match(html, /role="status"/);
    assert.match(html, /仅浏览 · 不计进度/);
    assert.match(html, /你现在处于浏览模式/);
    assert.match(html, /不增加今日已背，也不更新掌握度/);
    assert.match(html, /class="word-resume-button"/);
    assert.ok(html.includes(finished ? "退出浏览，返回今日完成页" : "退出浏览，继续背词"));
    module.WordResumeButton(props).props.onClick();
    assert.equal(resumed, 1);
  }
});

test("browse notices are conditional, resume controls appear above and below, and navigation warns before switching", async () => {
  assert.match(pageSource, /wordBrowseIndex !== null \? <WordBrowseNotice finished=\{wordSessionFinished\} onResume=\{closeFocusedWord\}/);
  assert.match(pageSource, /wordBrowseIndex !== null \? <WordResumeButton finished=\{wordSessionFinished\} onResume=\{closeFocusedWord\}/);
  assert.match(pageSource, /data-learning-mode=\{wordBrowseIndex !== null \? "browse" : "study"\}/);
  assert.doesNotMatch(pageSource, /随手翻一翻|"自由浏览"/);
  assert.match(pageSource, /点击前后切换会进入浏览模式，不计入已背/);
  assert.match(pageSource, /当前仅浏览；退出浏览后才会记录学习/);
  const css = await read("app/word-history.css");
  assert.match(css, /\.premium-shell \.word-card-featured > \.word-browse-banner\{[^}]*background:#153e33;color:#fff/);
  assert.match(css, /\.premium-shell \.word-card-featured \.word-resume-button\{[^}]*min-height:56px[^}]*background:#dfff62[^}]*font-size:1rem/);
  assert.match(css, /@media\(max-width:900px\)\{[^}]*flex-direction:column/);
});

test("a full favorites list uses one query and review batches both kinds without mixing accounts", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(`
    CREATE TABLE favorites(id INTEGER PRIMARY KEY, user_id TEXT, target_type TEXT, target_id TEXT,
      title TEXT, subtitle TEXT, detail TEXT, created_at INTEGER);
    CREATE TABLE questions(id TEXT PRIMARY KEY, set_id TEXT, stem TEXT, explanation TEXT);
    CREATE TABLE question_sets(id TEXT PRIMARY KEY, title TEXT, exam TEXT);
    CREATE TABLE vocabulary(id TEXT PRIMARY KEY, exam TEXT, word TEXT, phonetic TEXT, meaning TEXT);
    CREATE TABLE wrongbook(user_id TEXT, question_id TEXT, wrong_count INTEGER, correct_streak INTEGER,
      next_review_at INTEGER, updated_at INTEGER);
    CREATE TABLE word_progress(user_id TEXT, word_id TEXT, wrong_count INTEGER, mastery INTEGER, next_review_at INTEGER);
    INSERT INTO question_sets VALUES ('set', 'Reading', 'CET-4');
    INSERT INTO questions VALUES ('q', 'set', 'Question', 'Explanation');
    INSERT INTO favorites VALUES (1, 'a', 'question', 'q', 'Note', '', '', 900);
    INSERT INTO favorites VALUES (2, 'b', 'question', 'q', 'Private', '', '', 901);
    INSERT INTO wrongbook VALUES ('a', 'q', 3, 0, 500, 400), ('b', 'q', 9, 0, 200, 100);
    INSERT INTO word_progress VALUES ('a', '1', 2, 25, 300), ('b', '2', 1, 10, 400);
  `);
  for (let i = 1; i <= 205; i++) {
    sqlite.prepare("INSERT INTO vocabulary VALUES (?, 'CET-6', ?, '/w/', 'meaning')").run(String(i), "word" + i);
    sqlite.prepare("INSERT INTO favorites VALUES (NULL, 'a', 'word', ?, '', '', '', ?)").run(String(i), i);
  }
  let reads = 0;
  let batches = 0;
  const db = drizzle({
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      return { bind(...args) {
        assert.ok(args.length <= 100);
        return {
          raw() { reads++; stmt.setReturnArrays(true); return stmt.all(...args); },
          all() { return { results: stmt.all(...args) }; },
        };
      } };
    },
    async batch(queries) {
      batches++;
      assert.equal(queries.length, 2);
      return queries.map(query => query.all());
    },
  });
  async function get(name) {
    const { module } = load(await read(`app/api/${name}/route.ts`), {
      "@/db": { getDb: () => db }, "@/db/schema": schema, "@/lib/request-security": {},
      "@/lib/auth": { requireSession: () => ({ user: { id: "a" } }), jsonError(error) { throw error; } },
      "@/lib/approved-ai-practice": {
        findApprovedAiQuestion: id => id === "q" && { stem: "Current", answer: "B", explanation: "Why", setTitle: "Reading" },
      },
    });
    return (await module.GET(new Request("https://example.org/"))).json();
  }
  const { favorites } = await get("favorites");
  assert.equal(reads, 1);
  assert.equal(favorites.length, 200);
  assert.ok(favorites.every(item => item.userId === "a"));
  assert.equal(favorites[0].title, "Note");
  assert.equal(favorites[0].detail, "Explanation");
  assert.equal(favorites[1].title, "word205");
  assert.equal(favorites[1].detail, "meaning");
  const { items, words } = await get("wrongbook");
  assert.equal(batches, 1);
  assert.deepEqual(items.map(item => [item.answer, item.wrongCount]), [["B", 3]]);
  assert.deepEqual(words.map(item => [item.word, item.wrongCount]), [["word1", 2]]);
});
