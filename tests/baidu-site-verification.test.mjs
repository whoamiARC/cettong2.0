import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BAIDU_VERIFICATION_CONTENT,
  BAIDU_VERIFICATION_PATH,
  baiduSiteVerificationResponse,
} from "../lib/baidu-site-verification.ts";

const url = `https://www.cettong.com${BAIDU_VERIFICATION_PATH}`;

test("Baidu ownership proof returns the exact 32-byte file without a redirect", async () => {
  const response = baiduSiteVerificationResponse(new Request(url));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("location"), null);
  assert.equal(response.headers.get("content-type"), "text/html; charset=utf-8");
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.length, 32);
  assert.equal(bytes.toString(), "bf80b841f4a56023e23a24fa3df6479a");
  assert.equal(bytes.toString(), BAIDU_VERIFICATION_CONTENT);
});

test("HEAD serves headers without a body", async () => {
  const response = baiduSiteVerificationResponse(new Request(url, { method: "HEAD" }));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "");
});

test("query strings do not break verification", async () => {
  assert.equal(await baiduSiteVerificationResponse(new Request(`${url}?check=1`)).text(), BAIDU_VERIFICATION_CONTENT);
});

test("unrelated URLs still reach the existing app", () => {
  for (const path of ["/", "/practice", "/ads.txt", "/baidu_verify_codeva-other.html", `${BAIDU_VERIFICATION_PATH}/`]) {
    assert.equal(baiduSiteVerificationResponse(new Request(`https://www.cettong.com${path}`)), null);
  }
});

test("unsupported methods cannot mutate anything", () => {
  for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
    const response = baiduSiteVerificationResponse(new Request(url, { method }));
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD");
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});
