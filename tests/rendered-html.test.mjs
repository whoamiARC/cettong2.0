import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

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
  for (const path of ["/", "/practice", "/materials", "/me"]) {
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

test("withdrawn preview and audit URLs return 404 before assets are read", async () => {
  for (const path of ["/previews/cet4-mock-01.webp", "/previews/cet6-predict-01.png", "/data/material-audit.json"]) {
    const response = await render(path);
    assert.equal(response.status, 404, path);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("mobile navigation exposes the message wall and marks one item active", async () => {
  const cases = [["/", "/"], ["/vocabulary", "/vocabulary?exam=CET-4"], ["/practice", "/practice?exam=CET-4"], ["/materials", "/materials"], ["/review", "/review"], ["/message-wall", "/message-wall"], ["/me", "/me"], ["/summary", "/me"], ["/heatmap", "/me"], ["/favorites", "/me"]];
  for (const [path, activeHref] of cases) {
    const html = await (await render(path)).text();
    const nav = html.match(/<nav class="mobile-nav"[\s\S]*?<\/nav>/)?.[0];
    assert.ok(nav, path);
    const links = [...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
    assert.deepEqual(links.map((link) => link[1].match(/href="([^"]+)"/)[1]), ["/", "/practice?exam=CET-4", "/vocabulary?exam=CET-4", "/materials", "/review", "/message-wall", "/me"], path);
    assert.deepEqual(links.map((link) => link[2].replace(/<span\b[^>]*>.*?<\/span>/g, "")), ["学习", "刷题", "背词", "资料", "复习", "留言墙", "我的"], path);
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
  const revision = practice.match(/<link rel="preload" href="\/practice-data\/snapshots\/([a-f0-9]{64})\.json" as="fetch"/)?.[1];
  assert.ok(revision);
  const bank = JSON.parse(await readFile(new URL(`../dist/client/practice-data/snapshots/${revision}.json`, import.meta.url), "utf8"));
  assert.equal(bank.revision, revision);
  assert.ok(bank.questions.length > 0);

  const materials = await (await render("/materials")).text();
  assert.match(materials, /<link rel="preload" href="\/exam-paper-bundles\/cet-4-summary\.json" as="fetch"/);
  const full = JSON.parse(await readFile(new URL("../dist/client/exam-paper-bundles/cet-4.json", import.meta.url), "utf8"));
  const first = full.bundles[0];
  const detail = JSON.parse(await readFile(new URL(`../dist/client/exam-paper-bundles/details/${first.id}.json`, import.meta.url), "utf8"));
  assert.deepEqual(detail, first);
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

// Synthetic fixture only: these tests inspect HTML and never fetch an ad.
const testAdSenseClient = "ca-pub-1111222233334444";
const testAdSenseEnv = { ADSENSE_CLIENT_ID: testAdSenseClient, ADSENSE_ADS_ENABLED: "true" };

test("AdSense verification works before ads are enabled, then enables one async script", async () => {
  const verification = await render("https://www.cettong.com/", { ADSENSE_CLIENT_ID: testAdSenseClient });
  assert.equal(verification.status, 200);
  const verificationHtml = await verification.text();
  const head = verificationHtml.match(/<head>[\s\S]*?<\/head>/)?.[0] ?? "";
  assert.match(head, /<meta name="google-adsense-account" content="ca-pub-1111222233334444"/);
  assert.doesNotMatch(verificationHtml, /pagead2\.googlesyndication\.com/);

  const enabled = await render("https://www.cettong.com/", testAdSenseEnv);
  const enabledHtml = await enabled.text();
  const scripts = enabledHtml.match(/<script\b[^>]*src="https:\/\/pagead2\.googlesyndication\.com[^>]*>/g) ?? [];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0], /\basync(?:=|\s|>)/);
  assert.match(scripts[0], /crossorigin="anonymous"/i);
  assert.match(scripts[0], /client=ca-pub-1111222233334444/);
  assert.match(enabledHtml, /全部真题资料免费开放/);
});

test("ads.txt serves the same publisher, supports HEAD, and redirects the apex domain", async () => {
  const response = await render("https://www.cettong.com/ads.txt", testAdSenseEnv);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(await response.text(), "google.com, pub-1111222233334444, DIRECT, f08c47fec0942fa0\n");
  const head = await render("https://www.cettong.com/ads.txt", testAdSenseEnv, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const post = await render("https://www.cettong.com/ads.txt", testAdSenseEnv, { method: "POST" });
  assert.equal(post.status, 405);
  assert.equal(post.headers.get("allow"), "GET, HEAD");
  const apex = await render("http://cettong.com/ads.txt", testAdSenseEnv);
  assert.equal(apex.status, 308);
  assert.equal(apex.headers.get("location"), "https://www.cettong.com/ads.txt");
});

test("missing or malformed publisher settings cannot load ads or authorize a seller", async () => {
  for (const client of [undefined, "", "ca-pub-0000000000000000", "pub-1111222233334444", "ca-pub-123", 'ca-pub-1111222233334444" onclick="bad']) {
    const env = { ADSENSE_CLIENT_ID: client, ADSENSE_ADS_ENABLED: "true" };
    const html = await (await render("https://www.cettong.com/", env)).text();
    assert.doesNotMatch(html, /google-adsense-account|pagead2\.googlesyndication\.com/);
    const record = await render("https://www.cettong.com/ads.txt", env);
    assert.equal(record.status, 404);
    assert.equal(record.headers.get("cache-control"), "no-store");
  }
});

test("previews and forged request headers cannot enable AdSense", async () => {
  for (const origin of ["http://localhost", "https://preview.workers.dev", "https://www.cettong.com.evil.test"]) {
    const html = await (await render(`${origin}/`, testAdSenseEnv)).text();
    assert.doesNotMatch(html, /google-adsense-account|pagead2\.googlesyndication\.com/);
    assert.equal((await render(`${origin}/ads.txt`, testAdSenseEnv)).status, 404);
  }
  const forged = { headers: { accept: "text/html", "x-cettong-adsense-client": testAdSenseClient, "x-cettong-adsense-enabled": "true" } };
  const html = await (await render("https://www.cettong.com/", {}, forged)).text();
  assert.doesNotMatch(html, /google-adsense-account|pagead2\.googlesyndication\.com/);
  const disabledHtml = await (await render("https://www.cettong.com/", { ADSENSE_CLIENT_ID: testAdSenseClient, ADSENSE_ADS_ENABLED: "false" }, forged)).text();
  assert.match(disabledHtml, /google-adsense-account/);
  assert.doesNotMatch(disabledHtml, /pagead2\.googlesyndication\.com/);
});

test("server-renders an actionable study home and keeps materials and practice on their own pages", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /CET通/);
  assert.match(html, /开始 3 题试练/);
  assert.match(html, /今日计划/);
  assert.match(html, /href="\/materials"/);
  assert.doesNotMatch(html, /class="community-hub"/);
  assert.match(html, /历年真题原卷与现有配套听力免费开放/);
  const materialsResponse = await render("/materials");
  assert.equal(materialsResponse.status, 200);
  const materialsHtml = await materialsResponse.text();
  assert.match(materialsHtml, /历年真题套装/);
  assert.match(materialsHtml, /选择考试时间和套数/);
  assert.ok(materialsHtml.indexOf('class="paper-library"') < materialsHtml.indexOf('class="community-hub"'));

  const practiceResponse = await render("/practice");
  assert.equal(practiceResponse.status, 200);
  const practiceHtml = await practiceResponse.text();
  assert.match(practiceHtml, /专项练习/);
  assert.match(practiceHtml, /非官方真题/);
  assert.match(practiceHtml, /正在准备题目，请稍候/);
});

test("production sources include free library, community and storage bindings", async () => {
  const [page, schema, workerConfig] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../vite.config.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /原创题 · 依照考试题型编写，非官方真题/);
  assert.doesNotMatch(page, /原创题库已扩充至|<em>\{questionBank\.filter/);
  assert.doesNotMatch(page, /className="plan-card"/);
  assert.match(page, /待复习错题/);
  assert.match(schema, /question_sets/);
  assert.doesNotMatch(schema, /reminder_settings/);
  assert.match(workerConfig, /binding: "DB"/);
  assert.match(workerConfig, /binding: "FILES"/);
  assert.match(page, /全部真题资料免费开放/);
  assert.match(page, /community\/cettong-wechat\.jpg/);
  assert.match(page, /QQ群 730715477/);
  assert.match(page, /examPackUrl/);
  assert.doesNotMatch(page, /立即开通 VIP|获取完整版需开通 VIP|开通会员下载/);
});

test("first-use and material discovery paths have working controls", async () => {
  const [page, materialsRoute] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/materials/route.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /setTrialDone\(\(value\) => value \+ 1\)/);
  assert.match(page, /trialActive && trialDone >= 3/);
  assert.match(page, /openRegistrationAuth/);
  assert.match(page, /搜索 2023\.06/);
  assert.match(page, /aria-label="考试级别与口语练习"/);
  assert.match(page, /<strong>四级<\/strong><small>CET-4<\/small>/);
  assert.match(page, /注册免费账号后即可下载/);
  assert.match(page, /studyStorageKey\(storageScope, "activity"\)/);
  assert.match(page, /全部可翻页查看/);
  assert.match(page, /material-pagination/);
  assert.doesNotMatch(page, /limit: "60"|已展示前 \{libraryItems\.length\} 份/);
  assert.match(materialsRoute, /group === "reading"/);
  assert.match(materialsRoute, /hasMore/);
  assert.match(materialsRoute, /totalPages/);
  assert.match(materialsRoute, /requestedPage/);
});

test("past-paper downloads require only a free registered account", async () => {
  const [page, downloadRoute, materialStream, terms] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/materials/[id]/download/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../lib/stream-material.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/terms/page.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(page, /免费查看这一套 →/);
  assert.match(page, /原卷与已收录听力按套整理，注册免费账号后可下载/);
  assert.match(page, /className="mobile-member-cta"/);
  assert.doesNotMatch(page, /免费预览 →|先看看是否适合你/);
  assert.match(page, /materialDownloadUrl/);
  assert.match(page, /locked-file/);
  assert.match(page, /免费注册后下载 →/);
  assert.match(page, /免费注册后播放 →/);
  assert.match(page, /免费注册并下载/);
  assert.doesNotMatch(page, /requestMaterialMembership|memberMaterialUrl|开通会员下载/);
  assert.match(page, /查看 \/ 下载 →/);
  assert.doesNotMatch(page, /href=\{file\.localUrl\}|src=\{file\.localUrl\}/);
  assert.match(downloadRoute, /await requireMaterialSession\(request, id\)/);
  assert.match(downloadRoute, /"material-download"/);
  assert.match(downloadRoute, /enforceRateLimit\(request, `\$\{rateKey\}:\$\{userId\}`/);
  assert.match(materialStream, /cache-control", audio \? "private[^\n]+: "private/);
  assert.match(terms, /核心学习功能免费开放/);
});

test("full practice mode keeps six sections, annual heatmap and audited materials", async () => {
  const [page, practice, audit] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/practice-content.ts", import.meta.url), "utf8"),
    readFile(new URL("../public/data/material-audit.json", import.meta.url), "utf8"),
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
  const audited = JSON.parse(audit);
  const { items, totalSizeGB } = JSON.parse(await readFile(new URL("../public/data/materials.json", import.meta.url), "utf8"));
  assert.equal(audited.total, items.length);
  assert.equal(audited.sizeGB, totalSizeGB);
  assert.equal(audited.missing.length, 0);
  assert.equal(audited.sizeMismatches.length, 0);
  assert.equal(audited.complete, true);
});

test("vocabulary sessions finish cleanly and use the complete authorized bank", async () => {
  const [page, vocabularyRoute, favoritesRoute, wrongbookRoute, schema, migration, favoriteMigration, audit] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/vocabulary/daily/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/favorites/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/wrongbook/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0009_rainy_ben_grimm.sql", import.meta.url), "utf8"),
    readFile(new URL("../drizzle/0010_abnormal_colleen_wing.sql", import.meta.url), "utf8"),
    readFile(new URL("../public/data/vocabulary-audit.json", import.meta.url), "utf8"),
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
  assert.match(page, /if \(!questionBankRequired\) return/);
  assert.match(page, /\/practice-data\/snapshots\//);
  assert.match(page, /-summary\.json/);
  assert.match(page, /nudgeHorizontal/);
  assert.match(page, /左右滑动查看全年 365 天/);
  assert.match(page, /preload="none"/);
  assert.match(page, /loading="lazy" decoding="async"/);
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
  const [page, schema, registerRoute, loginRoute, wechatRoute, setupRoute, callbackRoute, wechatAuth, wechatMigration, usernameMigration, password, auth, platformSource, unifiedAccountDoc, passwordModule, platformModule] = await Promise.all([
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
    readFile(new URL("../docs/yuzero-unified-account.md", import.meta.url), "utf8"),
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
  assert.match(page, /CETTONG_PRODUCT\.resourceCommand/);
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
  for (const userFacingSource of [page, callbackRoute, unifiedAccountDoc]) {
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
  assert.match(page, /source-quick-access/);
  assert.match(page, /className="source-quick-access" href="\/materials"[^>]*title="查看历年真题资料"/);
  assert.match(page, /<span>原创题<\/span>/);
  assert.doesNotMatch(page, /已审核|审核题|审核通过/);
  assert.match(page, /playAiListening/);
  assert.doesNotMatch(page, /高拟真人英语语音|AI 合成语音|完成后可展开原文核对/);
  assert.match(page, /每日原创听力/);
  assert.match(page, /查看真题听力/);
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
  assert.match(page, /href="\/materials"[\s\S]*真题资料[\s\S]*href="\/practice"[\s\S]*每日刷题/);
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

test("past papers are grouped by year, month and set with companion files", async () => {
  const [page, catalogScript, cet4Text, cet6Text, materialText, coverageText] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../scripts/build-practice-source-catalog.mjs", import.meta.url), "utf8"),
    readFile(new URL("../public/exam-paper-bundles/cet-4.json", import.meta.url), "utf8"),
    readFile(new URL("../public/exam-paper-bundles/cet-6.json", import.meta.url), "utf8"),
    readFile(new URL("../public/data/materials.json", import.meta.url), "utf8"),
    readFile(new URL("../public/data/resource-coverage-audit.json", import.meta.url), "utf8"),
  ]);
  for (const label of ["历年真题套装", "真题文件", "真题原卷", "配套听力", "site-copyright-note"]) assert.match(page, new RegExp(label));
  assert.doesNotMatch(page, /lazynote\.cn|\/terms#copyright/i);
  assert.doesNotMatch(page, /内容来源已获传播授权|模拟、押题、专项/);
  const { items } = JSON.parse(materialText);
  const { isExamArchiveFile } = await import("../lib/exam-material-policy.mjs");
  const published = new Set(items.map((item) => item.id));
  assert.ok(items.length < 2339);
  assert.ok(items.every((item) => item.category === "真题" && isExamArchiveFile(item.relativePath)));
  assert.match(page, /materials-hero/);
  assert.match(page, /latest-paper-card/);
  assert.match(page, /<h1 id="materials-hero-title">历年真题<\/h1>/);
  assert.doesNotMatch(page, /paper-library-intro/);
  assert.match(page, /只列有真题的年份/);
  assert.match(page, /只列当前年份有试卷的场次/);
  assert.match(page, /含合订资料/);
  assert.match(page, /真题只查阅，不混入刷题/);
  assert.match(page, /paperBundles[\s\S]*paperMonth === "all" \|\| bundle\.month === paperMonth/);
  assert.doesNotMatch(page, /Array\.from\(\{ length: 37 \}/);
  assert.match(catalogScript, /parseNearest\(parseYear, filename, relativePath\)/);
  for (const text of [cet4Text, cet6Text]) {
    const catalog = JSON.parse(text);
    assert.ok(catalog.summary.bundleCount > 100);
    assert.ok(catalog.summary.availableYears.length > 30);
    assert.ok(Buffer.byteLength(text, "utf8") < 240_000);
    assert.ok(catalog.bundles.some((bundle) => bundle.label === "合订资料"));
    assert.ok(catalog.bundles.some((bundle) => bundle.year === 2025 && bundle.month === 12 && bundle.setNumber === 1 && bundle.completeness === 2));
    assert.equal(catalog.bundles.every((bundle) => {
      const audioIds = new Set([...bundle.audioFiles, ...bundle.sharedAudioFiles].map((file) => file.id));
      return bundle.fileCount === bundle.questionFiles.length + audioIds.size + bundle.answerFiles.length + bundle.supplementalAnswerFiles.length;
    }), true);
    assert.equal(catalog.bundles.every((bundle) => ["independent", "shared", "session", "missing"].includes(bundle.listeningStatus)), true);
    assert.equal(catalog.bundles.some((bundle) => bundle.listeningStatus === "unconfirmed"), false);
    assert.equal(catalog.bundles.filter((bundle) => bundle.listeningStatus === "session").every((bundle) => bundle.sharedAudioFiles.length > 0), true);
    assert.ok(catalog.bundles.every((bundle) => !bundle.answerFiles.length && !bundle.supplementalAnswerFiles.length));
    const protectedFiles = catalog.bundles.flatMap((bundle) => [...bundle.questionFiles, ...bundle.audioFiles, ...bundle.answerFiles, ...bundle.supplementalAnswerFiles, ...bundle.sharedAudioFiles]);
    assert.ok(protectedFiles.every((file) => published.has(file.materialId)));
  }
  const cet4 = JSON.parse(cet4Text);
  const cet6 = JSON.parse(cet6Text);
  for (const catalog of [cet4, cet6]) {
    const june2026Sets = catalog.bundles.filter((bundle) => bundle.year === 2026 && bundle.month === 6 && [1, 2, 3].includes(bundle.setNumber));
    assert.deepEqual(june2026Sets.map((bundle) => bundle.setNumber), [1, 2, 3]);
    assert.equal(june2026Sets.every((bundle) => bundle.questionFiles.some((file) => file.combined && /3套全/.test(file.title))), true);
  }
  const cet4December2017Sets = cet4.bundles.filter((bundle) => bundle.year === 2017 && bundle.month === 12 && [1, 2, 3].includes(bundle.setNumber));
  assert.equal(cet4December2017Sets.every((bundle) => bundle.questionFiles.length > 0), true);
  const cet4June2024Set3 = cet4.bundles.find((bundle) => bundle.year === 2024 && bundle.month === 6 && bundle.setNumber === 3);
  assert.equal(cet4June2024Set3.listeningStatus, "shared");
  assert.equal(cet4June2024Set3.listeningLabel, "共用第1/2套");
  const cet6June2025Set3 = cet6.bundles.find((bundle) => bundle.year === 2025 && bundle.month === 6 && bundle.setNumber === 3);
  assert.equal(cet6June2025Set3.listeningStatus, "shared");
  assert.equal(cet6June2025Set3.listeningLabel, "共用第2套");
  const cet6June2026Set2 = cet6.bundles.find((bundle) => bundle.year === 2026 && bundle.month === 6 && bundle.setNumber === 2);
  assert.equal(cet6June2026Set2.listeningStatus, "missing");
  assert.equal(cet6June2026Set2.sharedAudioFiles.length, 0);
  const cet6June2026Set3 = cet6.bundles.find((bundle) => bundle.year === 2026 && bundle.month === 6 && bundle.setNumber === 3);
  assert.equal(cet6June2026Set3.listeningStatus, "shared");
  assert.deepEqual(cet6June2026Set3.sharedFromSets, [1]);
  assert.deepEqual(cet6June2026Set3.sharedAudioFiles.map((file) => file.sourceSetNumber), [1]);
  const cet4December2016Sets = cet4.bundles.filter((bundle) => bundle.year === 2016 && bundle.month === 12 && [1, 2, 3].includes(bundle.setNumber));
  assert.equal(cet4December2016Sets.every((bundle) => bundle.listeningStatus === "independent"), true);
  const cet4December2012Sets = cet4.bundles.filter((bundle) => bundle.year === 2012 && bundle.month === 12 && [1, 2, 3].includes(bundle.setNumber));
  assert.equal(cet4December2012Sets.every((bundle) => bundle.listeningStatus === "session" && bundle.sharedAudioFiles.length > 0), true);
  assert.equal(cet6.bundles.some((bundle) => bundle.year === 1990 && bundle.month === 6), false);
  const coverage = JSON.parse(coverageText);
  assert.equal(coverage.discovered, items.length);
  assert.deepEqual(Object.keys(coverage.byFormat).sort(), ["MP3", "PDF"]);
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
  assert.match(page, /window\.setInterval\(refreshCounts, 60_000\)/);
  assert.match(page, /Number\.isSafeInteger\(activeLearners\)/);
  assert.match(counts, /activeLearners: stale \? null : snapshot\.activeLearners/);
  assert.match(counts, /COUNT\(\*\) FROM active_learners WHERE last_seen_at >= \?/);
  assert.match(page, /10 \* 60_000/);
  assert.match(route, /ACTIVE_WINDOW_MINUTES \* 60_000/);
  assert.match(route, /HttpOnly/);
  assert.doesNotMatch(route, /cf-connecting-ip|email|displayName/);
  assert.match(schema, /active_learners/);
  assert.match(migration, /CREATE INDEX `active_learners_seen_idx`/);
  assert.match(styles, /activeLearnerPulse/);
});

test("archived exam explanations have unique, valid paths and existing paper links", async () => {
  const index = JSON.parse(await readFile(new URL("../lib/content/exam-explanations.json", import.meta.url), "utf8"));
  const baseline = [4, 6].flatMap((level) => [1, 2, 3].map((set) => "cet-" + level + "-2026-6-" + set));
  for (const id of baseline) assert.ok(index[id]);
  const all = Object.entries(index);
  const catalogPaths = [4, 6].map((level) => new URL(`../public/exam-paper-bundles/cet-${level}.json`, import.meta.url));
  const catalog = await Promise.all(catalogPaths.map(async (path) => JSON.parse(await readFile(path, "utf8"))));
  for (const { bundles } of catalog) {
    for (const { id } of bundles) assert.ok(index[id], `Missing learning guide for ${id}`);
  }
  const knownPaths = new Set(Object.values(index));
  assert.equal(knownPaths.size, all.length);
  for (const [id, href] of all) {
    assert.match(id, /^cet-[46]-\d{4}-\d{1,2}-(?:[1-6]|collection)(?:-v[1-6])?$/);
    assert.equal(href, "/exam-explanations/" + id + ".html");
    const html = await readFile(new URL("../public" + href, import.meta.url), "utf8");
    assert.match(html, /DeepSeek AI 生成/);
    assert.doesNotMatch(html, /file:\/\/|\.wrangler\/|<script(?:\s|>)/i);
    for (const [, linked] of html.matchAll(/href="(\/exam-explanations\/[^"]+)"/g)) assert.ok(knownPaths.has(linked));
    const answers = new Map([...html.matchAll(/<li data-question="(\d+)"><span>\d+<\/span> <b>([A-PY]|NG)<\/b>/g)].map((match) => [match[1], match[2]]));
    if (html.includes("按录音时间讲解")) {
      assert.equal(answers.size, 0);
      assert.match(html, /客观题答案待核对/);
    }
    for (const [, number, answer] of html.matchAll(/<li value="(\d+)"><b>([A-PY]|NG)<\/b>/g)) {
      if (answers.size) assert.equal(answers.get(number), answer, id + " " + number);
    }
  }
});
