// Run offline with: node --test tests/streamed-tool-arguments.test.cjs
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

const source = readFileSync(path.join(__dirname, "../lib/assistant.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
});

// Exercise the production processMessages event handling and partial-json
// parser with a local SSE response and in-memory stores. No API key is needed.
async function replay(events) {
  let messages = [];
  const state = {
    chatMessages: [],
    conversationItems: [],
    setChatMessages: (value) => { messages = value; },
    setConversationItems: () => {},
    setAssistantLoading: () => {},
  };
  const mocks = {
    "@/stores/useConversationStore": { getState: () => state },
    "@/stores/useToolsStore": { getState: () => ({ googleIntegrationEnabled: false }) },
    "@/lib/tools/tools-handling": { handleTool: () => assert.fail("Unexpected tool execution") },
    "@/config/functions": { functionsMap: {} },
  };
  const sse = events.map((event) => "data: " + JSON.stringify(event) + "\n\n").join("");
  const fetch = async () => new Response(sse + "data: [DONE]\n\n");
  const exports = {};
  new Function("require", "exports", "fetch", outputText)(
    (name) => mocks[name] ?? require(name), exports, fetch
  );
  await exports.processMessages();
  return messages;
}

const added = (type, id, args = "") => ({
  event: "response.output_item.added",
  data: { item: { type, id, name: "example", arguments: args } },
});
const delta = (type, id, value) => ({
  event: "response." + type + "_arguments.delta",
  data: { item_id: id, delta: value },
});
const done = (type, id, value) => ({
  event: "response." + type + "_arguments.done",
  data: { item_id: id, arguments: value },
});

for (const type of ["function_call", "mcp_call"]) {
  test(type + ": sequential calls start with their own arguments", async () => {
    const messages = await replay([
      added(type, "a"), delta(type, "a", '{"x":1}'), done(type, "a", '{"x":1}'),
      added(type, "b"), delta(type, "b", '{"y":2}'),
    ]);
    assert.equal(messages[1].arguments, '{"y":2}');
    assert.deepEqual(messages[1].parsedArguments, { y: 2 });
  });

  test(type + ": interleaved deltas remain isolated", async () => {
    const messages = await replay([
      added(type, "a", '{"x":'), added(type, "b", '{"y":'),
      delta(type, "a", "1}"), delta(type, "b", "2}"),
    ]);
    assert.equal(messages[0].arguments, '{"x":1}');
    assert.equal(messages[1].arguments, '{"y":2}');
    assert.deepEqual(messages[0].parsedArguments, { x: 1 });
    assert.deepEqual(messages[1].parsedArguments, { y: 2 });
  });

  test(type + ": unknown item deltas cannot contaminate another call", async () => {
    const messages = await replay([
      added(type, "a"), delta(type, "missing", "unexpected"),
      delta(type, "a", '{"x":1}'),
    ]);
    assert.equal(messages.length, 1);
    assert.equal(messages[0].arguments, '{"x":1}');
    assert.deepEqual(messages[0].parsedArguments, { x: 1 });
  });

  test(type + ": the final arguments replace the preview", async () => {
    const messages = await replay([
      added(type, "a"), delta(type, "a", '{"x":1}'),
      done(type, "a", '{"x":2}'),
    ]);
    assert.equal(messages[0].arguments, '{"x":2}');
    assert.deepEqual(messages[0].parsedArguments, { x: 2 });
    assert.equal(messages[0].status, "completed");
  });
}
