export const apiRoot = "https://ilinkai.weixin.qq.com";
export const applicationHeaders = {
  "iLink-App-Id": "bot",
  "iLink-App-ClientVersion": "196608",
};

export async function apiPost(base, path, body, token, signal = AbortSignal.timeout(35_000)) {
  const headers = {
    ...applicationHeaders,
    "Content-Type": "application/json",
    AuthorizationType: "ilink_bot_token",
    "X-WECHAT-UIN": btoa(String(crypto.getRandomValues(new Uint32Array(1))[0])),
  };
  if (token) {
    headers.Authorization = "Bearer " + token;
    body.base_info = { channel_version: "3.0.0/ilink-gateway", bot_agent: "ILinkGateway/0.1" };
  }
  const response = await fetch(base + "/ilink/bot/" + path, {
    method: "POST",
    redirect: "manual",
    signal,
    headers,
    body: JSON.stringify(body),
  });
  if (!response.ok || (path === "sendmessage" && response.status !== 200)) throw Error("upstream unavailable");
  return response.json();
}

function unknown(status = 502) {
  return Response.json({ status: "unknown", code: "delivery_unknown" }, { status });
}

export async function sendText(account, user, text) {
  const msg = {
    from_user_id: "",
    to_user_id: user,
    client_id: crypto.randomUUID(),
    message_type: 2,
    message_state: 2,
    context_token: account.context,
    item_list: [{ type: 1, text_item: { text } }],
  };
  const signal = AbortSignal.timeout(4000);
  try {
    const data = await apiPost(account.base, "sendmessage", { msg }, account.token, signal);
    const codes = [data?.ret, data?.errcode].filter((v) => v !== undefined);
    const failure = codes.find((v) => Number.isInteger(v) && v !== 0);
    if (failure !== undefined) {
      return Response.json(
        {
          status: "rejected",
          code: "upstream_rejected",
          upstreamCode: failure,
        },
        { status: 502 },
      );
    }
    if (codes.some((v) => v !== 0)) return unknown();
    // 腾讯 SDK 允许空 JSON 对象。数字 ID 可能超过安全整数范围，只判断存在，不保存或转发。
    const emptyAck = data && typeof data === "object" && !Array.isArray(data) && Object.keys(data).length === 0;
    const id = data?.message_id;
    const hasId = (typeof id === "string" && id.trim()) || (Number.isInteger(id) && id > 0);
    if (!codes.length && !emptyAck && !hasId) return unknown();
    return Response.json({ status: "accepted" });
  } catch (error) {
    // 已提交的请求可能实际送达，不自动重发，不暴露上游错误正文。
    return unknown(signal.aborted || error.name === "TimeoutError" ? 504 : 502);
  }
}
