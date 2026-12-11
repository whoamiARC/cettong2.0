
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const compile = async (path, modules = {}) => {
  const { outputText } = ts.transpileModule(await read(path), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function("exports", "require", outputText)(exports, (id) => modules[id] ?? require(id));
  return exports;
};

test("WeChat retries return the same valid code and never invalidate a later request", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(await read("drizzle/0016_rapid_malice.sql"));
  const calls = [];
  const db = {
    prepare(sql) {
      return { bind(...args) { return { sql, args }; } };
    },
    async batch(statements) {
      calls.push(statements.length);
      sqlite.exec("BEGIN");
      try {
        const results = statements.map(({ sql, args }) => {
          const prepared = sqlite.prepare(sql);
          return /^(SELECT)/.test(sql.trim()) ? { results: prepared.all(...args) } : prepared.run(...args);
        });
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const secret = "local-wechat-callback-test";
  const auth = await compile("lib/wechat-auth.ts", {
    "./runtime": { runtimeEnv: () => ({ DB: db }), requiredSecret: () => secret },
  });
  const platform = await compile("lib/platform-account.ts");
  const callback = await compile("app/api/wechat/callback/route.ts", {
    "@/lib/wechat-auth": auth,
    "@/lib/platform-account": platform,
  });

  async function send(msgId, content) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = "test";
    const signature = createHash("sha1").update([secret, timestamp, nonce].sort().join("")).digest("hex");
    const url = "https://example.test/api/wechat/callback?" + new URLSearchParams({ timestamp, nonce, signature });
    const body = "<xml><FromUserName>test-user</FromUserName><ToUserName>test-app</ToUserName><MsgType>text</MsgType>"
      + "<MsgId>" + msgId + "</MsgId><Content><![CDATA[" + content + "]]></Content></xml>";
    const response = await callback.POST(new Request(url, { method: "POST", body }));
    assert.equal(response.status, 200);
    return response.text();
  }
  const code = (text) => text.match(/】(\d{6})/)?.[1];
  const first = code(await send("111", "验证码"));
  assert.match(first, /^\d{6}$/);
  assert.equal(code(await send("111", "验证码")), first);
  assert.deepEqual(calls, [4, 4]);

  const recovery = code(await send("112", "找回密码"));
  assert.match(recovery, /^\d{6}$/);
  assert.equal(code(await send("112", "找回密码")), recovery);

  const key = JSON.stringify([auth.hashWechatOpenId("test-user"), "login", "message:113"]);
  const collision = String(100000 + Number.parseInt(createHmac("sha256", secret)
    .update("wechat-otp:0:" + key).digest("hex").slice(0, 13), 16) % 900000);
  const collisionHash = createHmac("sha256", secret).update(collision).digest("hex");
  sqlite.prepare("INSERT OR IGNORE INTO wechat_auth_codes VALUES ('collision', 'other-user', ?, 'login', 0, 0, 0)").run(collisionHash);

  const newest = code(await send("113", "验证码"));
  assert.match(newest, /^\d{6}$/);
  assert.notEqual(newest, first);
  assert.notEqual(newest, collision);
  assert.equal(code(await send("113", "验证码")), newest);
  assert.equal(await send("111", "验证码"), "success");
  assert.equal(code(await send("112", "找回密码")), recovery);

  const active = sqlite.prepare("SELECT purpose, count(*) AS count FROM wechat_auth_codes WHERE consumed_at IS NULL GROUP BY purpose").all();
  assert.deepEqual(active.map(({ purpose, count }) => [purpose, count]), [["login", 1], ["recovery", 1]]);
  assert.equal(sqlite.prepare("SELECT count(*) AS count FROM wechat_auth_codes WHERE id != 'collision'").get().count, 3);
  sqlite.close();
});
