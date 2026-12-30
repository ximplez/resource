import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

import { Account } from "../src/account.js";

const env = {
  CHANNEL: { getByName: () => new Account({get() {}, put() {}}, env) },
  API_AUTH_TOKEN: "gateway",
  ILINK_BOT_TOKEN: "bot-secret",
  ILINK_CONTEXT_TOKEN: "session",
  ILINK_USER_ID: "owner",
};

function send(body, headers = {}, config = env) {
  return worker.fetch(new Request("https://gateway.test/send", {
    method: "POST",
    headers: { Authorization: "Bearer gateway", "Content-Type": "application/json", ...headers },
    body,
  }), config);
}

test("健康检查与拒绝请求均不触发微信发送", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch", () => { throw Error("不应调用"); });
  assert.equal((await worker.fetch(new Request("https://gateway.test/health"), {})).status, 200);
  const body = JSON.stringify({ text: "hello" });
  for (const [data, headers, code] of [
    [body, { Authorization: "Bearer invalid" }, 401],
    [body, { "Content-Type": "text/plain" }, 415],
    ["{", {}, 400],
    ['{"text":" "}', {}, 400],
    ['{"text":"hi","to_user_id":"other"}', {}, 400],
    [JSON.stringify({ text: "读".repeat(683) }), {}, 413],
    [" ".repeat(8192) + body, {}, 413],
  ]) assert.equal((await send(data, headers)).status, code);
  assert.equal((await send(body, {}, { ...env, ILINK_CONTEXT_TOKEN: "" })).status, 503);
  assert.equal(upstream.mock.callCount(), 0);
});

test("固定本人、上下文和上游，每次仅提交一条原始文本", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json({ message_id: "123" }));
  const text = "确认\nhttps://weread.qq.com/web/confirm?uid=EXAMPLE";
  const res = await send(JSON.stringify({ text }));
  assert.deepEqual(await res.json(), { status: "accepted" });
  assert.equal(upstream.mock.callCount(), 1);
  const [url, opts] = upstream.mock.calls[0].arguments;
  assert.equal(url, "https://ilinkai.weixin.qq.com/ilink/bot/sendmessage");
  assert.equal(opts.redirect, "manual");
  assert.equal(new Headers(opts.headers).get("authorization"), "Bearer bot-secret");
  const { msg } = JSON.parse(opts.body);
  assert.equal(msg.to_user_id, "owner");
  assert.equal(msg.context_token, "session");
  assert.deepEqual(msg.item_list, [{ type: 1, text_item: { text } }]);
});

test("区分受理、拒绝和未知结果，既不重发也不回显上游敏感信息", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch");
  const cases = [
    [{ ret: 0 }, 200, "accepted"],
    [{ ret: -2, errmsg: "sensitive" }, 502, "rejected"],
    [{ ret: 0, errcode: -14, message_id: "123" }, 502, "rejected"],
    [{}, 200, "accepted"],
    [new Response('{"message_id":18446744073709551615}'), 200, "accepted"],
    [{ message_id: 0 }, 502, "unknown"],
    [{ message_id: 42, errcode: -2 }, 502, "rejected"],
    [{ errmsg: "sensitive" }, 502, "unknown"],
    [new Response("{}", { status: 202 }), 502, "unknown"],
    [new Response(""), 502, "unknown"],
    [[], 502, "unknown"],
    [{ message_id: true }, 502, "unknown"],
    [null, 502, "unknown"],
    [new Response("sensitive", { status: 503 }), 502, "unknown"],
    [new DOMException("sensitive", "TimeoutError"), 504, "unknown"],
  ];
  for (const [reply, http, status] of cases) {
    upstream.mock.mockImplementation(async () => {
      if (reply instanceof Error) throw reply;
      return reply instanceof Response ? reply : Response.json(reply);
    });
    const res = await send('{"text":"sensitive"}');
    assert.equal(res.status, http);
    const data = await res.json();
    assert.equal(data.status, status);
    assert.doesNotMatch(JSON.stringify(data), /sensitive/);
    if (status === "rejected") assert.equal(data.upstreamCode, reply.errcode ?? reply.ret);
  }
  assert.equal(upstream.mock.callCount(), cases.length);
});
