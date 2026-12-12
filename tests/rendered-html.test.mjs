import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Deployment-only checks run when operators supply these private documents.
async function deploymentFile(t, path) {
  try { return await readFile(new URL(path, import.meta.url), "utf8"); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    t.skip("Deployment file not present: " + path);
    return null;
  }
}

async function render(path = "/", env = {}, requestInit = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(new URL(path, "http://localhost"), { headers: { accept: "text/html" }, ...requestInit }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) }, ...env },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("only the speaking page permits same-origin microphone access", async () => {
  const speaking = await render("/speaking");
  assert.equal(speaking.status, 200);
  assert.equal(speaking.headers.get("permissions-policy"), "camera=(), geolocation=(), microphone=(self)");
  await speaking.text();
  for (const path of ["/", "/practice"]) {
    const response = await render(path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("permissions-policy"), "camera=(), geolocation=(), microphone=()");
    await response.text();
  }
});

test("retired Douyin miniapp endpoints return 404 for every previously supported method", async () => {
  const endpoints = [
    ["/api/douyin/login", "POST"],
    ["/api/douyin/me", "GET"],
    ["/api/douyin/logout", "POST"],
    ["/api/douyin/account", "DELETE"],
    ["/api/douyin/speech", "GET"],
    ["/api/douyin/speech", "POST"],
  ];
  for (const [path, method] of endpoints) {
    const response = await render(path, {}, { method, headers: { accept: "application/json" } });
    assert.equal(response.status, 404, `${method} ${path}`);
    assert.equal(response.headers.get("location"), null, `${method} ${path}`);
  }
});

