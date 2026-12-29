import qrCode from "qrcode-generator";
import { apiPost, apiRoot, applicationHeaders, sendText } from "./ilink.js";

const encoder = new TextEncoder();
const qrLifetime = 5 * 60_000;

function trustedHost(base) {
  const origin = new URL(base);
  if (
    origin.protocol !== "https:" ||
    !origin.hostname.endsWith(".weixin.qq.com") ||
    origin.port ||
    origin.username ||
    origin.password
  )
    throw Error("invalid host");
  return origin.origin;
}

// 只在 Worker 内解密。每次写入使用独立随机数，存储槽名同时参与认证。
async function vault(key, slot, value, decrypt = false) {
  const secret = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const iv = decrypt ? value.iv : crypto.getRandomValues(new Uint8Array(12));
  const algorithm = { name: "AES-GCM", iv, additionalData: encoder.encode(slot) };
  if (decrypt) {
    const bytes = await crypto.subtle.decrypt(algorithm, secret, value.data);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  const data = await crypto.subtle.encrypt(algorithm, secret, encoder.encode(JSON.stringify(value)));
  return { iv, data };
}

export class Account {
  constructor(kv, env) {
    this.kv = kv;
    this.env = env;
  }

  async active() {
    const saved = this.kv.get("active");
    if (saved) return vault(this.env.VAULT_KEY, "active", saved, true);
    return { base: apiRoot, token: this.env.ILINK_BOT_TOKEN, context: this.env.ILINK_CONTEXT_TOKEN };
  }

  status() {
    return {
      source: this.kv.get("inbound") ? "updated" : "initial",
      pending: !!this.kv.get("pending"),
      lastInbound: this.kv.get("inbound") ?? null,
      lastSend: this.kv.get("delivery") ?? null,
    };
  }

  async deliver(text) {
    const account = await this.active();
    const response = await sendText(account, this.env.ILINK_USER_ID, text);
    const result = await response.json();
    this.kv.put("delivery", { at: Date.now(), ...result });
    return Response.json(result, { status: response.status });
  }

  // 仅串行化管理操作。长轮询期间普通推送仍可使用现有凭证。
  async manage(action, body) {
    if (this.busy) return { state: "busy" };
    this.busy = true;
    try {
      switch (action) {
        case "start":
          return await this.start();
        case "poll":
          return await this.poll(body);
        case "refresh":
          return await this.refresh();
        case "cancel":
          this.kv.delete("challenge");
          this.kv.delete("pending");
          return { state: "cancelled" };
        case "test": {
          const response = await this.deliver("iLink 微信通知测试。收到即可，无需回复。");
          return { state: (await response.json()).status };
        }
        default:
          return { state: "invalid" };
      }
    } finally {
      this.busy = false;
    }
  }

  async start() {
    if (this.kv.get("pending")) return { state: "pending" };
    const account = await this.active();
    const result = await apiPost(apiRoot, "get_bot_qrcode?bot_type=3", {
      local_token_list: [account.token],
    });
    if (!result.qrcode || !result.qrcode_img_content) return { state: "failed" };
    const qr = qrCode(0, "M");
    qr.addData(result.qrcode_img_content);
    qr.make();
    const challenge = {
      id: crypto.randomUUID(),
      code: result.qrcode,
      base: apiRoot,
      expires: Date.now() + qrLifetime,
    };
    this.kv.put("challenge", await vault(this.env.VAULT_KEY, "challenge", challenge));
    const link = URL.canParse(result.qrcode_img_content) ? new URL(result.qrcode_img_content) : null;
    const allowed =
      link?.origin === "https://liteapp.weixin.qq.com" &&
      link.protocol === "https:" &&
      !link.username &&
      !link.password &&
      link.pathname.startsWith("/q/");
    return {
      state: "wait",
      id: challenge.id,
      image: qr.createDataURL(6),
      link: allowed ? result.qrcode_img_content : undefined,
    };
  }

  async poll({ id, pin }) {
    const saved = this.kv.get("challenge");
    if (!saved) return { state: "expired" };
    const current = await vault(this.env.VAULT_KEY, "challenge", saved, true);
    if (id !== current.id) return { state: "expired" };
    if (current.expires <= Date.now()) {
      this.kv.delete("challenge");
      return { state: "expired" };
    }
    const url = new URL("/ilink/bot/get_qrcode_status", current.base);
    url.searchParams.set("qrcode", current.code);
    if (pin) {
      if (typeof pin !== "string" || !/^\d{1,12}$/.test(pin)) return { state: "pin" };
      url.searchParams.set("verify_code", pin);
    }
    const signal = AbortSignal.timeout(35_000);
    let data;
    try {
      const response = await fetch(url, { headers: applicationHeaders, redirect: "manual", signal });
      if (!response.ok) return { state: "failed" };
      data = await response.json();
    } catch {
      return { state: signal.aborted ? "wait" : "failed" };
    }
    if (data.status?.includes("need_verifycode")) return { state: "pin" };
    if (data.status === "scaned_but_redirect") {
      current.base = trustedHost("https://" + data.redirect_host);
      this.kv.put("challenge", await vault(this.env.VAULT_KEY, "challenge", current));
      return { state: "wait" };
    }
    if (data.status === "scaned" || data.status === "wait") return { state: data.status };
    this.kv.delete("challenge");
    if (data.status === "binded_redirect") return { state: "already_bound" };
    if (["expired", "verify_code_blocked"].includes(data.status)) return { state: "expired" };
    if (data.status !== "confirmed" || !data.bot_token) return { state: "failed" };
    if (data.ilink_user_id !== this.env.ILINK_USER_ID) return { state: "wrong_user" };
    const pending = { token: data.bot_token, base: trustedHost(data.baseurl), since: Date.now() };
    this.kv.put("pending", await vault(this.env.VAULT_KEY, "pending", pending));
    return { state: "pending" };
  }

  async refresh() {
    const pending = this.kv.get("pending");
    const account = pending
      ? await vault(this.env.VAULT_KEY, "pending", pending, true)
      : await this.active();
    const data = await apiPost(
      account.base,
      "getupdates",
      { get_updates_buf: account.cursor || "" },
      account.token,
    );
    if (data.ret || data.errcode) return { state: "rejected" };
    const since = pending ? account.since : this.kv.get("inbound") || 0;
    const latest = (data.msgs ?? [])
      .filter(
        (m) =>
          m.from_user_id === this.env.ILINK_USER_ID &&
          !m.group_id &&
          m.context_token &&
          Number.isSafeInteger(m.create_time_ms) &&
          m.create_time_ms > since,
      )
      .sort((a, b) => b.create_time_ms - a.create_time_ms)[0];
    if (data.get_updates_buf) account.cursor = data.get_updates_buf;
    if (latest) account.context = latest.context_token;
    const slot = pending && !latest ? "pending" : "active";
    this.kv.put(slot, await vault(this.env.VAULT_KEY, slot, account));
    if (!latest) return { state: "no_update" };
    this.kv.put("inbound", latest.create_time_ms);
    this.kv.delete("pending");
    this.kv.delete("challenge");
    return { state: "updated" };
  }
}
