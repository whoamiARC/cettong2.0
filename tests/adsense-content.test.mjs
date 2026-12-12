import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("adsense-content-test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);

async function render(path) {
  const response = await worker.fetch(
    new Request(new URL(path, "http://localhost"), { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  assert.equal(response.status, 200, path);
  return response.text();
}

test("public learning guides return substantive examples in the initial HTML", async () => {
  const checks = [
    ["/learn", ["四六级备考指南", "试卷与分值", "报道总分 710", "考试规则", "先做判断", "还有 4 周", "reusable umbrellas"]],
    ["/learn/reading", ["reusable umbrellas", "参考答案：B", "进入原创阅读练习"]],
    ["/learn/listening", ["college library opened", "reservations moved to website", "进入原创听力练习"]],
    ["/learn/vocabulary", ["maintains a record", "retain more information", "sustain attention"]],
  ];
  for (const [path, snippets] of checks) {
    const html = await render(path);
    for (const snippet of snippets) assert.ok(html.includes(snippet), `${path}: missing ${snippet}`);
    assert.match(html, /<main\b/);
    assert.match(html, /rel="canonical"/);
  }
});

test("guide includes in-page drills, review aids and a complete exam checklist", async () => {
  const html = await render("/learn");
  for (const snippet of ["今天练什么", "训练题型", "随堂小测", "阅读 40 分钟", "出门前核对",
    "长句怎么拆", "自练话题", "听力满分 249", "合计满分 212", "考试规则"]) {
    assert.ok(html.includes(snippet), snippet);
  }
  for (const id of ["quiz", "plan", "methods", "examples", "paper", "rules"]) {
    assert.ok(html.includes('href="#guide-' + id + '"') && html.includes('id="guide-' + id + '"'), id);
  }
});

test("homepage and study tools visibly link to the guides", async () => {
  const checks = [
    ["/", "/learn/reading"],
    ["/practice", "阅读原创例题与解析"],
    ["/vocabulary", "看词义辨析与复习方法"],
  ];
  for (const [path, snippet] of checks) {
    const html = await render(path);
    assert.ok(html.includes(snippet), `${path}: missing ${snippet}`);
  }
});

test("sitemap includes every public learning guide and excludes the retired archive", async () => {
  const sitemap = await readFile(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  assert.ok(!sitemap.includes("/materials"));
  for (const path of ["/learn", "/learn/reading", "/learn/listening", "/learn/vocabulary"]) {
    assert.ok(sitemap.includes(`<loc>https://www.cettong.com${path}</loc>`), path);
  }
});
