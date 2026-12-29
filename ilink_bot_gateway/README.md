# ADR 001 · 独立微信通知通道

2026-12-29 · 独立微信文本通道。仅供已绑定的本人使用。

## 决策

在 resource 仓库新增独立的 `ilink-bot-gateway` Worker。第一版只向已绑定的本人微信发送纯文本。首个调用方是 Auto-wxread，目标是让用户在微信里直接点开当前登录确认页。保留飞书的完整通知流程，微信不可用时仍能从飞书扫码。

```text
Auto-wxread 取得二维码并在本地解码
  ├─ 原有飞书卡片及图片 ──► feishu-bot-gateway /send_card ──► 飞书
  └─ 首个有效确认链接 ────► ilink-bot-gateway /send ─────────► 本人微信
```

| 方案 | 收益 | 代价与取舍 |
| --- | --- | --- |
| 在飞书网关加路由 | 少部署一个服务 | 独立凭证、发布和回滚都要在同一 Worker 内协调。飞书的卡片更新、图片与模板逻辑无法复用于微信文本 |
| wxread 直连腾讯 | 单个调用方实现最短 | Actions 持有机器人凭证，后续其他项目需要各自维护协议和绑定信息 |
| 独立微信 Worker（采用） | 机器人凭证集中保管，调用方无需了解腾讯协议，两个通道可独立停用 | 增加一次 HTTP 调用和一个部署单元，需要验证 Cloudflare 到 iLink 的实际可达性 |

现有 [飞书路由](../feishu_bot_gateway/src/index.js) 和 [onepanel 的服务绑定](../onepanel_worker/wrangler.toml) 保持不变。暂不引入统一网关、共享消息模型、数据库或定时保活。

## wxread 负责发送时机