test("website pages render and account route exports remain after miniapp retirement", async () => {
  for (const path of ["/", "/practice", "/me"]) {
    const response = await render(path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /id="main-content"/, path);
    assert.match(html, /<button\b[^>]*class="account\s*"[^>]*>[\s\S]*?注册 \/ 登录[\s\S]*?<\/button>/, path);
  }
  // Account handlers import cloudflare:workers; their runtime checks require Wrangler.
  const [accountRoute, loginRoute] = await Promise.all([
    readFile(new URL("../app/api/auth/me/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(accountRoute, /export async function GET\(request: Request\)/);
  assert.match(loginRoute, /export async function POST\(request: Request\)/);
});

test("all study routes render the shared shell without an account or remote services", async () => {
  for (const path of ["/vocabulary", "/review", "/favorites", "/summary", "/heatmap", "/me"]) {
    const response = await render(path);
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.match(html, /premium-shell/, path);
    assert.match(html, /id="main-content"/, path);
    assert.match(html, /跳到主要内容/, path);
  }
});

test("homepage links to a standalone message wall", async () => {
  const home = await (await render("/")).text();
  assert.match(home, /class="wall-entrance" href="\/message-wall"/);
  assert.doesNotMatch(home, /class="wall-board"/);

  const response = await render("/message-wall");
  assert.equal(response.status, 200);
  const wall = await response.text();
  assert.match(wall, /<title>备考留言墙｜CET通<\/title>/);
  assert.match(wall, /id="message-wall-title">备考留言墙/);
  assert.match(wall, /点赞最多/);
});

test("withdrawn preview and audit URLs return 410 before assets are read", async () => {
  for (const path of ["/previews/cet4-mock-01.webp", "/previews/cet6-predict-01.png", "/data/material-audit.json"]) {
    const response = await render(path);
    assert.equal(response.status, 410, path);
    assert.equal(response.headers.get("x-robots-tag"), "noindex", path);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("mobile navigation exposes the message wall and marks one item active", async () => {
  const cases = [["/", "/"], ["/vocabulary", "/vocabulary?exam=CET-4"], ["/practice", "/practice?exam=CET-4"], ["/review", "/review"], ["/message-wall", "/message-wall"], ["/me", "/me"], ["/summary", "/me"], ["/heatmap", "/me"], ["/favorites", "/me"]];
  for (const [path, activeHref] of cases) {
    const html = await (await render(path)).text();
    const nav = html.match(/<nav class="mobile-nav"[\s\S]*?<\/nav>/)?.[0];
    assert.ok(nav, path);
    const links = [...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
    assert.deepEqual(links.map((link) => link[1].match(/href="([^"]+)"/)[1]), ["/", "/practice?exam=CET-4", "/vocabulary?exam=CET-4", "/learn", "/review", "/message-wall", "/me"], path);
    assert.deepEqual(links.map((link) => link[2].replace(/<span\b[^>]*>.*?<\/span>/g, "")), ["学习", "刷题", "背词", "指南", "复习", "留言墙", "我的"], path);
    const active = links.filter((link) => link[1].includes('aria-current="page"'));
    assert.equal(active.length, 1, path);
    assert.ok(active[0][1].includes(`href="${activeHref}"`), path);
    assert.doesNotMatch(nav, /href="\/(?:summary|heatmap)"/);
  }
  const source = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.ok(source.includes('href={`/practice?exam=${exam}`}'));
  assert.ok(source.includes('href={`/vocabulary?exam=${exam}`}'));
});

test("My exposes reports and collections without forcing login, and reports lead back", async () => {
  const html = await (await render("/me")).text();
  assert.match(html, /<h1 id="my-learning-title">我的<\/h1>/);
  const links = html.match(/<nav class="my-learning-links"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(links);
  for (const [path, label] of [["/summary", "刷题总结"], ["/heatmap", "学习记录"], ["/favorites", "我的收藏"]]) {
    assert.ok(links.includes(`href="${path}"`));
    assert.ok(links.includes(label));
  }
  assert.match(html, /全年热力图/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
  for (const path of ["/summary", "/heatmap"]) {
    const report = await (await render(path)).text();
    assert.match(report, /class="my-learning-back" href="\/me">← 返回我的/);
    assert.match(report, /href="\/heatmap">学习记录/);
  }
});

test("mobile bar has seven readable items and shared safe-area offsets", async () => {
  const css = (await readFile(new URL("../app/premium.css", import.meta.url), "utf8")).replace(/\s+/g, "");
  assert.match(css, /\.premium-shell\.mobile-nav\{display:grid;grid-template-columns:repeat\(7,minmax\(0,1fr\)\)/);
  assert.match(css, /bottom:calc\(var\(--mobile-nav-height\)\+env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /padding-bottom:calc\(var\(--mobile-nav-height\)\+30px\+env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /box-sizing:border-box;width:100%;min-height:calc\(var\(--mobile-nav-height\)\+env\(safe-area-inset-bottom\)\)/);
});

test("the exam pack replaces appreciation only on its Shanghai campaign day", async (t) => {
  const clock = t.mock.method(Date, "now", () => Date.parse("2026-12-10T00:00:00+08:00"));
  const html = await (await render("/")).text();
  assert.match(html, /紧急考前速通包/);
  assert.match(html, /含四六级考前预测卷/);
  assert.match(html, /href="https:\/\/ifdian\.net\/item\/9de43d2ac7d811f19d5f52540025c377"/);
  assert.doesNotMatch(html, /cettong-appreciation-code\.png/);
  clock.mock.mockImplementation(() => Date.parse("2026-12-13T00:00:00+08:00"));
  const expired = await (await render("/")).text();
  assert.match(expired, /id="exam-pack"/);
  assert.doesNotMatch(expired, /限时一天！|先到先得/);
});

test("homepage displays the appreciation code and shared navigation opens the same code", async (t) => {
  t.mock.method(Date, "now", () => Date.parse("2026-12-09T23:59:59+08:00"));
  const home = await (await render("/")).text();
  assert.doesNotMatch(home, /class="study-community"|wechat-study-group-invite|ifdian\.net\/a\/iam_ARC|加入四六级交流群|致谢墙|class="supporter-wall"/);
  const card = home.match(/<section id="wechat-appreciation"[\s\S]*?<\/section>/)?.[0];
  assert.ok(card);
  assert.match(card, /愿你考的都会，<\/span><span>蒙的都对！/);
  assert.match(card, /如果你觉得这个网站帮助到了你，欢迎打赏主播，服务器和域名都是我自费的，感谢你让CET通能够长久地维护下去，帮助到更多人。/);
  assert.match(card, /<strong>微信赞赏码<\/strong>/);
  assert.match(card, /src="\/community\/cettong-appreciation-code\.png"/);
  assert.ok(home.indexOf('class="community-shortcuts"') < home.indexOf('class="study-focus-grid"'));

  const me = await (await render("/me")).text();
  const community = me.match(/<section class="study-community"[\s\S]*?<\/section>/)?.[0];
  assert.ok(community);
  assert.match(community, /群号 <b>730715477<\/b>/);
  assert.match(community, /复制群号/);
  assert.ok(me.indexOf('class="my-learning-links"') < me.indexOf('class="study-community"'));

  const practice = await (await render("/practice")).text();
  assert.doesNotMatch(practice, /class="study-community"|class="community-shortcuts"/);
  for (const html of [home, practice]) {
    const sidebar = html.match(/<div class="rail-community"[\s\S]*?<\/div>/)?.[0];
    assert.ok(sidebar);
    assert.match(sidebar, /<button\b[^>]*aria-controls="wechat-appreciation-dialog"[^>]*>[\s\S]*?<b>赞赏 CET通<\/b>/);
    assert.doesNotMatch(sidebar, /730715477|加入四六级交流群|打赏作者/);
    const dialogs = [...html.matchAll(/<dialog id="wechat-appreciation-dialog"[\s\S]*?<\/dialog>/g)];
    assert.equal(dialogs.length, 1);
    assert.match(dialogs[0][0], /src="\/community\/cettong-appreciation-code\.png"/);
  }
});

test("study pages preload only the data they use before hydration", async () => {
  const home = await (await render("/")).text();
  assert.match(home, /<link rel="preload" href="\/api\/community\/stats" as="fetch"/);
  assert.doesNotMatch(home, /<link rel="preload" href="\/practice-data\//);

  const practice = await (await render("/practice?exam=CET-6&section=reading")).text();
  const revision = practice.match(/<link rel="preload" href="\/practice-data\/snapshots\/repeat-v1\/([a-f0-9]{64})\.json" as="fetch"/)?.[1];
  assert.ok(revision);
  const bank = JSON.parse(await readFile(new URL(`../dist/client/practice-data/snapshots/repeat-v1/${revision}.json`, import.meta.url), "utf8"));
  assert.equal(bank.revision, revision);
  assert.ok(bank.questions.length > 0);

  assert.doesNotMatch(home + practice, /exam-paper-bundles/);
});

test("retired support pages and third-party payment routes respond with 404", async () => {
  for (const [path, method] of [
    ["/admin/supporters", "GET"],
    ["/api/supporters", "GET"],
    ["/api/admin/supporters", "GET"],
    ["/api/admin/homepage-stats", "GET"],
    ["/api/auth/afdian/start", "GET"],
    ["/api/auth/afdian/callback", "GET"],
    ["/api/payment/afdian/url", "POST"],
    ["/api/payment/afdian/sync", "POST"],
    ["/api/payment/afdian/webhook", "POST"],
  ]) {
    const response = await render(path, {}, { method });
    assert.equal(response.status, 404, `${method} ${path}`);
  }
});

test("original forest palette retains complete labels and accessible content priorities", async () => {
  const [css, page, home] = await Promise.all([
    readFile(new URL("../app/premium.css", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/study-home.tsx", import.meta.url), "utf8"),
  ]);
  const compactCss = css.replace(/\s+/g, "");
  assert.match(compactCss, /--ink:#102d27/);
  assert.match(compactCss, /--paper:#f3f2eb/);
  assert.match(compactCss, /--lime:#dffb58/);
  assert.match(compactCss, /background:linear-gradient\(180deg,#0e2a250%,#132f2a60%,#102822100%\);color:#fff/);
  assert.match(compactCss, /\.study-button-lime\{background:var\(--lime\);color:var\(--ink\)/);
  assert.match(compactCss, /max-width:none;white-space:normal;overflow:visible/);
  assert.match(compactCss, /has-passage\.options:not\(\.dense\)\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(compactCss, /prefers-reduced-motion:reduce/);
  assert.match(compactCss, /forced-colors:active/);
  assert.match(compactCss, /input:not\(\[type=checkbox\]\)/);
  assert.doesNotMatch(home, /study-focus-art|study-type-sculpture/);
  assert.match(home, /aria-labelledby="study-focus-title"/);
  assert.match(home, /className="study-tool study-tool-library"/);
  assert.doesNotMatch(page, /<em>\{questionBank\.filter/);
  assert.match(page, /followingPracticeSetIndex\(practiceSets/);
});

test("trial persistence and account restoration retain their isolation guards", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /const savedComplete = trialActive \? examQuestions\.length > 0 && examQuestions\.every/);
  assert.match(page, /if \(!hydrated \|\| syncPendingRef\.current\) return;\s+const savedComplete/);
  assert.match(page, /questionSubmittedRef\.current = false; wordMarkedRef\.current = false;\s+questionStartedAt\.current = Date\.now\(\); wordStartedAt\.current = Date\.now\(\);/);
  for (const action of ["extendQuestionSession", "finishQuestionSession", "extendWordSession", "finishWordSession"]) {
    assert.match(page, new RegExp(`function ${action}\\(\\) \\{\\s+if \\(!hydrated \\|\\| syncPendingRef\\.current\\)`));
  }
  assert.match(page, /setTimeout\(\(\) => syncController\.abort\(\), 12000\)/);
  assert.match(page, /syncController\.abort\(\); wordFocusRequestRef\.current\?\.abort\(\)/);
});

test("legacy AdSense settings cannot load ads or authorize a seller", async () => {
  const env = { ADSENSE_CLIENT_ID: "ca-pub-1111222233334444", ADSENSE_ADS_ENABLED: "true" };
  for (const path of ["/", "/speaking", "/privacy"]) {
    const page = await render("https://www.cettong.com" + path, env);
    assert.equal(page.status, 200);
    assert.doesNotMatch(await page.text(), /google-adsense-account|googlesyndication\.com/);
  }
  assert.equal((await render("https://www.cettong.com/ads.txt", env)).status, 404);
});

test("server-renders an actionable study home and original practice", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /CET通/);
  assert.match(html, /开始 3 题试练/);
  assert.match(html, /今日计划/);
  const { productRoutes } = await import("../lib/product-navigation.ts");
  const title = "CET通｜免费四六级原创刷题背词网站，完全开源";
  assert.equal(productRoutes.home.title, title);
  assert.equal(html.match(/<title>([^<]*)<\/title>/)?.[1], title);
  assert.equal(html.match(/property="og:title" content="([^"]+)"/)?.[1], title);
  assert.equal(html.match(/name="twitter:title" content="([^"]+)"/)?.[1], title);
  const description = html.match(/name="description" content="([^"]+)"/)?.[1];
  assert.match(description, /完全开源.*免费.*原创.*词汇/);
  assert.equal(html.match(/property="og:description" content="([^"]+)"/)?.[1], description);
  assert.equal(html.match(/name="twitter:description" content="([^"]+)"/)?.[1], description);
  assert.doesNotMatch(html, /href="\/materials|真题/);
  assert.doesNotMatch(html, /class="community-hub"/);

  const practiceResponse = await render("/practice");
  assert.equal(practiceResponse.status, 200);
  const practiceHtml = await practiceResponse.text();
  assert.match(practiceHtml, /专项练习/);
  assert.match(practiceHtml, /按四六级题型编写/);
  assert.match(practiceHtml, /正在准备题目，请稍候/);
});

test("production sources include community and storage bindings", async () => {
  const [page, schema, workerConfig] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /本站原创 · 按四六级题型编写/);
  assert.doesNotMatch(page, /原创题库已扩充至|<em>\{questionBank\.filter/);
  assert.doesNotMatch(page, /className="plan-card"/);
  assert.match(page, /待复习错题/);
  assert.match(schema, /question_sets/);
  assert.doesNotMatch(schema, /reminder_settings/);
  assert.match(workerConfig, /binding: "DB"/);
  assert.match(workerConfig, /binding: "FILES"/);
  assert.match(page, /community\/cettong-wechat\.jpg/);
  assert.match(page, /examPackUrl/);
  assert.doesNotMatch(page, /立即开通 VIP|获取完整版需开通 VIP|开通会员下载/);
});

test("first-use paths have working controls", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /setTrialDone\(\(value\) => value \+ 1\)/);
  assert.match(page, /trialActive && trialDone >= 3/);
  assert.match(page, /openRegistrationAuth/);
  assert.match(page, /aria-label="考试级别与口语练习"/);
  assert.match(page, /<strong>四级<\/strong><small>CET-4<\/small>/);
  assert.match(page, /studyStorageKey\(storageScope, "activity"\)/);
  assert.doesNotMatch(page, /limit: "60"|已展示前 \{libraryItems\.length\} 份/);
});

test("retired archives return 410 on old entry points", async () => {
  for (const path of ["/materials", "/materials/", "/library", "/library/cet4", "/api/materials", "/api/materials/cet-4-1639/download", "/data/materials.json", "/exam-paper-bundles/cet-4.json", "/practice-source-catalog.json", "/exam-explanations/old.pdf", "/audio/cet4-2025-12-set1.mp3"]) {
    const response = await render(path);
    assert.equal(response.status, 410, path);
    assert.equal(response.headers.get("x-robots-tag"), "noindex", path);
  }
});

test("full practice mode keeps six sections, annual heatmap", async () => {
  const [page, practice] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/practice-content.ts", import.meta.url), "utf8"),
  ]);
  for (const label of ["听力理解", "选词填空", "长篇匹配", "仔细阅读", "段落翻译", "写作训练"]) assert.match(practice, new RegExp(label));
  assert.match(page, /length: 365/);
  assert.match(page, /heatmapWeeks/);
  assert.match(page, /className="heat-week"/);
  assert.doesNotMatch(page, /每日提醒|saveReminder|reminderOpen|Notification\.requestPermission/);
  assert.match(page, /调整计划/);
  assert.match(page, /刷题总结/);
  assert.doesNotMatch(page, /AI 学情分析|DEEPSEEK · AI COACH|study-analysis/);
  assert.match(page, /题型结构/);
  assert.match(page, /studyStorageKey\(storageScope, "activity-details"\)/);
});

test("vocabulary sessions finish cleanly and use the complete authorized bank", async () => {
  const [page, vocabularyRoute, favoritesRoute, wrongbookRoute, schema, migration, favoriteMigration] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/vocabulary/daily/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/favorites/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/wrongbook/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0009_rainy_ben_grimm.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0010_abnormal_colleen_wing.sql", import.meta.url), "utf8"),
  ]);
  assert.match(page, /今天的 \{targets\.words\} 个词已达标/);
  assert.match(page, /Finish · 完成今日背词/);
  assert.match(page, /再加练 10 个/);
  assert.match(page, /studyStorageKey\(storageScope, "word-cursors"\)/);
  assert.match(page, /DAILY VOCABULARY · 今日背词/);
  assert.match(page, /还不熟 · 稍后复习/);
  assert.match(page, /!wordMeaningVisible/);
  assert.match(page, /MY STUDY BOOKS · 学习本/);
  assert.match(page, /收藏题目/);
  assert.match(page, /收藏单词/);
  assert.match(page, /双击题目中的英文单词可收藏/);
  assert.match(page, /favoriteSelectedQuestionWord/);
  assert.doesNotMatch(page, /wordIndex % words\.length/);
  assert.match(vocabularyRoute, /nextCursor/);
  assert.match(vocabularyRoute, /wrongCount: known \? 0 : 1/);
  assert.match(favoritesRoute, /"question", "material", "word"/);
  assert.match(favoritesRoute, /requireSession/);
  assert.match(wrongbookRoute, /wordProgress\.wrongCount/);
  assert.match(wrongbookRoute, /requireSession/);
  assert.match(schema, /word_session_finished/);
  assert.match(schema, /word_known/);
  assert.match(schema, /wrongCount: integer\("wrong_count"\)/);
  assert.match(migration, /ALTER TABLE `word_progress` ADD `wrong_count`/);
  assert.match(favoriteMigration, /ALTER TABLE `favorites` ADD `title`/);
});

test("deployed vocabulary audit covers both exams without gaps", async (t) => {
  const audit = await deploymentFile(t, "../generated/vocabulary-audit.json");
  if (audit === null) return;
  const vocabularyAudit = JSON.parse(audit);
  assert.equal(vocabularyAudit.total, 9951);
  assert.equal(vocabularyAudit.examCounts["CET-4"], 4428);
  assert.equal(vocabularyAudit.examCounts["CET-6"], 5523);
  assert.equal(vocabularyAudit.sources.every((source) => source.continuousNumbering && source.emptyFields === 0), true);
});

test("mobile paths keep practice lightweight and defer large word batches", async () => {
  const [page, css, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(page, /vocabulary\/daily\?exam=\$\{exam\}&mode=\$\{wordMode\}&limit=60&cursor=\$\{cursor\}/);
  assert.doesNotMatch(page, /fetch\("\/practice-source-catalog\.json"/);
  assert.doesNotMatch(page, /practice-source-catalog\/\$\{targetExam\.toLowerCase\(\)\}-\$\{targetSection\}\.json/);
  assert.doesNotMatch(page, /sourceDocumentOpen|practiceSourcePreview/);
  const bankHook = await readFile(new URL("../app/use-practice-bank.ts", import.meta.url), "utf8");
  assert.match(page, /usePracticeBank\(questionBankRequired\)/);
  assert.match(bankHook, /if \(!questionBankRequired\) return/);
  assert.match(bankHook, /\/practice-data\/snapshots\//);
  assert.doesNotMatch(page, /-summary\.json/);
  assert.match(page, /nudgeHorizontal/);
  assert.match(page, /左右滑动查看全年 365 天/);
  assert.doesNotMatch(page, /exam-paper-bundles/);

  assert.match(css, /Two-row mobile header/);
  assert.match(css, /height:calc\(112px \+ env\(safe-area-inset-top\)\)/);
  assert.match(css, /\.exam-switch\{top:calc\(58px \+ env\(safe-area-inset-top\)\);left:12px;right:12px/);
  assert.match(css, /padding-top:calc\(132px \+ env\(safe-area-inset-top\)\);padding-bottom:calc\(84px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /height:calc\(66px \+ env\(safe-area-inset-bottom\)\);padding-bottom:env\(safe-area-inset-bottom\)/);
  assert.match(layout, /viewportFit: "cover"/);
  assert.match(css, /grid-template-columns:repeat\(53,minmax\(0,1fr\)\)/);
  assert.match(css, /touch-action:pan-x pinch-zoom/);
  assert.match(css, /-webkit-overflow-scrolling:touch/);
});

test("learning state is isolated by account and cleared from the signed-out view", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /cettong-study-v2:\$\{scope\}:/);
  assert.match(page, /user-\$\{auth\.current\.user\.id\}/);
  assert.match(page, /if \(!authReady \|\| \(questionBankRequired && !questionBank\.length\)\) return/);
  assert.match(page, /if \(!hydrated\) return/);
  assert.match(page, /localStorage\.removeItem\(studyStorageKey\("guest", name\)\)/);
  assert.doesNotMatch(page, /localStorage\.getItem\("cettong-activity-v1"\)/);
});

test("account security supports password changes and confirmed permanent deletion", async () => {
  const [page, passwordRoute, accountRoute, passwordLib] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/account/password/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/account/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/password.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /修改密码/);
  assert.match(page, /永久注销我的账号/);
  assert.match(page, /confirmation !== "注销账号"/);
  assert.match(passwordRoute, /verifyPassword/);
  assert.match(passwordRoute, /usernameCredentials/);
  assert.match(passwordRoute, /accountCredentials/);
  assert.match(passwordRoute, /db\.delete\(sessions\)/);
  assert.match(passwordRoute, /clearSessionCookie/);
  assert.match(accountRoute, /body\.confirmation !== "注销账号"/);
  assert.match(accountRoute, /usernameCredentials/);
  assert.match(accountRoute, /accountCredentials/);
  assert.match(accountRoute, /db\.delete\(users\)/);
  assert.match(accountRoute, /clearSessionCookie/);
  assert.match(passwordLib, /validatePassword/);
});

test("official-account verification creates unified username credentials and supports secure recovery", async () => {
  const [page, schema, registerRoute, loginRoute, wechatRoute, setupRoute, callbackRoute, wechatAuth, wechatMigration, usernameMigration, password, auth, platformSource, passwordModule, platformModule] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/register/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/wechat/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/wechat/setup/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/wechat/callback/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/wechat-auth.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0016_rapid_malice.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0017_neat_black_tarantula.sql", import.meta.url), "utf8"),
    readFile(new URL("../lib/password.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/auth.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/platform-account.ts", import.meta.url), "utf8"),
    import(new URL("../lib/password.ts", import.meta.url)),
    import(new URL("../lib/platform-account.ts", import.meta.url)),
  ]);
  assert.match(page, /YUZERO ACCOUNT · 煜零科技/);
  assert.match(page, /登录\$\{PLATFORM_ACCOUNT\.name\}/);
  assert.match(page, /进入 CET通/);
  assert.match(page, /用户名密码/);
  assert.match(page, /公众号验证 \/ 找回/);
  assert.match(page, /PLATFORM_ACCOUNT\.loginCommand/);
  assert.match(page, /PLATFORM_ACCOUNT\.recoveryCommand/);
  assert.doesNotMatch(page, /CETTONG_PRODUCT\.resourceCommand/);
  assert.match(page, /用户名 \/ 原邮箱/);
  assert.match(page, /原账号可输入邮箱/);
  assert.match(page, /煜零科技/);
  assert.match(page, /PLATFORM_ACCOUNT\.name}身份验证成功/);
  assert.doesNotMatch(page, /关注「CET通」/);
  assert.match(page, /退出登录/);
  assert.match(schema, /account_credentials/);
  assert.match(schema, /username_credentials/);
  assert.match(schema, /wechat_auth_challenges/);
  assert.match(registerRoute, /PLATFORM_ACCOUNT\.loginCommand/);
  assert.match(registerRoute, /status: 403/);
  assert.match(loginRoute, /usernameCredentials/);
  assert.match(loginRoute, /accountCredentials/);
  assert.match(loginRoute, /verifyPassword/);
  assert.match(loginRoute, /Credential lookup failed once; retrying/);
  assert.match(wechatRoute, /issueWechatSetupChallenge/);
  assert.match(wechatRoute, /accountIdentifier/);
  assert.match(wechatRoute, /db\.delete\(sessions\)/);
  assert.match(setupRoute, /acceptedTerms/);
  assert.match(setupRoute, /validateUsername/);
  assert.match(setupRoute, /consumeWechatSetupChallenge/);
  assert.match(setupRoute, /db\.insert\(usernameCredentials\)/);
  assert.match(setupRoute, /db\.insert\(wechatIdentities\)/);
  assert.match(setupRoute, /db\.delete\(sessions\)/);
  assert.match(callbackRoute, /event === "subscribe"/);
  assert.match(callbackRoute, /classifyOfficialAccountIntent/);
  assert.match(callbackRoute, /PLATFORM_ACCOUNT\.productsCommand/);
  assert.match(platformSource, /loginCommand: "验证码"/);
  assert.match(platformSource, /recoveryCommand: "找回密码"/);
  assert.match(platformSource, /煜零产品/);
  assert.match(platformSource, /CET通资料/);
  assert.match(platformSource, /YUZERO_LOGIN/);
  assert.doesNotMatch(platformSource, /煜零验证码|煜零找回|CET通验证码|CET通找回密码|CETTONG_LOGIN|CETTONG_RECOVERY/);
  for (const userFacingSource of [page, callbackRoute]) {
    assert.doesNotMatch(userFacingSource, /煜零验证码|CET通验证码/);
  }
  assert.match(wechatAuth, /randomBytes\(32\)/);
  assert.match(wechatAuth, /consumed_at IS NULL/);
  assert.match(wechatAuth, /c\.expires_at > \?/);
  assert.match(wechatAuth, /RETURNING token_hash/);
  assert.match(wechatAuth, /await d1\.batch\(\[/);
  assert.match(wechatAuth, /WHERE token_hash = \? AND consumed_at IS NULL AND expires_at > \?/);
  assert.match(wechatMigration, /CREATE TABLE `wechat_auth_codes`/);
  assert.match(usernameMigration, /CREATE TABLE `username_credentials`/);
  assert.match(usernameMigration, /CREATE UNIQUE INDEX `username_credentials_normalized_uidx`/);
  assert.match(usernameMigration, /CREATE TABLE `wechat_auth_challenges`/);
  assert.match(password, /PBKDF2/);
  assert.match(password, /100_000/);
  assert.equal(passwordModule.normalizeUsername(" Ａlice "), "alice");
  assert.equal(passwordModule.displayUsername("　小胡_01　"), "小胡_01");
  assert.equal(passwordModule.validateUsername("小胡_01"), null);
  assert.equal(typeof passwordModule.validateUsername("bad name"), "string");
  assert.equal(typeof passwordModule.validateUsername("CET通"), "string");
  assert.equal(typeof passwordModule.validateUsername("YuZero"), "string");
  assert.equal(typeof passwordModule.validateUsername("煜零科技账号"), "string");
  assert.equal(typeof passwordModule.validateUsername("煜零科技统一账号"), "string");
  const storedHash = await passwordModule.hashPassword("correct-horse-battery-staple");
  assert.match(storedHash, /^pbkdf2-sha256\$100000\$/);
  assert.equal(await passwordModule.verifyPassword("correct-horse-battery-staple", storedHash), true);
  assert.equal(await passwordModule.verifyPassword("wrong-password", storedHash), false);
  assert.match(auth, /productionHost \|\| url\.protocol === "https:"/);
  assert.match(auth, /服务暂时开小差，请稍后重试/);
  assert.doesNotMatch(auth, /error\.message/);
  assert.equal(platformModule.PLATFORM_ACCOUNT.name, "煜零科技统一账号");
  assert.equal(platformModule.PLATFORM_ACCOUNT.loginCommand, "验证码");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "验证码", eventKey: "" }), "login");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "验 证 码", eventKey: "" }), "login");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "", isSubscribe: true }), "login");
  assert.equal(platformModule.PLATFORM_ACCOUNT.recoveryCommand, "找回密码");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "找回密码", eventKey: "" }), "recovery");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "煜零产品", eventKey: "" }), "products");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "帮助", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "菜单", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "CET通资料", eventKey: "" }), "cettong-resources");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "煜零验证码", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "煜零科技验证码", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "煜零找回", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "煜零找回密码", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "CET通验证码", eventKey: "" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "CET通找回密码", eventKey: "" }), null);
  for (const oldGenericCommand of ["登录码", "注册", "登录", "重置密码", "忘记密码"]) {
    assert.equal(platformModule.classifyOfficialAccountIntent({ content: oldGenericCommand, eventKey: "" }), null);
  }
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "YUZERO_LOGIN" }), "login");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "YUZERO_RECOVERY" }), "recovery");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "YUZERO_PRODUCTS" }), "products");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "CETTONG_RESOURCES" }), "cettong-resources");
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "CETTONG_LOGIN" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "", eventKey: "CETTONG_RECOVERY" }), null);
  assert.equal(platformModule.classifyOfficialAccountIntent({ content: "其他产品资料", eventKey: "" }), null);
});

