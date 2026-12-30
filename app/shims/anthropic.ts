import Anthropic, { type ClientOptions } from "@anthropic-ai/sdk/index";

/**
 * The SDK as the site uses it. The key in here is only a name for the one the Rust side keeps, so a page may hold it,
 * and every request goes out through the patched fetch (lib/net.ts).
 */
export default class Client extends Anthropic {
  constructor(options: ClientOptions = {}) {
    super({ ...options, dangerouslyAllowBrowser: true, fetch: (url, init) => window.fetch(url as RequestInfo, init) });
  }
}