以 [Auto-wxread 025ae6c](https://github.com/ximplez/Auto-wxread/blob/025ae6c/main.go#L278-L300) 为基线。调用方在独立仓库发布，不依赖 resource 子模块指针。

1. 在 `renderLogin` 里只构造一次 `wxReadStateWithQRCode`。飞书继续消费原状态。微信仅读取已由 [loginConfirmURL](https://github.com/ximplez/Auto-wxread/blob/025ae6c/login_qr.go) 校验的 `LoginConfirmURL`，不解析卡片按钮，不发送图片查看页。Cookie 有效、二维码无法解码、非登录事件均不发微信。首次解码失败不占用发送机会。
2. 每次 Actions 运行最多发起一次微信推送。首次取得有效链接时，在当前 runner 的临时目录以 `GITHUB_RUN_ID` 和 `GITHUB_RUN_ATTEMPT` 命名，独占创建空标记文件。已有标记则跳过，其他文件错误只告警并跳过微信。这样覆盖 [现有命令重试](https://github.com/ximplez/Auto-wxread/blob/025ae6c/.github/workflows/running.yml#L34-L49) 和二维码刷新。手动重新运行可再发一次。本地运行仅需登录流程内的标记。该约定适用于当前单 job、同一 runner 的重试。
3. 从登录上下文启动一次可取消的微信请求，与飞书独立执行，总超时 5 秒。登录流程退出时取消并收回发送任务。微信失败不改变登录结果，也不触发命令重试。飞书关闭或失败时，微信仍可单独工作。
4. 微信文本包含原始 HTTPS 确认链接和过期提示。二维码刷新后飞书更新原卡片，微信旧链接可能失效，提示用户改用飞书最新二维码。首版以避免重复打扰为优先，接受首条微信请求失败或链接过期后本次没有第二条微信提示的代价。

## Worker 接口

- `GET /health` 只返回服务名和存活状态，不调用腾讯，不代表微信可以送达。
- `POST /send` 仅接受 HTTPS、独立的 `Authorization: Bearer <API_AUTH_TOKEN>` 和 JSON 文本。只允许 `text` 一个非空字符串字段。请求体上限 8 KiB，文本上限 2 KiB（UTF-8），作为本服务自己的限制。拒绝指定收件人、上游地址或令牌。调用方负责拼接文案，Worker 不识别阅读业务。

```json
{"text":"微信读书需要确认登录，链接过期请使用飞书最新二维码。\nhttps://weread.qq.com/web/confirm?uid=EXAMPLE"}
```

同一次请求只向绑定时确定的腾讯 HTTPS 地址发送一次 `POST /ilink/bot/sendmessage`。按[腾讯协议](https://github.com/Tencent/openclaw-weixin/blob/ffc7ae1686e84da944579af37f4fbef522183688/docs/protocol_zh_CN.md#L409-L449)构造文本消息，使用新生成的 client_id，并带上已保存的 context_token。拒绝上游重定向。Worker 上游超时为 4 秒，短于调用方预算。

| HTTP | 返回示例 | 调用方处理 |
| --- | --- | --- |
| 200 | `{"status":"accepted"}` | 上游返回成功码或有效消息 ID 且无失败码，仅表示接口受理 |
| 400 / 401 / 413 / 415 | `{"status":"rejected","code":"invalid_request"}` | 分别修正参数、鉴权、大小、类型，未向腾讯提交 |
| 503 | `{"status":"unavailable","code":"not_configured"}` | 缺少必要绑定配置，检查配置 |
| 502 | `{"status":"rejected","code":"upstream_rejected","upstreamCode":-2}` | 腾讯明确返回非零 ret 或 errcode。记录错误码，不据此推定令牌过期 |
| 502 / 504 | `{"status":"unknown","code":"delivery_unknown"}` | 响应无明确结果、连接中断或超时，可能已经送达，不自动重发 |

失败码优先于成功信号。仅 HTTP 200、无结果字段的空对象不能证明受理。实测曾收到未带 ret 和 errcode 的响应且手机实际收到消息，故需检查可选的 message_id。任何响应都不能替代手机收件确认。调用端记录结果时应分开记录飞书和微信，不把尝试发送写成已送达。

## 凭证与恢复

- 通过本机工具完成本人扫码绑定，用户先向机器人发一条消息取得上下文。只允许向绑定本人发送。将绑定返回的地址限定到腾讯官方服务域名，当前固定使用本人绑定返回的 ilinkai.weixin.qq.com，其他主机须先核实并调整 src/ilink.js。将 `ILINK_BOT_TOKEN`、`ILINK_USER_ID`、`ILINK_CONTEXT_TOKEN` 和独立 `API_AUTH_TOKEN` 放入 Worker Secrets，不复用飞书令牌。
- Actions 新增独立的 `ILINK_GATEWAY_URL` 变量与 `ILINK_GATEWAY_TOKEN` Secret。工作流仅在地址已配置时注入密钥，删除地址即可停用。程序收到不完整的配置时告警并跳过。无需更改 `NOTIFICATION_CONFIG_JSON`。微信调用日志只记录阶段、状态和错误码，不记录登录链接、消息体、凭证或上游原始报错。
- 腾讯未承诺固定的主动推送窗口。首次绑定后未交互时实测被拒，交互后成功打开确认页。不能据此推断长期可用。遇到持续拒收时，用户向机器人发消息，由本机工具取回本人最新上下文并更新 Secret，必要时重新绑定。首版不会自动读取用户消息或续期。
- 若实际需求是隔几天仍可随时索取最新链接，再单独评估用户发送「登录」后按需回复。届时需处理入站游标、本人校验、活动登录会话的更新与失效，避免把过期链接发给用户。一次 24 小时复测无法替代这些设计。

## 部署、验收与回滚

1. 在本目录运行 `npm ci`、`npm test` 和 `npm run check`。测试使用模拟上游，预检不发布。
2. 首次部署时使用 `npm run deploy -- --secrets-file <受保护的本地 JSON 文件>`。文件只包含上面四个同名字符串键，保存在仓库外，限制为本人可读，使用后删除。后续保留已有密钥的部署可直接使用 `npm run deploy`。更新单项凭证可通过 `npx wrangler secret put ILINK_CONTEXT_TOKEN` 交互输入，注意该操作发布新版本。
3. 验证健康检查、未授权请求返回 401，鉴权正确的空文本返回 400。向本人发送一条测试文字并核对收件。确认 wxread 的 release 已更新后再启用调用方配置。
4. 回滚时先移除调用方地址，必要时回退 Worker 版本。无需迁移飞书数据。更新或撤销凭证时单独核对绑定及授权状态。
