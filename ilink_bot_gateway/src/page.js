export function page(nonce) {
  return /* HTML */ `<!doctype html>
    <html lang="zh-CN">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>微信通知管理 · iLink</title>
        <style nonce="${nonce}">
          * {
            box-sizing: border-box;
          }
          body {
            margin: 0;
            background: #f1f5f3;
            color: #142f2b;
            font:
              15px/1.6 system-ui,
              "Microsoft YaHei",
              sans-serif;
          }
          main {
            width: min(780px, 92vw);
            margin: auto;
            padding: 4vh 0 32px;
          }
          header,
          footer,
          .row,
          nav {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 14px;
          }
          header {
            margin-bottom: 26px;
          }
          strong {
            font-size: 21px;
            letter-spacing: -0.5px;
          }
          a {
            color: inherit;
          }
          small,
          footer,
          p {
            color: #536d67;
            font-size: 14px;
          }
          p {
            margin: 4px 0 0;
          }
          section {
            background: white;
            border: 1px solid #dce6e2;
            border-radius: 20px;
            overflow: hidden;
          }
          .hero {
            background: #093e38;
            color: #fff;
            padding: 32px;
            display: flex;
            align-items: center;
            gap: 22px;
          }
          .hero p {
            color: #c1ddd6;
          }
          .hero svg {
            width: 86px;
            flex: none;
          }
          h1,
          h2 {
            margin: 0;
            line-height: 1.4;
          }
          h1 {
            font-size: 27px;
            font-weight: 650;
          }
          h2 {
            font-size: 17px;
          }
          dl {
            padding: 0 30px;
            margin: 0;
          }
          dl div {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            padding: 18px 0;
            border-bottom: 1px solid #e1ebe7;
          }
          dt {
            color: #536d67;
          }
          dd {
            margin: 0;
            text-align: right;
            font-weight: 600;
          }
          .row {
            padding: 22px 30px;
          }
          nav {
            justify-content: flex-start;
            flex-wrap: wrap;
          }
          button,
          input {
            font: inherit;
            min-height: 44px;
            border-radius: 10px;
            border: 1px solid #c9d9d3;
            background: #fff;
            color: #136556;
            padding: 9px 17px;
            font-weight: 600;
          }
          button {
            cursor: pointer;
          }
          button:hover {
            background: #e4f6ef;
          }
          button:disabled {
            opacity: 0.55;
            cursor: wait;
          }
          .primary {
            background: #00695a;
            color: white;
            border-color: #00695a;
          }
          .primary:hover {
            background: #075346;
          }
          button:focus-visible,
          input:focus-visible {
            outline: 3px solid #dea744;
            outline-offset: 2px;
          }
          #msg {
            padding: 13px 30px;
            margin: 0;
            background: #e0f3ec;
            color: #165a4c;
          }
          #msg.error {
            background: #ffede4;
            color: #903010;
          }
          aside {
            margin-top: 18px;
            border: 1px solid #dce6e2;
            border-radius: 16px;
            background: white;
          }
          aside button {
            flex: none;
          }
          footer {
            margin-top: 20px;
            font-size: 13px;
          }
          dialog {
            width: min(416px, 94vw);
            border: 0;
            border-radius: 18px;
            color: inherit;
            padding: 26px;
          }
          dialog::backdrop {
            background: #051f1c99;
          }
          dialog img {
            display: block;
            max-width: 100%;
            width: 270px;
            margin: 8px auto;
          }
          dialog img[hidden] {
            display: none;
          }
          dialog nav {
            margin-top: 20px;
            justify-content: flex-end;
          }
          input {
            margin-top: 12px;
            width: 100%;
            font-size: 18px;
          }
          @media (max-width: 560px) {
            .row {
              flex-direction: column;
              align-items: stretch;
              padding: 20px;
            }
            dl {
              padding: 0 18px;
            }
            dl div {
              font-size: 14px;
            }
            .hero {
              padding: 22px 18px;
              gap: 12px;
            }
            .hero svg {
              width: 58px;
            }
            h1 {
              font-size: 22px;
            }
            #msg {
              padding: 13px 18px;
            }
            nav {
              gap: 8px;
            }
            nav button {
              flex: 1;
              padding-inline: 8px;
            }
            header {
              margin-bottom: 16px;
            }
            footer {
              font-size: 12px;
            }
          }
          #links:not([hidden]) {
            display: flex;
            gap: 10px;
            align-items: center;
          }
          #links > * {
            flex: 1;
            white-space: nowrap;
            padding: 10px 6px;
            text-align: center;
            font-size: 14px;
          }
          #open {
            border-radius: 10px;
            text-decoration: none;
            color: white;
            font-weight: 600;
          }
          #copied {
            font-size: 13px;
          }
        </style>
      </head>
      <body>
        <main>
          <header><strong>iLink</strong><small>个人微信通知管理</small></header>
          <section>
            <div class="hero">
              <svg viewBox="0 0 100 96" aria-hidden="true">
                <path fill="#74edb2" d="M22 68Q3 57 4 38C6-2 81-4 81 38Q78 72 38 71L17 81Z" />
                <circle cx="29" cy="33" r="5" fill="#093e38" />
                <circle cx="53" cy="33" r="5" fill="#093e38" />
                <path
                  fill="#fff"
                  stroke="#093e38"
                  stroke-width="4"
                  d="M83 81L87 92L68 86C24 92 22 36 66 36Q96 37 97 61Q96 75 83 81Z"
                />
                <path fill="none" d="M55 61l8 8 15-16" stroke="#00695a" stroke-width="5" />
              </svg>
              <div>
                <h1>微信通知</h1>
                <p id="summary">正在读取绑定信息…</p>
              </div>
            </div>
            <dl>
              <div>
                <dt>绑定状态</dt>
                <dd id="source">—</dd>
              </div>
              <div>
                <dt>最近读取的本人消息</dt>
                <dd id="inbound">—</dd>
              </div>
              <div>
                <dt>最近同步</dt>
                <dd id="sync">—</dd>
              </div>
              <div>
                <dt>下次保活提醒</dt>
                <dd id="reminder">—</dd>
              </div>
              <div>
                <dt>最近推送</dt>
                <dd id="delivery">—</dd>
              </div>
            </dl>
            <div class="row">
              <nav>
                <button id="refresh" class="primary">刷新会话</button><button id="test">发送测试</button>
              </nav>
              <button id="reload">更新状态</button>
            </div>
            <p id="msg" role="status">本人消息自动同步。发信后第 20 至 23 小时每小时提醒一次，回复后重新计时。</p>
          </section>
          <aside>
            <div class="row">
              <div>
                <h2 id="bindTitle">重新绑定微信</h2>
                <p id="bindNote">更换机器人或原绑定失效时使用。</p>
              </div>
              <button id="bind">绑定微信</button>
            </div>
          </aside>
          <footer>Cloudflare Access 保护中<a href="/cdn-cgi/access/logout">退出登录</a></footer>
        </main>
        <dialog id="dialog" aria-labelledby="title">
          <h2 id="title"></h2>
          <p id="note" role="status"></p>
          <img id="qr" alt="微信绑定二维码" hidden />
          <div id="links" hidden>
            <a id="open" class="primary" target="_blank" rel="noopener noreferrer">打开绑定链接</a>
            <button id="copy">复制链接</button>
          </div>
          <p id="copied" role="status"></p>
          <input
            hidden
            type="password"
            id="pin"
            aria-label="微信绑定 PIN"
            autocomplete="off"
            placeholder="输入微信显示的 PIN"
            inputmode="numeric"
            maxlength="12"
          />
          <nav><button id="close">关闭</button><button class="primary" id="confirm">继续</button></nav>
        </dialog>
        <script nonce="${nonce}">
          const $ = (id) => document.getElementById(id),
            dialog = $("dialog");
          const labels = { accepted: "网关已受理", rejected: "被拒绝", unknown: "结果未知" };
          const hints = {
            updated: "已读取本人消息并更新会话。",
            no_update: "没有更新的消息，请核对最近一次本人消息的时间。",
            accepted: "网关已受理，请在微信确认是否收到。",
            rejected: "微信拒绝了请求。请先刷新会话，仍失败时再重新绑定。",
            unknown: "无法确认投递结果，请先在微信查看。",
            cancelled: "已取消待生效的绑定。",
            busy: "有操作正在进行，请稍后再试。",
            pending: "微信已确认。请给新机器人发一条消息，再点「刷新会话」完成切换。",
            expired: "绑定入口已过期，请重新获取。",
            already_bound: "该机器人已绑定，请尝试刷新会话。",
            wrong_user: "扫码账号与绑定人不符，未切换。",
            failed: "请求失败，请稍后再试。",
          };
          let pending = false,
            seq = 0,
            finishPin;
          function time(t) {
            return new Date(t).toLocaleString("zh-CN", { hour12: false });
          }
          function hint(s, error = false) {
            $("msg").textContent = s;
            $("msg").className = error ? "error" : "";
          }
          async function api(action, body) {
            const options = { redirect: "error", cache: "no-store" };
            if (body)
              Object.assign(options, {
                method: "POST",
                headers: { "Content-Type": "application/json", "X-ILink-Admin": "1" },
                body: JSON.stringify(body),
              });
            const res = await fetch("/api/" + action, options);
            if (!res.ok) throw Error("请求失败，请更新状态或重新登录。");
            return res.json();
          }
          async function status() {
            const s = await api("status");
            pending = s.pending;
            $("source").textContent = pending
              ? "待接收本人消息"
              : s.source === "initial"
                ? "已配置初始凭证"
                : "已更新会话";
            $("summary").textContent = pending
              ? hints.pending
              : "仅向本人发送。绑定状态不代表消息一定送达。";
            $("inbound").textContent = s.lastInbound ? time(s.lastInbound) : "暂无记录";
            $("sync").textContent = s.lastSync ? time(s.lastSync) : "等待同步";
            $("reminder").textContent = s.nextReminder
              ? time(s.nextReminder) + (s.nextReminder <= Date.now() ? " · 待核对" : "")
              : "等待本人新消息";
            const last = s.lastSend;
            $("delivery").textContent = last ? labels[last.status] + " · " + time(last.at) : "暂无记录";
            $("bindTitle").textContent = pending ? "新绑定待生效" : "重新绑定微信";
            $("bindNote").textContent = pending
              ? "新会话生效前继续使用原凭证。"
              : "更换机器人或原绑定失效时使用。";
            $("bind").textContent = pending ? "取消新绑定" : "绑定微信";
          }
          function failure() {
            hint("操作结果未确认，请更新状态。若登录已过期，请重新加载页面。", true);
          }
          async function run(action) {
            const buttons = document.querySelectorAll("main button");
            buttons.forEach((b) => (b.disabled = true));
            try {
              if (action === "status") {
                await status();
                hint(pending ? hints.pending : "状态已更新。");
                return;
              }
              hint(action === "refresh" ? "正在等待本人消息，最长约 35 秒…" : "正在处理…");
              const result = await api(action, {});
              hint(
                hints[result.state] || hints.failed,
                !["updated", "accepted", "cancelled"].includes(result.state),
              );
              await status();
            } catch {
              failure();
            } finally {
              buttons.forEach((b) => (b.disabled = false));
            }
          }
          function ask(title, note, label, cb) {
            $("title").textContent = title;
            $("note").textContent = note;
            $("confirm").textContent = label;
            $("confirm").onclick = cb;
            dialog.showModal();
          }
          function clearCode() {
            $("links").hidden = true;
            $("open").removeAttribute("href");
            $("copied").textContent = "";
            $("qr").hidden = true;
            $("qr").removeAttribute("src");
          }
          $("copy").onclick = async () => {
            const current = seq;
            try {
              await navigator.clipboard.writeText($("open").href);
              if (current === seq) $("copied").textContent = "已复制，请仅在本人微信中打开。";
            } catch {
              if (current === seq) $("copied").textContent = "请长按「打开绑定链接」并复制。";
            }
          };
          function finish() {
            finishPin?.("");
            finishPin = null;
            dialog.close();
            seq++;
            $("pin").hidden = true;
            $("pin").value = "";
            clearCode();
            $("confirm").hidden = false;
          }
          dialog.oncancel = (e) => {
            e.preventDefault();
            finish();
          };
          $("close").onclick = finish;
          async function bind() {
            const current = ++seq;
            $("confirm").hidden = true;
            $("note").textContent = "正在获取绑定入口…";
            try {
              let result = await api("start", {});
              if (current !== seq) return;
              const id = result.id;
              if (id) {
                $("qr").src = result.image;
                $("qr").hidden = false;
                if (result.link) {
                  $("open").href = result.link;
                  $("links").hidden = false;
                }
              }
              let pin;
              while (current === seq && id && ["wait", "scaned", "pin"].includes(result.state)) {
                const input = { id };
                if (result.state === "scaned" || result.state === "pin") clearCode();
                if (result.state === "pin") {
                  $("note").textContent = "请输入微信显示的绑定 PIN。";
                  $("pin").hidden = false;
                  $("pin").focus();
                  $("confirm").textContent = "确认 PIN";
                  $("confirm").hidden = false;
                  pin = await new Promise((resolve) => {
                    finishPin = resolve;
                    $("confirm").onclick = () => {
                      if ($("pin").value) resolve($("pin").value);
                    };
                  });
                  if (current !== seq) return;
                  finishPin = null;
                  input.pin = pin;
                  $("pin").value = "";
                  $("pin").hidden = true;
                  $("confirm").hidden = true;
                }
                $("note").textContent =
                  result.state === "scaned"
                    ? "请在微信确认，完成后返回本页。"
                    : "请用本人微信扫码或打开链接，确认后返回本页。请勿转发。";
                await new Promise((resolve) => setTimeout(resolve, 1000));
                if (current !== seq) return;
                result = await api("poll", input);
              }
              if (current !== seq) return;
              finish();
              hint(hints[result.state] || hints.failed, result.state !== "pending");
              await status();
            } catch {
              if (current === seq) {
                finish();
                failure();
              }
            }
          }
          $("reload").onclick = () => run("status");
          $("refresh").onclick = () => run("refresh");
          $("test").onclick = () =>
            ask("发送测试消息", "这会向本人微信发送一条文字，并占用一次推送机会。", "发送", () => {
              finish();
              run("test");
            });
          $("bind").onclick = () =>
            pending
              ? ask("取消新绑定", "仅丢弃待生效的凭证，不会解除微信端的绑定。", "确认取消", () => {
                  finish();
                  run("cancel");
                })
              : ask(
                  "绑定本人微信",
                  "确认后还需给机器人发一条消息。若仅无法推送，请先尝试刷新会话。",
                  "获取绑定入口",
                  bind,
                );
          status().catch(failure);
        </script>
      </body>
    </html>`;
}
