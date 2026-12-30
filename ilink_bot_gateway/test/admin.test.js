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

const hour = 3_600_000;
const start = Date.UTC(2026, 11, 30, 6, 52, 37);
const inbound = (at) => ({
  from_user_id: "owner",
  message_type: 1,
  create_time_ms: at,
  context_token: "ctx-" + at,
});

function clockAndUpstream(t) {
  let now = start;
  t.mock.method(Date, "now", () => now);
  const sent = [];
  const replies = [{ msgs: [inbound(start)], get_updates_buf: "cursor" }];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.endsWith("/getupdates")) {
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      return Response.json(reply ?? { ret: 0, msgs: [] });
    }
    assert.ok(url.endsWith("/sendmessage"));
    sent.push(body.msg);
    return Response.json(sent.length === 2 ? { ret: -2 } : { ret: 0 });
  });
  return {
    sent,
    replies,
    at: (h) => {
      now = start + h * hour;
    },
  };
}

test("按本人消息的绝对时间提醒四次，重复触发、对象重建、发送拒收均不补发", async (t) => {
  const { sent, at } = clockAndUpstream(t);
  const session = account();
  await session.tick();
  assert.equal(session.status().nextReminder, start + 20 * hour);
  at(19.99);
  await session.tick();
  assert.equal(sent.length, 0);
  for (const h of [20, 21, 22, 23]) {
    at(h);
    await Promise.all([session.tick(), session.tick()]);
    await new Account(session.kv, env).tick();
    assert.equal(sent.length, h - 19);
    assert.equal(sent.at(-1).context_token, "ctx-" + start);
    assert.match(sent.at(-1).item_list[0].text_item.text, new RegExp(24 - h + " 小时"));
  }
  at(24);
  await session.tick();
  assert.equal(session.status().nextReminder, null);
  assert.equal(sent.length, 4);
});

test("到点先同步，忽略群聊、他人、机器人和旧消息，回复后自动重新计时", async (t) => {
  const { sent, at, replies } = clockAndUpstream(t);
  const session = account();
  await session.tick();
  at(20);
  const other = inbound(start + 19 * hour);
  replies.push({
    msgs: [
      { ...other, from_user_id: "other" },
      { ...other, group_id: "g" },
      { ...other, message_type: 2 },
      inbound(start - hour),
    ],
  });
  await session.tick();
  assert.equal(sent.length, 1);
  at(21);
  const replyAt = start + 20.5 * hour;
  replies.push({ msgs: [inbound(replyAt), inbound(start + 20 * hour)] });
  await session.tick();
  assert.equal(session.status().nextReminder, replyAt + 20 * hour);
  assert.equal(sent.length, 1);
  at(40.5);
  await session.tick();
  assert.equal(sent.at(-1).context_token, "ctx-" + replyAt);
  assert.equal(sent.length, 2);
});

test("同步失败不发，跨过多个时段不追发，满 24 小时后仅等待新消息", async (t) => {
  const { sent, at, replies } = clockAndUpstream(t);
  const session = account();
  await session.manage("refresh");
  at(20);
  replies.push({ ret: -2 }, new Error("offline"));
  await assert.rejects(session.tick());
  await assert.rejects(session.tick());
  at(22.25);
  await session.tick();
  assert.equal(sent.length, 1);
  at(24);
  await session.tick();
  assert.equal(sent.length, 1);
  at(25);
  replies.push({ msgs: [inbound(start + 25 * hour)] });
  await session.tick();
  assert.equal(session.status().nextReminder, start + 45 * hour);
});

test("自动同步不切换待生效的绑定，不打断扫码，也不把主动推送当作用户回复", async (t) => {
  const { at, replies, sent } = clockAndUpstream(t);
  const session = account();
  session.kv.put("pending", { encrypted: true });
  session.kv.put("challenge", { encrypted: true });
  await session.tick();
  at(10);
  await session.deliver("ordinary notification");
  assert.equal(session.status().nextReminder, start + 20 * hour);
  assert.equal(session.status().pending, true);
  assert.ok(session.kv.get("challenge"));
  at(20);
  replies.push({ msgs: [{ ...inbound(start + 19 * hour), context_token: undefined }] });
  await session.tick();
  assert.equal(session.status().nextReminder, start + 39 * hour);
  assert.equal(sent.length, 1);
  assert.equal((await session.active()).context, "ctx-" + start);
});
