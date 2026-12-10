import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = await readFile(new URL("../app/study-home.tsx", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const componentExports = {};
const communitySource = await readFile(new URL("../app/community-actions.tsx", import.meta.url), "utf8");
const communityExports = {};
runInNewContext(ts.transpileModule(communitySource, { compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
  exports: communityExports,
  React,
  require: (name) => {
    if (name === "./exam-pack-card") return { ExamPackCard: () => null };
    assert.equal(name, "./use-homepage-stats");
    return { useSupportExposure: () => null };
  },
});
const dependencies = {
  "@/lib/date": await import("../lib/date.ts"),
  "./community-actions": communityExports,
  "./registered-learners": { default: () => React.createElement("p", { className: "registered-learners" }, "已有同学加入 CET通") },
  "./message-wall": { default: () => null },
};
runInNewContext(compiled, { exports: componentExports, React, require: (name) => {
  assert.ok(Object.hasOwn(dependencies, name), name);
  return dependencies[name];
} });
const fixture = {
  exam: "CET-6", ready: true, date: "2026-09-07", questions: 0, words: 0,
  targets: { questions: 30, words: 20 }, activity: {}, dueQuestions: 0, dueWords: 0,
  onPlan() {}, onRegister() {}, onOpenAppreciation() {},
};
const renderHome = (props = {}) => renderToStaticMarkup(React.createElement(componentExports.default, { ...fixture, ...props }));

test("homepage appreciation card and learner count appear before practice", () => {
  for (const name of [undefined, "测试同学"]) {
    const html = renderHome({ name, ready: true });
    assert.ok(html.indexOf('class="community-shortcuts"') < html.indexOf('class="study-focus-grid"'));
    assert.ok(html.indexOf('id="wechat-appreciation"') < html.indexOf('class="registered-learners"'));
    assert.match(html, /<strong>微信赞赏码<\/strong>/);
    assert.match(html, /随心赞赏 · 核心学习功能免费/);
    assert.doesNotMatch(html, /限时打赏|打赏后解锁|付费进群|爱发电|致谢墙/);
    assert.match(html, /开始 3 题试练/);
  }
});

test("both appreciation buttons open the same dialog", () => {
  let opened = 0;
  const tree = communityExports.CommunityShortcuts({ onOpenAppreciation: () => { opened += 1; } });
  const buttons = [];
  function walk(element) {
    if (!React.isValidElement(element)) return;
    if (element.type === "button") buttons.push(element);
    React.Children.forEach(element.props.children, walk);
  }
  walk(tree);
  assert.equal(buttons.length, 2);
  for (const button of buttons) {
    assert.equal(button.props["aria-controls"], "wechat-appreciation-dialog");
    button.props.onClick();
  }
  assert.equal(opened, 2);
});

test("copy group provides accurate success and manual fallback instructions", async () => {
  const page = await readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  const tree = ts.createSourceFile("page.tsx", page, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let copyFunction;
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "copyQQGroup") copyFunction = node.getText(tree);
    ts.forEachChild(node, visit);
  }
  visit(tree); assert.ok(copyFunction);
  for (const available of [true, false]) {
    const messages = [], clipboard = [];
    const copy = runInNewContext(`${copyFunction}; copyQQGroup`, {
      navigator: available ? { clipboard: { async writeText(text) { clipboard.push(text); } } } : {},
      toast: (message) => messages.push(message),
    });
    await copy();
    assert.equal(messages.length, 1);
    if (available) { assert.deepEqual(clipboard, ["730715477"]); assert.match(messages[0], /已复制.*QQ.*申请加入/); }
    else { assert.equal(clipboard.length, 0); assert.match(messages[0], /长按或手动复制群号 730715477/); }
  }
});

test("mobile appreciation card keeps its code button visible", async () => {
  const css = await readFile(new URL("../app/premium.css", import.meta.url), "utf8");
  const communityCss = css.split("/* Homepage appreciation")[1]?.split(".study-community {")[0];
  assert.ok(communityCss);
  assert.match(communityCss, /@media\(max-width:720px\)/);
  assert.match(communityCss, /\.home-appreciation-code \{ width:clamp\(/);
  assert.match(communityCss, /:focus-visible/);
});

test("numbered subject entrances keep the exam and preserve the three-question trial", () => {
  const html = renderHome();
  assert.match(html, /href="\/practice\?exam=CET-6&amp;session=trial&amp;section=reading"/);
  const subjects = html.match(/<nav class="study-subjects"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(subjects);
  assert.equal((subjects.match(/<a /g) ?? []).length, 6);
  for (const section of ["listening", "cloze", "matching", "reading", "translation", "writing"]) {
    assert.ok(subjects.includes(`href="/practice?exam=CET-6&amp;section=${section}"`));
  }
  assert.match(html, /原创题，提交即看解析/);
  assert.doesNotMatch(html, /AI\s*原创/);
});

test("daily dial uses the capped mean, without hiding actual over-target totals", () => {
  const html = renderHome({ questions: 8, words: 25, activity: { "2026-09-07": 33 }, dueQuestions: 2, dueWords: 3 });
  assert.match(html, /平均完成度 63%/);
  assert.match(html, /stroke-dasharray="63 100"/);
  assert.match(html, /<b>25<\/b> \/ 20 词/);
  assert.match(html, /<progress value="20" max="20"/);
  assert.match(html, /<small>5 项<\/small>/);
  assert.match(html, /href="\/practice\?exam=CET-6"/);
  assert.equal((html.match(/<li>/g) ?? []).length, 7);
  assert.match(renderHome({ questions: 90, words: 60 }), /平均完成度 100%/);
});

test("loading dial and recent activity never expose stale progress", () => {
  const html = renderHome({ ready: false, questions: 8, words: 25, activity: { "2026-09-07": 33 }, dueQuestions: 2, dueWords: 3 });
  assert.match(html, /今日完成度正在加载/);
  assert.match(html, /stroke-dasharray="0 100"/);
  assert.doesNotMatch(html, /平均完成度|<b>25<\/b>|<small>5 项<\/small>|>✓</);
  assert.equal((html.match(/<li>/g) ?? []).length, 7);
});

test("homepage presence shows real totals including zero and labels the server window", () => {
  const presence = (props) => renderHome(props).match(/<div class="study-presence"[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.match(presence({ activeLearners: 12, activeWindowMinutes: 15 }), /当前活跃 <b>12<\/b> 人/);
  assert.match(presence({ activeLearners: 12, activeWindowMinutes: 15 }), /最近 15 分钟活跃访客/);
  assert.match(presence({ activeLearners: 0 }), /当前活跃 <b>0<\/b> 人/);
  assert.match(presence({ activeLearners: null }), /<b>—<\/b>/);
  assert.match(presence({ activeLearners: null }), /等待统计/);
  assert.match(presence({ activeLearners: 3, activeWindowMinutes: 5 }), /最近 5 分钟活跃访客/);
  assert.match(presence({ activeLearners: 3 }), /按浏览器访客去重/);
});

test("practice labels are simplified only at display boundaries and still disclose provenance", async () => {
  const [page, layout, practice, terms] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/practice/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/terms/page.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(page, /原创题 · 依照考试题型编写，非官方真题/);
  assert.match(page, /item\.targetType === "material" \? item\.subtitle : displayPracticeText\(item\.subtitle\)/);
  assert.match(page, /原创练习由 AI 生成并用于学习辅助/);
  assert.match(terms, /AI原创题目和分析仅用于学习辅助/);
  assert.doesNotMatch(layout + practice, /AI\s*原创/);
});
