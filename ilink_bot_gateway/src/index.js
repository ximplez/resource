import { timingSafeEqual } from "node:crypto";
import { sendText } from "./ilink.js";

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
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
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
    return typeof text === "string" ? sendText(env, text) : text;
  },
};
