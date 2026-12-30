import { page } from "./page.js";
import { timingSafeEqual } from "node:crypto";
import { adminHost, isOwner } from "./access.js";

const encoder = new TextEncoder();

function reject(status, code) {
  return Response.json({ status: "rejected", code }, { status });
}

function authorized(request, token) {
  const expected = encoder.encode("Bearer " + token);
  const actual = encoder.encode(request.headers.get("Authorization") || "");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readText(request) {
  const bytes = new Uint8Array(8192);
  let offset = 0;
  for await (const chunk of request.body) {
    if (offset + chunk.length > bytes.length) return reject(413, "body_too_large");
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
  if (typeof body?.text !== "string" || !body.text.trim() || Object.keys(body).length !== 1) {
    return reject(400, "invalid_request");
  }
  if (encoder.encode(body.text).length > 2048) return reject(413, "text_too_large");
  return body.text;
}

export default {
  async scheduled(_event, env) {
    try {
      const result = await env.CHANNEL.getByName("owner").tick();
      if (result) console.log("iLink reminder", result);
    } catch {
      // 定时任务不记录上游响应、消息正文或凭证。
      throw Error("iLink reminder sync failed");
    }
  },

  async fetch(request, env) {
    const { hostname, pathname: path } = new URL(request.url);
    if (hostname === adminHost) {
      if (!(await isOwner(request, env))) return reject(403, "forbidden");
      return admin(request, env, path);
    }
    if (request.method === "GET" && path === "/health") {
      return Response.json({ service: "ilink-bot-gateway", status: "ok" });
    }
    if (request.method !== "POST" || path !== "/send") return reject(404, "not_found");
    if (!env.API_AUTH_TOKEN || !env.ILINK_BOT_TOKEN || !env.ILINK_USER_ID || !env.ILINK_CONTEXT_TOKEN) {
      return Response.json({ status: "unavailable", code: "not_configured" }, { status: 503 });
    }
    if (!authorized(request, env.API_AUTH_TOKEN)) return reject(401, "unauthorized");
    const [type] = (request.headers.get("Content-Type") || "").split(";");
    if (type.trim().toLowerCase() !== "application/json") return reject(415, "unsupported_media_type");
    const text = await readText(request).catch(() => reject(400, "invalid_request"));
    if (typeof text !== "string") return text;
    try {
      return await env.CHANNEL.getByName("owner").deliver(text);
    } catch {
      return Response.json({ status: "unknown", code: "delivery_unknown" }, { status: 502 });
    }
  },
};

async function admin(request, env, path) {
  const channel = env.CHANNEL.getByName("owner");
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
  if (request.method === "GET" && path === "/") {
    const nonce = crypto.randomUUID();
    headers["Content-Type"] = "text/html; charset=utf-8";
    headers["Content-Security-Policy"] =
      "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; style-src 'nonce-" +
      nonce +
      "'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
    return new Response(page(nonce), { headers });
  }
  try {
    if (request.method === "GET" && path === "/api/status") {
      return Response.json(await channel.status(), { headers });
    }
    const match = /^\/api\/(start|poll|refresh|test|cancel)$/.exec(path);
    if (!match || request.method !== "POST") return reject(404, "not_found");
    if (
      request.headers.get("Origin") !== "https://" + adminHost ||
      request.headers.get("Content-Type") !== "application/json" ||
      request.headers.get("X-ILink-Admin") !== "1"
    )
      return reject(403, "forbidden");
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== "object") return reject(400, "invalid_request");
    const result = await channel.manage(match[1], { id: input.id, pin: input.pin });
    return Response.json(result, { headers });
  } catch {
    return Response.json({ state: "failed" }, { status: 502, headers });
  }
}
