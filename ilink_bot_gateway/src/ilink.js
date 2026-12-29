// 固定为本人绑定返回的 API 主机，调用方不能控制目标地址。
const endpoint = "https://ilinkai.weixin.qq.com/ilink/bot/sendmessage";

function unknown(status = 502) {
  return Response.json({ status: "unknown", code: "delivery_unknown" }, { status });
}

export async function sendText(env, text) {
  const msg = {
    from_user_id: "",
    to_user_id: env.ILINK_USER_ID,
    client_id: crypto.randomUUID(),
    message_type: 2,
    message_state: 2,
    context_token: env.ILINK_CONTEXT_TOKEN,
    item_list: [{ type: 1, text_item: { text } }],
  };
  const signal = AbortSignal.timeout(4000);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      signal,
      headers: {
        "Content-Type": "application/json",
        AuthorizationType: "ilink_bot_token",
        Authorization: "Bearer " + env.ILINK_BOT_TOKEN,
        "X-WECHAT-UIN": btoa(String(crypto.getRandomValues(new Uint32Array(1))[0])),
        "iLink-App-Id": "bot",
        "iLink-App-ClientVersion": "196608",
      },
      body: JSON.stringify({
        msg,
        base_info: { channel_version: "3.0.0/ilink-gateway", bot_agent: "ILinkGateway/0.1" },
      }),
    });
    if (!response.ok) return unknown();
    const data = await response.json();
    const codes = [data?.ret, data?.errcode].filter((v) => v !== undefined);
    const failure = codes.find((v) => Number.isInteger(v) && v !== 0);
    if (failure !== undefined) {
      return Response.json({
        status: "rejected", code: "upstream_rejected", upstreamCode: failure,
      }, { status: 502 });
    }
    if (codes.some((v) => v !== 0)) return unknown();
    if (!codes.length && !(typeof data?.message_id === "string" && data.message_id.trim())) return unknown();
    return Response.json({ status: "accepted" });
  } catch (error) {
    // 已提交的请求可能实际送达，不自动重发，不暴露上游错误正文。
    return unknown(signal.aborted || error.name === "TimeoutError" ? 504 : 502);
  }
}
