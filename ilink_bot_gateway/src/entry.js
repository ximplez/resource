import { DurableObject } from "cloudflare:workers";
import { Account } from "./account.js";

export { default } from "./index.js";

export class WeChatChannel extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.account = new Account(ctx.storage.kv, env);
  }

  tick() {
    return this.account.tick();
  }

  status() {
    return this.account.status();
  }
  manage(action, body) {
    return this.account.manage(action, body);
  }
  deliver(text) {
    return this.account.deliver(text);
  }
}
