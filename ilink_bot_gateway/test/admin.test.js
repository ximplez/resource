import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { isOwner, adminHost } from "../src/access.js";
import { Account } from "../src/account.js";
import worker from "../src/index.js";

const env = {
  VAULT_KEY: btoa("a".repeat(32)),
  ADMIN_EMAIL: "owner@example.org",
  ACCESS_AUD: "admin",
  ILINK_USER_ID: "owner",
  ILINK_BOT_TOKEN: "initial-secret",
  ILINK_CONTEXT_TOKEN: "initial-context",
};

function account() {
  const values = new Map();
  const kv = {
    get: (k) => values.get(k),
    put: (k, v) => values.set(k, v),
    delete: (k) => values.delete(k),
  };
  return new Account(kv, env);
}

test("Access 校验签名、邮箱、签发者、受众和过期时间", async () => {
  const keys = await generateKeyPair("RS256");
  const claims = {
    iss: "https://ximplez.cloudflareaccess.com",
    email: env.ADMIN_EMAIL,
    aud: "admin",
    sub: "user",
    exp: Math.floor(Date.now() / 1000) + 100,
  };
  async function check(overrides, key = keys.publicKey) {
    const token = await new SignJWT({ ...claims, ...overrides })
      .setProtectedHeader({ alg: "RS256" })
      .sign(keys.privateKey);
    const request = new Request("https://" + adminHost, { headers: { "cf-access-jwt-assertion": token } });
    return isOwner(request, env, key);
  }
  assert.ok(await check({}));
  for (const overrides of [
    { iss: "other" },
    { aud: "other" },
    { exp: 1 },
    { email: "other@example.org" },
  ]) {
    assert.equal(await check(overrides), false);
  }
  assert.equal(await check({}, (await generateKeyPair("RS256")).publicKey), false);
});

test("公开入口不暴露管理路径，网关密钥和身份头不能替代 Access", async () => {
  for (const path of [
    "/",
    "/api/status",
    "/api/start",
    "/api/poll",
    "/api/test",
    "/api/refresh",
    "/api/cancel",
  ]) {
    const options = {
      method: path === "/" || path === "/api/status" ? "GET" : "POST",
      headers: { Authorization: "Bearer gateway", "Cf-Access-Authenticated-User-Email": env.ADMIN_EMAIL },
    };
    assert.equal((await worker.fetch(new Request("https://public.test" + path, options), env)).status, 404);
    assert.equal(
      (await worker.fetch(new Request("https://" + adminHost + path, options), env)).status,
      403,
    );
  }
});

test("扫码确认只暂存，读取本人新消息后才启用新凭证", async (t) => {
  const session = account();
  const replies = [
    {
      qrcode: "private-scan",
      qrcode_img_content: "https://liteapp.weixin.qq.com/q/test?qrcode=EXAMPLE&bot_type=3",
    },
    { status: "need_verifycode" },
    {
      status: "confirmed",
      ilink_user_id: "owner",
      bot_token: "new-secret",
      baseurl: "https://ilinkai.weixin.qq.com",
    },
    {
      msgs: [{ from_user_id: "other", context_token: "ignored", create_time_ms: Date.now() }],
      get_updates_buf: "cursor",
    },
    () => ({
      msgs: [{ from_user_id: "owner", context_token: "new-context", create_time_ms: Date.now() + 1 }],
    }),
    { ret: 0 },
  ];
  const upstream = t.mock.method(globalThis, "fetch", async () => {
    const reply = replies.shift();
    return Response.json(typeof reply === "function" ? reply() : reply);
  });
  const { id, image, link } = await session.manage("start");
  assert.equal(link, "https://liteapp.weixin.qq.com/q/test?qrcode=EXAMPLE&bot_type=3");
  assert.match(image, /^data:image\/gif;base64,/);
  assert.deepEqual(await session.manage("poll", { id: "other" }), { state: "expired" });
  assert.deepEqual(await session.manage("poll", { id }), { state: "pin" });
  assert.deepEqual(await session.manage("poll", { id, pin: "1234" }), { state: "pending" });
  assert.equal(upstream.mock.calls[2].arguments[0].searchParams.get("verify_code"), "1234");
  assert.deepEqual(await session.manage("refresh"), { state: "no_update" });
  assert.equal((await session.active()).token, env.ILINK_BOT_TOKEN);
  assert.deepEqual(await session.manage("refresh"), { state: "updated" });
  assert.equal(JSON.parse(upstream.mock.calls[4].arguments[1].body).get_updates_buf, "cursor");
  assert.equal(session.status().pending, false);
  assert.equal((await session.manage("test")).state, "accepted");
  const opts = upstream.mock.calls[5].arguments[1];
  assert.equal(opts.headers.Authorization, "Bearer new-secret");
  assert.equal(JSON.parse(opts.body).msg.context_token, "new-context");
  assert.equal(session.status().lastSend.status, "accepted");
  assert.doesNotMatch(JSON.stringify(session.status()), /new-secret|new-context|cursor|private-scan/);
  const restored = new Account(session.kv, env);
  assert.equal((await restored.active()).context, "new-context");
  await assert.rejects(new Account(session.kv, { ...env, VAULT_KEY: btoa("b".repeat(32)) }).active());
});

test("错号、过期和不可信跳转不会改变原有发送凭证", async (t) => {
  const session = account();
  let reply;
  t.mock.method(globalThis, "fetch", async () => Response.json(reply));
  for (const state of ["confirmed", "expired", "scaned_but_redirect"]) {
    reply = { qrcode: "qr", qrcode_img_content: "https://liteapp.weixin.qq.com.example.org/q/test" };
    const { id, link } = await session.manage("start");
    assert.equal(link, undefined);
    reply = { status: state, ilink_user_id: "other", bot_token: "x", redirect_host: "example.org" };
    if (state === "scaned_but_redirect") await assert.rejects(session.manage("poll", { id }));
    else
      assert.equal(
        (await session.manage("poll", { id })).state,
        state === "confirmed" ? "wrong_user" : "expired",
      );
    assert.equal(session.status().pending, false);
    assert.equal((await session.active()).token, env.ILINK_BOT_TOKEN);
  }
});
