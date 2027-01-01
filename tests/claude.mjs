#!/usr/bin/env node
// Plays Claude Code for the tests: the same lines of JSON, no account, no network. The app is pointed at it with
// KROAK_CLAUDE, which only a build for development listens to. What it is told and what it should do lie in files in HOME.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const at = (name) => path.join(process.env.HOME, name);
const read = (name) => (fs.existsSync(at(name)) ? JSON.parse(fs.readFileSync(at(name), "utf8")) : {});
const args = process.argv.slice(2);
const note = (o) => fs.appendFileSync(at("claude-heard.jsonl"), `${JSON.stringify(o)}\n`);
const say = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (args[0] === "--version") console.log("2.1.358 (Claude Code)");
else if (args[0] === "auth" && args[1] === "status") console.log(JSON.stringify(fs.existsSync(at("claude-signed.json")) ? { loggedIn: true, authMethod: "claude.ai", email: "someone@example.com", subscriptionType: read("claude-account.json").plan ?? "max" } : { loggedIn: false, authMethod: "none" }));
else if (args[0] === "auth" && args[1] === "login") {
  note({ login: args[2] });
  await wait(700);
  fs.writeFileSync(at("claude-signed.json"), "{}");
} else {
  // A look at the models or the limits asks no model, and isn’t noted.
  const asks = args.includes("--model");
  if (asks) note({ args, kroak: Object.keys(process.env).filter((k) => k.startsWith("KROAK_")), folder: fs.readdirSync(".") });
  const waiting = new Map();
  let count = 0;
  const call = (method, params) =>
    new Promise((done) => {
      const id = `q${count++}`;
      waiting.set(id, done);
      say({ type: "control_request", request_id: id, request: { subtype: "mcp_message", server_name: "kroak", message: { jsonrpc: "2.0", id: count, method, params } } });
    });
  const piece = (event) => say({ type: "stream_event", event, parent_tool_use_id: null });
  const whole = (id, block) => say({ type: "assistant", message: { id, content: [block] }, parent_tool_use_id: null });
  const turn = (stop) => piece({ type: "message_delta", delta: { stop_reason: stop }, usage: { output_tokens: 40 } });
  const begin = (id) => piece({ type: "message_start", message: { id, usage: { input_tokens: 900, cache_read_input_tokens: 100, output_tokens: 1 } } });
  const answer = async (said) => {
    note({ asked: said.message.content });
    const play = read("claude-play.json");
    if (play.limit) {
      say({ type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: play.limit, rateLimitType: "five_hour" } });
      say({ type: "assistant", error: "rate_limit", message: { id: "own", content: [{ type: "text", text: "You’ve hit your limit" }] }, parent_tool_use_id: null });
      return say({ type: "result", subtype: "success", is_error: true, api_error_status: 429, result: "You’ve hit your limit" });
    }
    if (play.calls) {
      begin("msg_a");
      piece({ type: "content_block_delta", delta: { type: "text_delta", text: "I look around first." } });
      whole("msg_a", { type: "text", text: "I look around first." });
      const made = play.calls.map(([name, input], i) => ({ type: "tool_use", id: `toolu_${i}`, name: `mcp__kroak__${name}`, input }));
      const tools = (await call("tools/list", {})).tools.map((t) => t.name);
      note({ tools });
      for (const b of made) whole("msg_a", b);
      // One after the other, and the first before the message is over, as the real one does it.
      const first = call("tools/call", { name: play.calls[0][0], arguments: play.calls[0][1], _meta: { "claudecode/toolUseId": "toolu_0" } });
      turn("tool_use");
      const got = [await first];
      for (const b of made.slice(1)) got.push(await call("tools/call", { name: b.name, arguments: b.input, _meta: { "claudecode/toolUseId": b.id } }));
      note({ got: got.map((g) => g.content[0].text) });
    }
    begin("msg_b");
    for (const thinking of ["A small ", "page will do."]) piece({ type: "content_block_delta", delta: { type: "thinking_delta", thinking } });
    for (const text of play.text.match(/[^]{1,24}/g)) piece({ type: "content_block_delta", delta: { type: "text_delta", text } }), await wait(8);
    whole("msg_b", { type: "text", text: play.text });
    if (play.hang) return;
    if (play.slow) await wait(play.slow);
    turn("end_turn");
    say({ type: "result", subtype: "success", is_error: false, result: play.text, stop_reason: "end_turn", modelUsage: { "claude-haiku-5-5": { inputTokens: 20, contextWindow: 200_000 }, "claude-opus-5-6": { inputTokens: 900, cacheReadInputTokens: 100, contextWindow: 8000 } } });
  };
  const lines = readline.createInterface({ input: process.stdin });
  lines.on("line", (line) => {
    const m = JSON.parse(line);
    if (m.type === "control_request" && m.request.subtype === "initialize") {
      if (asks) note({ system: m.request.systemPrompt, servers: m.request.sdkMcpServers });
      const efforts = ["low", "medium", "high", "xhigh", "max"];
      say({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: { models: [
        { value: "default", resolvedModel: "claude-sonnet-5-6", displayName: "Default (recommended)", description: "Use the default model", supportedEffortLevels: efforts },
        { value: "opus", resolvedModel: "claude-opus-5-6", displayName: "Opus", description: "Opus 5.6 · For complex work and everyday tasks · $4/$20 per Mtok", supportedEffortLevels: efforts },
        { value: "sonnet", resolvedModel: "claude-sonnet-5-6", displayName: "Sonnet", description: "Sonnet 5.6 · Most efficient for simpler tasks · $2/$10 per Mtok", supportedEffortLevels: efforts },
        { value: "fable", resolvedModel: "claude-fable-5-2", displayName: "Fable", description: `Fable 5.2 · For your toughest challenges${read("claude-account.json").plan === "pro" ? " · Requires usage credits" : ""}`, supportedEffortLevels: efforts },
      ] } } });
    } else if (m.type === "control_request" && m.request.subtype === "get_usage") {
      const window = (used, hours) => ({ utilization: used, resets_at: new Date(Date.now() + hours * 3600e3).toISOString() });
      const { used = [34, 12, 5] } = read("claude-account.json");
      say({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: { subscription_type: "max", rate_limits_available: true, rate_limits: { five_hour: window(used[0], 2), seven_day: window(used[1], 70), seven_day_opus: null, model_scoped: [{ display_name: "Fable", ...window(used[2], 70) }] } } } });
    } else if (m.type === "user") void answer(m);
    else if (m.type === "control_response") waiting.get(m.response.request_id)?.(m.response.response.mcp_response.result);
  });
  lines.on("close", () => process.exit(0));
}