test("unified account documentation describes stable IDs and cross-domain login", async (t) => {
  const unifiedAccountDoc = await deploymentFile(t, "../docs/yuzero-unified-account.md");
  if (unifiedAccountDoc === null) return;
  assert.doesNotMatch(unifiedAccountDoc, /煜零验证码|CET通验证码/);
  assert.match(unifiedAccountDoc, /`users\.id` 是不可变的煜零科技统一用户 ID/);
  assert.match(unifiedAccountDoc, /不同根域名之间不得直接共享 Cookie/);
  assert.match(unifiedAccountDoc, /短时、一次性且绑定目标产品的授权码/);
});

test("daily practice only uses AI-original questions and never opens past-paper files", async () => {
  const [page, practicePage, css, vite, aiPractice, expandedPractice, volume3Practice, apiRoute, baseMigration, expansionMigration, volume3Migration] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/practice/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/approved-ai-practice.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/approved-ai-practice-expanded.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/approved-ai-practice-volume3.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/practice/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0011_ai_original_practice.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0012_ai_practice_expansion.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0014_ai_practice_volume3.sql", import.meta.url), "utf8"),
  ]);
  assert.match(page, /SECTION COMPLETED/);
  assert.match(page, /接下来还能练什么/);
  assert.match(page, /Finish · 完成今日刷题/);
  assert.match(page, /再加练 5 题/);
  assert.doesNotMatch(page, /questionIndex % examQuestions\.length/);
  assert.doesNotMatch(page, /\(value \+ 1\) % examQuestions\.length/);
  assert.doesNotMatch(page, /yuzero|抖音/);
  assert.match(page, /下一组原创新题/);
  assert.match(page, /<span>原创题<\/span>/);
  assert.doesNotMatch(page, /已审核|审核题|审核通过/);
  assert.match(page, /playAiListening/);
  assert.doesNotMatch(page, /高拟真人英语语音|AI 合成语音|完成后可展开原文核对/);
  assert.match(page, /每日原创听力/);
  assert.match(page, /正在准备听力/);
  assert.match(page, /mobile-listening-audio/);
  assert.match(page, /听力已准备好，请点击下方播放器开始播放/);
  assert.doesNotMatch(page, /playBrowserListening|当前浏览器暂不支持语音播放，可展开听力原文练习/);
  assert.match(page, /answeredQuestionIds/);
  assert.match(page, /不会自动重复旧题/);
  assert.doesNotMatch(page, /openNextOriginalSource|practiceSourceCoverage|cettong-practice-source-cursors-v1/);
  assert.doesNotMatch(page, /下一份原卷|全资料新卷|source-practice-modal/);
  assert.match(page, /passage-panel/);
  assert.match(css, /max-height:min\(520px,58vh\)/);
  assert.match(aiPractice, /contentOrigin: "ai-original"/);
  assert.match(aiPractice, /reviewStatus: "approved"/);
  assert.match(aiPractice, /auditApprovedAiBank/);
  assert.match(aiPractice, /incomplete set:/);
  assert.match(expandedPractice, /ai-original-2026-08-v2/);
  assert.match(volume3Practice, /ai-original-2026-08-v3/);
  assert.match(practicePage, /view="practice"/);
  assert.match(page, /export default function Home\(\{ view: initialView = "home", initialWall \}/);
  assert.match(apiRoute, /like\(questionSets\.id, "ai-%"\)/);
  assert.match(apiRoute, /notInArray\(questions\.id, previousAnswers\)/);
  assert.doesNotMatch(apiRoute, /totalSeeded:/);
  assert.match(baseMigration, /'ai-c4-listening-reuse-cups',NULL,NULL,'AI 原创/);
  assert.match(expansionMigration, /'ai-v2-c4-listening-library-lockers',NULL,NULL,'AI 原创/);
  assert.doesNotMatch(`${baseMigration}\n${expansionMigration}\n${volume3Migration}`, /'真题'|cet-4-1645|cet-6-421/);
  const { approvedAiAudit, approvedAiQuestions } = await import(new URL("../lib/approved-ai-practice.ts", import.meta.url));
  assert.equal(approvedAiAudit.total, 1188);
  assert.equal(approvedAiAudit.setCount, 374);
  for (const exam of ["CET-4", "CET-6"]) {
    for (const section of ["listening", "cloze", "matching", "reading"]) {
      assert.equal(approvedAiQuestions.filter((question) => question.exam === exam && question.sectionKey === section).length, section === "listening" ? 150 : 120);
    }
    for (const section of ["translation", "writing"]) {
      assert.equal(approvedAiQuestions.filter((question) => question.exam === exam && question.sectionKey === section).length, 42);
    }
  }
  assert.match(vite, /host: "0\.0\.0\.0"/);
});

test("high-quality listening uses server TTS and English number pronunciation", async () => {
  const [speechRoute, practiceRoute, runtime, envExample, { normalizeEnglishSpeechText }, speechSettings] = await Promise.all([
    readFile(new URL("../app/api/audio/speech/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/practice/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/runtime.ts", import.meta.url), "utf8"),
    readFile(new URL("../.env.example", import.meta.url), "utf8"),
    import(new URL("../lib/english-speech.ts", import.meta.url)),
    import(new URL("../lib/practice-speech-key.ts", import.meta.url)),
  ]);
  assert.equal(speechSettings.SPEECH_DEFAULT_MODEL, "gpt-4o-mini-tts");
  assert.equal(speechSettings.SPEECH_DEFAULT_VOICE, "marin");
  assert.match(speechRoute, /SPEECH_DEFAULT_MODEL as DEFAULT_MODEL/);
  assert.match(speechRoute, /SPEECH_DEFAULT_VOICE as DEFAULT_VOICE/);
  assert.match(speechRoute, /normalizeListeningTranscript/);
  assert.match(speechRoute, /practiceSpeechKey\(spokenText, apiKey, model, voice\)/);
  assert.match(speechSettings.practiceSpeechKey("Example", undefined, "gpt-4o-mini-tts", "marin"), /^practice-speech\/v2\/[a-f0-9]{64}\.mp3$/);
  assert.match(speechRoute, /AI-generated|lifelike CET English listening recording|Do not read the speaker labels/);
  assert.equal(speechSettings.SPEECH_CF_MODEL, "@cf/deepgram/aura-2-en");
  assert.match(speechRoute, /SPEECH_CF_MODEL as CLOUDFLARE_VOICE_MODEL/);
  assert.match(speechRoute, /ai\.run\(CLOUDFLARE_VOICE_MODEL/);
  assert.match(speechRoute, /audioGenerationInFlight/);
  assert.match(runtime, /AI\?:/);
  assert.doesNotMatch(practiceRoute, /\/audio\/cet[46]-/);
  assert.match(runtime, /OPENAI_API_KEY/);
  assert.match(envExample, /OPENAI_TTS_VOICE=marin/);
  assert.equal(
    normalizeEnglishSpeechText("In 2026, 82% returned by 1:30 p.m. after 1,200 trips and the 21st test."),
    "In twenty twenty-six, eighty-two percent returned by one thirty p.m. after one thousand two hundred trips and the twenty-first test.",
  );
});

test("public launch surfaces include trusted metadata, consent, support and abuse protection", async () => {
  const [page, layout, site, registerRoute, loginRoute, wechatSetupRoute, rateLimit, schema, migration, terms, privacy, refund, robots, sitemap, nextConfig] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/site.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/register/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/wechat/setup/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/request-security.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0013_warm_naoko.sql", import.meta.url), "utf8"),
    readFile(new URL("../app/terms/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/privacy/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/refund/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../public/robots.txt", import.meta.url), "utf8"),
    readFile(new URL("../public/sitemap.xml", import.meta.url), "utf8"),
    readFile(new URL("../next.config.ts", import.meta.url), "utf8"),
  ]);
  assert.match(layout, /metadataBase: new URL\(SITE_URL\)/);
  assert.match(site, /https:\/\/www\.cettong\.com/);
  assert.doesNotMatch(layout, /x-forwarded-host/);
  assert.match(refund, /赞赏金额随心，学习功能和资料继续免费开放/);
  assert.match(page, /用户协议/);
  assert.match(page, /隐私政策/);
  assert.match(page, /支持与说明/);
  assert.match(page, /support@cettong\.com/);
  assert.match(registerRoute, /status: 403/);
  assert.match(registerRoute, /PLATFORM_ACCOUNT\.loginCommand/);
  assert.match(wechatSetupRoute, /acceptedTerms/);
  assert.match(wechatSetupRoute, /auth-wechat-setup-v1/);
  assert.match(wechatSetupRoute, /limit: 10, windowSeconds: 600/);
  assert.match(loginRoute, /auth-login/);
  assert.match(rateLimit, /cf-connecting-ip/);
  assert.match(rateLimit, /RETURNING attempts, reset_at/);
  assert.match(rateLimit, /尝试次数较多，请/);
  assert.match(schema, /request_rate_limits/);
  assert.match(migration, /CREATE TABLE `request_rate_limits`/);
  assert.match(terms, /不代表全国大学英语四、六级考试/);
  assert.match(privacy, /不保存明文/);
  assert.match(refund, /误付或重复支付/);
  assert.match(robots, /Disallow: \/api\//);
  assert.match(sitemap, /https:\/\/www\.cettong\.com\/practice/);
  assert.match(nextConfig, /X-Content-Type-Options/);
});

test("homepage shows a real privacy-preserving active learner count", async () => {
  const [page, route, schema, migration, styles] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/presence/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0015_active_learners.sql", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  const home = await readFile(new URL("../app/study-home.tsx", import.meta.url), "utf8");
  const counts = await readFile(new URL("../app/api/community/stats/route.ts", import.meta.url), "utf8");
  assert.match(home, /当前活跃 <b>\{activeLearners \?\? "—"\}<\/b> 人/);
  assert.match(page, /activeLearners=\{learnerCounts\.activeLearners\}/);
  const presence = await readFile(new URL("../app/use-presence.ts", import.meta.url), "utf8");
  assert.match(presence, /window\.setInterval\(refreshCounts, 60_000\)/);
  assert.match(presence, /Number\.isSafeInteger\(activeLearners\)/);
  assert.match(counts, /activeLearners: stale \? null : snapshot\.activeLearners/);
  assert.match(counts, /COUNT\(\*\) FROM active_learners WHERE last_seen_at >= \?/);
  assert.match(presence, /10 \* 60_000/);
  assert.match(route, /ACTIVE_WINDOW_MINUTES \* 60_000/);
  assert.match(route, /HttpOnly/);
  assert.doesNotMatch(route, /cf-connecting-ip|email|displayName/);
  assert.match(schema, /active_learners/);
  assert.match(migration, /CREATE INDEX `active_learners_seen_idx`/);
  assert.match(styles, /activeLearnerPulse/);
});
